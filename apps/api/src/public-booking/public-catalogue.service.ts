import { randomBytes } from "node:crypto";
import {
	ActivityType,
	AuditAction,
	ClientStatus,
	type Db,
	DriverRole,
	HandoverPlace,
	OrganizationVerificationStatus,
	type Prisma,
	Prisma as PrismaNamespace,
	RentalChannel,
	RentalContractStatus,
} from "@crm/db";
import { normalizeCurrency } from "@crm/db/currency";
import { normalizePhone } from "@crm/db/phone";
import { withDeleted } from "@crm/db/soft-delete";
import { runInTenant, runUnscoped } from "@crm/db/tenant";
import {
	BadRequestException,
	ForbiddenException,
	HttpException,
	HttpStatus,
	Injectable,
	Logger,
	NotFoundException,
} from "@nestjs/common";
import { recordAudit } from "../audit/audit-log";
import { licenseCovers } from "../contacts/eligibility";
import { BusinessRuleError } from "../crm/business-rule";
import { toCents } from "../crm/values";
import { ConversionService } from "../currency/conversion.service";
import { BUSINESS_CURRENCY } from "../currency/currency.contracts";
import { type FcfaRates, fcfaRates, isFcfa } from "../currency/fcfa";
import { InjectDatabase } from "../database/database.constants";
import { daysBetween } from "../invoices/ledger";
import { NotificationService } from "../notifications/notification.service";
import {
	assertAvailable,
	conflictWhere,
	lockVehicle,
	UNBOOKABLE_VEHICLE_STATUSES,
} from "../rental-contracts/availability";
import { coverFloor } from "../vehicles/insurance";
import { effectiveRate } from "../vehicles/pricing";
import {
	consumeBookingQuota,
	PENDING_ONLINE_REQUESTS_PER_AGENCY,
	TOO_MANY_PENDING_MESSAGE,
} from "./booking-limits";
import type { PublicRequestInput } from "./public-booking.contracts";

const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_RENTAL_DAYS = 90;
const MAX_DAYS_AHEAD = 365;
const CALENDAR_DAYS = 90;
const NO_SHOW_LIMIT = 3;
const CATALOGUE_LIMIT = 200;

const REFUSAL =
	"Votre demande ne peut pas être enregistrée en ligne. Contactez l’agence.";

const PUBLIC_VEHICLE_SELECT = {
	id: true,
	organizationId: true,
	make: true,
	model: true,
	year: true,
	seats: true,
	fuelType: true,
	type: true,
	marketCategory: true,
	color: true,
	photoUrls: true,
	dailyRate: true,
	currency: true,
	category: {
		select: {
			name: true,
			dailyRate: true,
			currency: true,
			depositAmount: true,
			driverDailySupplement: true,
			mileageIncludedPerDay: true,
		},
	},
} as const;

type PublicVehicleRow = Prisma.VehicleGetPayload<{
	select: typeof PUBLIC_VEHICLE_SELECT;
}>;

export interface CatalogueScope {
	agencyIds: string[];
	marketplace: boolean;
}

export interface Stay {
	start: Date;
	end: Date;
	days: number;
}

const isoDay = (date: Date) => date.toISOString().slice(0, 10);

const dayDate = (value: string) => {
	const date = new Date(`${value}T00:00:00.000Z`);

	if (Number.isNaN(date.getTime()) || isoDay(date) !== value) {
		throw new BadRequestException("Cette date n’existe pas.");
	}

	return date;
};

export function resolveStay(from?: string, to?: string): Stay | null {
	if (!from || !to) return null;

	const start = dayDate(from);
	const end = dayDate(to);
	const today = dayDate(isoDay(new Date()));

	if (start < today) {
		throw new BadRequestException("La date de départ est passée.");
	}
	if (end <= start) {
		throw new BusinessRuleError(
			"DUREE_INVALIDE",
			"La date de retour doit suivre la date de départ.",
		);
	}
	if (start.getTime() > today.getTime() + MAX_DAYS_AHEAD * DAY_MS) {
		throw new BadRequestException("Cette date est trop lointaine.");
	}

	const days = daysBetween(start, end);

	if (days > MAX_RENTAL_DAYS) {
		throw new BusinessRuleError(
			"DUREE_INVALIDE",
			`Une demande en ligne est limitée à ${MAX_RENTAL_DAYS} jours.`,
		);
	}

	return { start, end, days };
}

function decimalInFcfa(
	amount: PrismaNamespace.Decimal | null,
	currency: string | null | undefined,
	rates: FcfaRates,
): PrismaNamespace.Decimal | null {
	if (amount === null || isFcfa(currency)) return amount;
	const factor = rates.get(normalizeCurrency(currency));
	return factor ? amount.times(factor).toDecimalPlaces(0) : null;
}

function rowRates(db: Db, rows: PublicVehicleRow[]): Promise<FcfaRates> {
	return fcfaRates(
		db,
		rows.flatMap((row) => [row.currency, row.category?.currency]),
	);
}

function pricesInFcfa(row: PublicVehicleRow, rates: FcfaRates) {
	const price = effectiveRate(row);
	const daily = decimalInFcfa(price.dailyRate, price.currency, rates);
	const convertible = daily !== null || price.dailyRate === null;
	if (!convertible) {
		const currency = normalizeCurrency(price.currency);
		return {
			currency,
			dailyRate: price.dailyRate,
			driver:
				row.category && normalizeCurrency(row.category.currency) === currency
					? row.category.driverDailySupplement
					: new PrismaNamespace.Decimal(0),
			deposit: row.category?.depositAmount ?? null,
			depositCurrency: normalizeCurrency(row.category?.currency ?? currency),
			convertible,
		};
	}
	return {
		currency: BUSINESS_CURRENCY,
		dailyRate: daily,
		driver:
			decimalInFcfa(
				row.category?.driverDailySupplement ?? null,
				row.category?.currency,
				rates,
			) ?? new PrismaNamespace.Decimal(0),
		deposit: decimalInFcfa(
			row.category?.depositAmount ?? null,
			row.category?.currency,
			rates,
		),
		depositCurrency: BUSINESS_CURRENCY,
		convertible,
	};
}

function publicVehicle(
	row: PublicVehicleRow,
	stay: Stay | null,
	rates: FcfaRates,
) {
	const price = pricesInFcfa(row, rates);
	const currency = price.currency;
	const driver = price.driver;

	return {
		id: row.id,
		make: row.make,
		model: row.model,
		year: row.year,
		seats: row.seats,
		fuelType: row.fuelType,
		category: row.category?.name ?? null,
		photoUrls: row.photoUrls,
		type: row.type,
		marketCategory: row.marketCategory,
		color: row.color,
		currency,
		dailyRateCents: toCents(price.dailyRate) ?? 0,
		depositCents: toCents(price.deposit),
		depositCurrency: price.depositCurrency,
		driverDailyCents: toCents(driver) ?? 0,
		estimateCents:
			stay && price.dailyRate
				? (toCents(price.dailyRate.times(stay.days)) ?? 0)
				: null,
	};
}

@Injectable()
export class PublicCatalogueService {
	private readonly logger = new Logger(PublicCatalogueService.name);

	constructor(
		@InjectDatabase() private readonly db: Db,
		private readonly conversion: ConversionService,
		private readonly notifications: NotificationService,
	) {}

	async agencyBySlug(slug: string) {
		const agency = await this.db.organization.findFirst({
			where: {
				slug,
				publicPageEnabled: true,
				verificationStatus: OrganizationVerificationStatus.VALIDEE,
			},
			select: {
				id: true,
				slug: true,
				name: true,
				logo: true,
				city: true,
				district: true,
				address: true,
				phone: true,
				openingHours: true,
				airportDeliveryFee: true,
			},
		});

		if (!agency) {
			throw new NotFoundException("Cette agence n’a pas de page publique.");
		}

		const { id, airportDeliveryFee, ...shown } = agency;

		return {
			id,
			shown: {
				...shown,
				airportDeliveryFeeCents: toCents(airportDeliveryFee) ?? 0,
			},
		};
	}

	async vehicles(scope: CatalogueScope, stay: Stay | null) {
		const rows = await runUnscoped(
			async () =>
				await this.db.vehicle.findMany({
					where: this.bookableWhere(scope, stay),
					orderBy: [{ make: "asc" }, { model: "asc" }, { id: "asc" }],
					take: CATALOGUE_LIMIT,
					select: PUBLIC_VEHICLE_SELECT,
				}),
		);

		const rates = await rowRates(this.db, rows);
		return rows.map((row) => publicVehicle(row, stay, rates));
	}

	async vehicle(scope: CatalogueScope, vehicleId: string, stay: Stay | null) {
		const today = dayDate(isoDay(new Date()));
		const horizon = new Date(today.getTime() + CALENDAR_DAYS * DAY_MS);

		return runUnscoped(async () => {
			const row = await this.db.vehicle.findFirst({
				where: {
					AND: [this.bookableWhere(scope, null), { id: vehicleId }],
				},
				select: PUBLIC_VEHICLE_SELECT,
			});

			if (!row) {
				throw new NotFoundException("Ce véhicule n’est pas proposé.");
			}

			const [busy, free] = await Promise.all([
				this.db.rentalContract.findMany({
					where: {
						vehicleId: row.id,
						organizationId: row.organizationId,
						...conflictWhere(today, horizon),
					},
					orderBy: { startDate: "asc" },
					select: { startDate: true, endDate: true },
				}),
				stay
					? this.db.vehicle.count({
							where: {
								AND: [this.bookableWhere(scope, stay), { id: row.id }],
							},
						})
					: Promise.resolve(null),
			]);

			return {
				vehicle: publicVehicle(row, stay, await rowRates(this.db, [row])),
				available: free === null ? null : free > 0,
				busy: busy.map((period) => {
					const from = period.startDate > today ? period.startDate : today;
					const until =
						period.endDate > from
							? period.endDate
							: new Date(from.getTime() + DAY_MS);

					return { from: isoDay(from), to: isoDay(until) };
				}),
			};
		});
	}

	async request(
		scope: CatalogueScope,
		agencyId: string,
		input: PublicRequestInput,
		clientAddress: string,
	): Promise<{ trackingCode: string }> {
		const trackingCode = randomBytes(5).toString("hex").toUpperCase();

		if (input.company) return { trackingCode };

		if (!scope.agencyIds.includes(agencyId)) {
			throw new NotFoundException("Cette agence n’a pas de page publique.");
		}

		await consumeBookingQuota(this.db, "ip", clientAddress);

		const phoneNormalized = normalizePhone(input.phone);

		if (!phoneNormalized) {
			throw new BadRequestException("Ce numéro de téléphone n’est pas valide.");
		}

		await consumeBookingQuota(this.db, "phone", phoneNormalized);

		const stay = resolveStay(input.from, input.to);

		if (!stay) throw new BadRequestException("Choisissez vos dates.");

		const places = [input.pickupPlace, input.returnPlace];
		const airport = places.includes(HandoverPlace.AIRPORT);
		const flightNumber = input.flightNumber?.trim() || null;

		if (airport && !flightNumber) {
			throw new BusinessRuleError(
				"VOL_MANQUANT",
				"Indiquez le numéro de vol pour une remise à l’aéroport.",
			);
		}

		return runInTenant(agencyId, async () => {
			const row = await this.db.vehicle.findFirst({
				where: {
					AND: [
						this.bookableWhere({ ...scope, agencyIds: [agencyId] }, null),
						{ id: input.vehicleId },
					],
				},
				select: PUBLIC_VEHICLE_SELECT,
			});

			if (!row) {
				throw new NotFoundException("Ce véhicule n’est pas proposé.");
			}

			const pending = await this.db.rentalContract.count({
				where: {
					channel: RentalChannel.ONLINE,
					status: RentalContractStatus.DRAFT,
				},
			});

			if (pending >= PENDING_ONLINE_REQUESTS_PER_AGENCY) {
				throw new HttpException(
					TOO_MANY_PENDING_MESSAGE,
					HttpStatus.TOO_MANY_REQUESTS,
				);
			}

			const price = pricesInFcfa(row, await rowRates(this.db, [row]));
			if (!price.convertible) {
				throw new BadRequestException(
					"Ce véhicule n’est pas réservable en ligne pour l’instant. Contactez l’agence.",
				);
			}
			const pricePerDay = price.dailyRate ?? new PrismaNamespace.Decimal(0);
			const currency = price.currency;
			const driver = input.withDriver
				? price.driver
				: new PrismaNamespace.Decimal(0);
			const agency = await this.db.organization.findUniqueOrThrow({
				where: { id: agencyId },
				select: { airportDeliveryFee: true },
			});
			const deliveryFee = airport
				? agency.airportDeliveryFee
				: new PrismaNamespace.Decimal(0);

			if (!deliveryFee.isZero() && currency !== "XOF") {
				throw new BadRequestException(
					"La livraison à l’aéroport n’est pas proposée en ligne pour ce véhicule. Contactez l’agence.",
				);
			}

			const totalAmount = pricePerDay
				.plus(driver)
				.times(stay.days)
				.plus(deliveryFee);
			const fx = await this.conversion.convertFields(totalAmount, currency);
			const owner = await this.db.member.findFirst({
				where: { organizationId: agencyId, role: { in: ["owner", "admin"] } },
				orderBy: { createdAt: "asc" },
				select: { userId: true },
			});

			if (!owner) throw new ForbiddenException(REFUSAL);

			await this.db.$transaction(async (tx) => {
				const contactId = await this.client(
					tx,
					agencyId,
					phoneNormalized,
					input,
					stay,
				);

				await lockVehicle(tx, row.id);
				await assertAvailable(tx, row.id, stay.start, stay.end);

				const contract = await tx.rentalContract.create({
					data: {
						vehicleId: row.id,
						contactId,
						ownerId: owner.userId,
						channel: RentalChannel.ONLINE,
						status: RentalContractStatus.DRAFT,
						trackingCode,
						startDate: stay.start,
						endDate: stay.end,
						pickupTime: input.pickupTime ?? null,
						returnTime: input.returnTime ?? null,
						pickupPlace: input.pickupPlace,
						returnPlace: input.returnPlace,
						flightNumber,
						deliveryFee,
						withDriver: input.withDriver,
						consentAt: new Date(),
						driverDailySupplement: driver,
						pricePerDay,
						currency,
						totalAmount,
						...fx,
						mileageIncludedPerDay: row.category?.mileageIncludedPerDay ?? null,
						depositAmount: price.deposit ?? 0,
						depositCurrency: price.depositCurrency,
						notes: input.note || null,
						drivers: {
							create: { contactId, role: DriverRole.PRIMARY },
						},
					},
					select: { id: true },
				});

				await tx.activity.create({
					data: {
						type: ActivityType.STAGE_CHANGE,
						occurredAt: new Date(),
						rentalContractId: contract.id,
						contactId,
						createdById: owner.userId,
						subject: "Demande reçue en ligne",
						meta: { to: RentalContractStatus.DRAFT },
					},
				});
			});

			this.logger.log({ message: "Online booking request received" });

			void this.notifications.bookingRequested({
				agencyId,
				vehicle: `${row.make} ${row.model}`,
				from: input.from,
				to: input.to,
			});

			return { trackingCode };
		});
	}

	private async client(
		tx: Prisma.TransactionClient,
		agencyId: string,
		phoneNormalized: string,
		input: PublicRequestInput,
		stay: Stay,
	): Promise<string> {
		await tx.$queryRaw`SELECT 1 FROM (SELECT pg_advisory_xact_lock(hashtext(${`${agencyId}:${phoneNormalized}`}))) AS locked`;

		const known = await withDeleted(() =>
			tx.contact.findFirst({
				where: { phoneNormalized },
				select: {
					id: true,
					status: true,
					noShowCount: true,
					licenseExpiresAt: true,
					deletedAt: true,
					firstName: true,
					lastName: true,
				},
			}),
		);

		if (known) {
			if (
				known.status === ClientStatus.SUSPENDED ||
				known.noShowCount >= NO_SHOW_LIMIT ||
				(known.licenseExpiresAt &&
					!licenseCovers(known.licenseExpiresAt, stay.end))
			) {
				throw new ForbiddenException(REFUSAL);
			}

			if (known.deletedAt) {
				await tx.contact.update({
					where: { id: known.id, deletedAt: { not: null } },
					data: { deletedAt: null },
				});
				await recordAudit(tx, {
					action: AuditAction.RECORD_RESTORED,
					entityType: "contact",
					entityId: known.id,
					entityLabel: [known.firstName, known.lastName]
						.filter(Boolean)
						.join(" "),
					after: { reason: "Demande en ligne" },
				});
			}

			return known.id;
		}

		const email = input.email?.toLowerCase() ?? null;
		const taken = email
			? await withDeleted(() =>
					tx.contact.findFirst({
						where: { email },
						select: { id: true },
					}),
				)
			: null;
		const created = await tx.contact.create({
			data: {
				firstName: input.firstName,
				lastName: input.lastName,
				phone: input.phone,
				phoneNormalized,
				email: taken ? null : email,
			},
			select: { id: true },
		});

		return created.id;
	}

	private bookableWhere(
		scope: CatalogueScope,
		stay: Stay | null,
	): Prisma.VehicleWhereInput {
		const floor = coverFloor(stay?.start ?? new Date());

		return {
			organizationId: { in: scope.agencyIds },
			status: { notIn: UNBOOKABLE_VEHICLE_STATUSES },
			...(scope.marketplace
				? {
						marketplacePublished: true,
						organization: {
							marketplaceVisible: true,
							verificationStatus: OrganizationVerificationStatus.VALIDEE,
						},
					}
				: {
						organization: {
							publicPageEnabled: true,
							verificationStatus: OrganizationVerificationStatus.VALIDEE,
						},
					}),
			AND: [
				{
					OR: [
						{ insuranceExpiresAt: null },
						{ insuranceExpiresAt: { gte: floor } },
					],
				},
				{ OR: [{ dailyRate: { not: null } }, { categoryId: { not: null } }] },
				stay
					? {
							rentalContracts: { none: conflictWhere(stay.start, stay.end) },
						}
					: {},
			],
		};
	}
}
