import {
	ActivityType,
	AuditAction,
	CancellationCode,
	ClientStatus,
	type Db,
	DepositMethod,
	DepositStatus,
	DriverRole,
	type FuelLevel,
	HandoverPlace,
	InspectionType,
	MaintenanceType,
	PenaltyStatus,
	type Prisma,
	Prisma as PrismaNamespace,
	type RentalChannel,
	RentalContractStatus,
	VehicleStatus,
} from "@crm/db";
import { blobEnabled } from "@crm/db/blob";
import { normalizeCurrency } from "@crm/db/currency";
import {
	canTransition,
	LATE_TOLERANCE_MS,
	lateDays,
	PENDING_ALERT_MS,
	rentalInstant,
} from "@crm/db/rental-status";
import { requireTenant } from "@crm/db/tenant";
import {
	BadRequestException,
	ForbiddenException,
	Injectable,
	Logger,
	NotFoundException,
} from "@nestjs/common";
import { recordAudit } from "../audit/audit-log";
import { assertCanBook, assertCanDepart } from "../contacts/eligibility";
import {
	ActivityStampService,
	type StampTargets,
} from "../crm/activity-stamp.service";
import { type BulkResult, requireOwner, runBulk } from "../crm/bulk";
import { BusinessRuleError } from "../crm/business-rule";
import { requireOwned } from "../crm/owned";
import { contractLabel, hasHistory } from "../crm/record-removal";
import {
	assertWholeAmounts,
	decimalFromCents,
	parseDate,
	toCents,
} from "../crm/values";
import {
	ConversionService,
	type Unconverted,
} from "../currency/conversion.service";
import { BUSINESS_CURRENCY } from "../currency/currency.contracts";
import {
	centsInFcfa,
	fcfaFactor,
	fcfaRates,
	isFcfa,
	toFcfa,
} from "../currency/fcfa";
import { InjectDatabase } from "../database/database.constants";
import { FieldsService } from "../fields/fields.service";
import {
	assertNotInvoiced,
	daysBetween,
	depositHeld,
	ensureDraft,
	syncPaidStatus,
} from "../invoices/ledger";
import { allowed, assertAllowed } from "../permissions/actor";
import {
	countsByKey,
	FACET_ALL,
	FACET_UNASSIGNED,
	type ListResult,
	paginate,
	resolveOrderBy,
} from "../trpc/list-input";
import { assertInsured } from "../vehicles/insurance";
import { effectiveRate } from "../vehicles/pricing";
import { assertAvailable, lockVehicle } from "./availability";
import type {
	AttachDriverInput,
	CloseDisputeInput,
	DecideLateFeeInput,
	DetachDriverInput,
	RecordPickupInput,
	RecordReturnInput,
	RentalContractBulkOwnerInput,
	RentalContractCreateInput,
	RentalContractListInput,
	RentalContractPlanningInput,
	RentalContractUpdateInput,
	SetDepositStatusInput,
	SetDriverRoleInput,
	SetRentalContractStatusInput,
	WaiveDepositInput,
} from "./rental-contracts.contracts";

function extraMileageAmount(
	kilometers: number,
	includedPerDay: number | null,
	days: number,
	rules: Array<{
		kilometers: number | null;
		pricePerKm: PrismaNamespace.Decimal;
	}>,
	fallback: PrismaNamespace.Decimal | null,
) {
	const included = (includedPerDay ?? 0) * days;
	let remaining = Math.max(0, kilometers - included);
	if (remaining === 0) return new PrismaNamespace.Decimal(0);

	if (rules.length === 0) {
		return fallback
			? fallback.times(remaining)
			: new PrismaNamespace.Decimal(0);
	}

	let total = new PrismaNamespace.Decimal(0);
	for (const rule of rules) {
		const tierKilometers = rule.kilometers ?? remaining;
		const charged = Math.min(remaining, tierKilometers);
		total = total.plus(rule.pricePerKm.times(charged));
		remaining -= charged;
		if (remaining <= 0) break;
	}
	return total;
}

const OWNER_SELECT = {
	id: true,
	name: true,
	email: true,
	image: true,
} as const;

const CONTACT_SELECT = {
	id: true,
	firstName: true,
	lastName: true,
	email: true,
	phone: true,
	imageUrl: true,
} as const;

const VEHICLE_SELECT = {
	id: true,
	plateNumber: true,
	make: true,
	model: true,
	type: true,
	marketCategory: true,
	color: true,
	status: true,
	photoUrls: true,
} as const;

const NO_SHOW_GRACE_MS = 2 * 60 * 60 * 1000;
const NO_SHOWS_BEFORE_SUSPENSION = 3;
const NO_SHOW_SUSPENSION = "3 absences au départ";
const DAY_MS = 24 * 60 * 60 * 1000;
const DEPARTURE_EARLY_MS = DAY_MS;
export const DEPARTURE_PHOTOS = 4;

const STATUS_LABEL: Record<RentalContractStatus, string> = {
	DRAFT: "En attente",
	RESERVED: "Confirmée",
	ACTIVE: "En cours",
	LATE: "En retard",
	RETURN_CHECK: "Contrôle retour",
	DISPUTE: "Litige",
	COMPLETED: "Clôturée",
	CANCELLED: "Annulée",
};

const TRANSITION_SELECT = {
	id: true,
	status: true,
	vehicleId: true,
	contactId: true,
	ownerId: true,
	startDate: true,
	endDate: true,
	pickupTime: true,
	returnTime: true,
	cancellationCode: true,
	depositAmount: true,
	depositCurrency: true,
	depositStatus: true,
	depositWaivedReason: true,
	drivers: { select: { contactId: true } },
} as const;

type TransitionRow = Prisma.RentalContractGetPayload<{
	select: typeof TRANSITION_SELECT;
}>;

function refused(from: RentalContractStatus, to: RentalContractStatus): never {
	throw new BusinessRuleError(
		"TRANSITION_INTERDITE",
		`Un contrat « ${STATUS_LABEL[from]} » ne peut pas passer à « ${STATUS_LABEL[to]} ».`,
	);
}

function noShowFrom(startDate: Date, pickupTime: string | null): Date {
	const day = startDate.toISOString().slice(0, 10);
	const departure = pickupTime
		? new Date(`${day}T${pickupTime}:00.000Z`).getTime()
		: new Date(`${day}T00:00:00.000Z`).getTime() + DAY_MS;

	return new Date(departure + (pickupTime ? NO_SHOW_GRACE_MS : 0));
}

const SORTABLE: Record<
	string,
	(dir: Prisma.SortOrder) => Prisma.RentalContractOrderByWithRelationInput[]
> = {
	vehicle: (dir) => [{ vehicle: { plateNumber: dir } }],
	contact: (dir) => [{ contact: { firstName: dir } }],
	status: (dir) => [{ status: dir }, { startDate: "asc" }],
	startDate: (dir) => [{ startDate: dir }],
	endDate: (dir) => [{ endDate: dir }],
	amount: (dir) => [{ baseAmount: { sort: dir, nulls: "last" } }],
	createdAt: (dir) => [{ createdAt: dir }],
	owner: (dir) => [{ owner: { name: dir } }, { startDate: "asc" }],
	lastActivity: (dir) => [{ lastActivityAt: { sort: dir, nulls: "last" } }],
};

function requireDate(value: string): Date {
	const parsed = parseDate(value);
	if (!parsed)
		throw new BadRequestException(`« ${value} » n’est pas une date.`);
	return parsed;
}

function shownInFcfa(
	row: { currency: string; totalAmountCents: number | null },
	factor: ReturnType<typeof fcfaFactor>,
) {
	return toFcfa(row, "currency", ["totalAmountCents"], factor);
}

const CONTRACT_PRICE_KEYS = [
	"pricePerDayCents",
	"totalAmountCents",
	"deliveryFeeCents",
	"driverDailySupplementCents",
	"lateFeeCents",
	"damageAmountCents",
	"extraMileageFeePerKmCents",
	"extraMileageAmountCents",
] as const;

const CONTRACT_DEPOSIT_KEYS = [
	"depositAmountCents",
	"depositReturnedAmountCents",
	"depositHeldCents",
	"depositRetainedAmountCents",
] as const;

@Injectable()
export class RentalContractsService {
	private readonly logger = new Logger(RentalContractsService.name);

	constructor(
		@InjectDatabase() private readonly db: Db,
		private readonly stamp: ActivityStampService,
		private readonly conversion: ConversionService,
		private readonly fields: FieldsService,
	) {}

	async list(input: RentalContractListInput) {
		const where = this.buildWhere(input);
		const { skip, take } = paginate(input);
		const base = await this.conversion.reportingCurrency();
		const now = new Date();

		const [rows, total, facetCounts, unconverted] = await Promise.all([
			this.db.rentalContract.findMany({
				where,
				skip,
				take,
				orderBy: resolveOrderBy(input, SORTABLE, [{ createdAt: "desc" }]),
				select: {
					id: true,
					status: true,
					channel: true,
					startDate: true,
					endDate: true,
					pickupTime: true,
					returnTime: true,
					totalAmount: true,
					currency: true,
					baseAmount: true,
					baseCurrency: true,
					fxRate: true,
					depositStatus: true,
					pickupPlace: true,
					returnPlace: true,
					vehicle: { select: VEHICLE_SELECT },
					contact: { select: CONTACT_SELECT },
					owner: { select: OWNER_SELECT },
					lastActivityAt: true,
					createdAt: true,
				},
			}),
			this.db.rentalContract.count({ where }),
			this.facetCounts(input),
			this.conversion.unconverted("rentalContract", where),
		]);

		const tableFields = await this.fields.tableValuesFor(
			"RENTAL_CONTRACT",
			rows.map((row) => row.id),
		);
		const rates = await fcfaRates(
			this.db,
			rows.map((row) => row.currency),
		);

		return {
			rows: rows.map(
				({
					totalAmount,
					baseAmount,
					fxRate,
					startDate,
					endDate,
					pickupTime,
					returnTime,
					lastActivityAt,
					createdAt,
					status,
					...row
				}) => ({
					...row,
					status,
					startDate: startDate.toISOString(),
					endDate: endDate.toISOString(),
					pickupTime,
					returnTime,
					isLate: this.isLate(status, endDate, returnTime, now),
					awaitingTooLong:
						status === RentalContractStatus.DRAFT &&
						now.getTime() - createdAt.getTime() > PENDING_ALERT_MS,
					...shownInFcfa(
						{ currency: row.currency, totalAmountCents: toCents(totalAmount) },
						fcfaFactor({ ...row, fxRate }, rates),
					),
					baseAmountCents: toCents(baseAmount),
					lastActivityAt: lastActivityAt?.toISOString() ?? null,
					createdAt: createdAt.toISOString(),
					fields: tableFields.get(row.id) ?? {},
				}),
			),
			total,
			facetCounts,
			reportingCurrency: base,
			unconverted,
		} satisfies ListResult<unknown> & {
			reportingCurrency: string;
			unconverted: Unconverted;
		};
	}

	async planning(input: RentalContractPlanningInput) {
		const startDate = parseDate(input.startDate);
		const endDate = parseDate(input.endDate);
		if (!startDate || !endDate || endDate <= startDate) {
			throw new BadRequestException(
				"La date de retour doit suivre la date de départ.",
			);
		}

		const [vehicles, contracts] = await Promise.all([
			this.db.vehicle.findMany({
				orderBy: [{ make: "asc" }, { model: "asc" }, { plateNumber: "asc" }],
				select: VEHICLE_SELECT,
			}),
			this.db.rentalContract.findMany({
				where: {
					status: { not: RentalContractStatus.CANCELLED },
					startDate: { lt: endDate },
					endDate: { gt: startDate },
				},
				orderBy: { startDate: "asc" },
				select: {
					id: true,
					vehicleId: true,
					status: true,
					startDate: true,
					endDate: true,
					pickupTime: true,
					returnTime: true,
					contact: { select: CONTACT_SELECT },
				},
			}),
		]);

		return {
			vehicles,
			contracts: contracts.map(({ startDate, endDate, ...row }) => ({
				...row,
				startDate: startDate.toISOString(),
				endDate: endDate.toISOString(),
			})),
		};
	}

	async byId(id: string) {
		const contract = await this.db.rentalContract.findUnique({
			where: { id },
			select: {
				id: true,
				status: true,
				channel: true,
				startDate: true,
				endDate: true,
				pickupTime: true,
				returnTime: true,
				actualPickupAt: true,
				actualReturnAt: true,
				pricePerDay: true,
				currency: true,
				totalAmount: true,
				baseAmount: true,
				baseCurrency: true,
				fxRate: true,
				fxRateAt: true,
				mileageIncludedPerDay: true,
				extraMileageFeePerKm: true,
				extraMileageAmount: true,
				mileageRules: {
					orderBy: { position: "asc" },
					select: { kilometers: true, pricePerKm: true },
				},
				mileageAtPickup: true,
				mileageAtReturn: true,
				fuelLevelAtPickup: true,
				fuelLevelAtReturn: true,
				depositAmount: true,
				depositCurrency: true,
				depositMethod: true,
				depositStatus: true,
				depositReturnedAmount: true,
				depositReturnedAt: true,
				cancelledAt: true,
				cancelledReason: true,
				pickupPlace: true,
				returnPlace: true,
				flightNumber: true,
				deliveryAddress: true,
				deliveryFee: true,
				withDriver: true,
				driverDailySupplement: true,
				lateDays: true,
				lateFee: true,
				damageAmount: true,
				depositRetainedAmount: true,
				depositWaivedReason: true,
				lateFeeStatus: true,
				lateFeeWaivedReason: true,
				signedTerms: true,
				signedAt: true,
				notes: true,
				createdAt: true,
				vehicle: { select: VEHICLE_SELECT },
				contact: { select: CONTACT_SELECT },
				owner: { select: OWNER_SELECT },
				drivers: {
					select: { role: true, contact: { select: CONTACT_SELECT } },
					orderBy: { role: "asc" },
				},
			},
		});

		if (!contract) {
			throw new NotFoundException(`Aucun contrat avec l’identifiant ${id}.`);
		}

		const {
			drivers,
			totalAmount,
			baseAmount,
			fxRate,
			fxRateAt,
			pricePerDay,
			extraMileageFeePerKm,
			extraMileageAmount,
			mileageRules,
			depositAmount,
			depositReturnedAmount,
			startDate,
			endDate,
			pickupTime,
			returnTime,
			actualPickupAt,
			actualReturnAt,
			depositReturnedAt,
			cancelledAt,
			signedAt,
			createdAt,
			deliveryFee,
			driverDailySupplement,
			lateFee,
			damageAmount,
			depositRetainedAmount,
			signedTerms,
			...rest
		} = contract;
		const signerName =
			(signedTerms as { signerName?: string } | null)?.signerName ?? null;

		const held = await depositHeld(this.db, id, contract.depositCurrency);
		const rates = await fcfaRates(this.db, [
			contract.currency,
			contract.depositCurrency,
		]);
		const priceFactor = fcfaFactor(contract, rates);
		const depositFactor = fcfaFactor(
			{ currency: contract.depositCurrency },
			rates,
		);

		const output = {
			...rest,
			depositHeldCents: toCents(held) ?? 0,
			signerName,
			deliveryFeeCents: toCents(deliveryFee) ?? 0,
			driverDailySupplementCents: toCents(driverDailySupplement) ?? 0,
			lateFeeCents: toCents(lateFee) ?? 0,
			damageAmountCents: toCents(damageAmount),
			depositRetainedAmountCents: toCents(depositRetainedAmount),
			fields: await this.fields.valuesFor("RENTAL_CONTRACT", id),
			pricePerDayCents: toCents(pricePerDay),
			totalAmountCents: toCents(totalAmount),
			baseAmountCents: toCents(baseAmount),
			extraMileageFeePerKmCents: toCents(extraMileageFeePerKm),
			extraMileageAmountCents: toCents(extraMileageAmount),
			mileagePricingRules: mileageRules.map((rule) => ({
				kilometers: rule.kilometers,
				pricePerKmCents: isFcfa(contract.currency)
					? (toCents(rule.pricePerKm) ?? 0)
					: centsInFcfa(toCents(rule.pricePerKm) ?? 0, priceFactor),
			})),
			depositAmountCents: toCents(depositAmount),
			depositReturnedAmountCents: toCents(depositReturnedAmount),
			reportingCurrency: await this.conversion.reportingCurrency(),
			fxRate: fxRate?.toNumber() ?? null,
			fxRateAt: fxRateAt?.toISOString() ?? null,
			startDate: startDate.toISOString(),
			endDate: endDate.toISOString(),
			pickupTime,
			returnTime,
			actualPickupAt: actualPickupAt?.toISOString() ?? null,
			actualReturnAt: actualReturnAt?.toISOString() ?? null,
			depositReturnedAt: depositReturnedAt?.toISOString() ?? null,
			cancelledAt: cancelledAt?.toISOString() ?? null,
			signedAt: signedAt?.toISOString() ?? null,
			createdAt: createdAt.toISOString(),
			isLate: this.isLate(contract.status, endDate, returnTime, new Date()),
			drivers: drivers.map(({ role, contact }) => ({ ...contact, role })),
		};

		return toFcfa(
			toFcfa(output, "currency", CONTRACT_PRICE_KEYS, priceFactor),
			"depositCurrency",
			CONTRACT_DEPOSIT_KEYS,
			depositFactor,
		);
	}

	async pending() {
		const where = { status: RentalContractStatus.DRAFT };
		const [count, overdue] = await Promise.all([
			this.db.rentalContract.count({ where }),
			this.db.rentalContract.count({
				where: {
					...where,
					createdAt: { lt: new Date(Date.now() - PENDING_ALERT_MS) },
				},
			}),
		]);

		return { count, overdue };
	}

	async create(input: RentalContractCreateInput, actingUserId?: string) {
		const startDate = requireDate(input.startDate);
		const endDate = requireDate(input.endDate);
		this.assertDuration(startDate, endDate);

		await requireOwned(this.db, { contactId: input.contactId });
		await requireOwner(this.db, input.ownerId);
		await assertCanBook(this.db, [input.contactId], endDate);
		const terms = await this.vehicleTerms(input.vehicleId, startDate);

		const imposed = allowed("tariff.write")
			? null
			: await this.imposedTariff(input, terms);
		const currency = BUSINESS_CURRENCY;
		const pricePerDay =
			imposed?.pricePerDay ??
			decimalFromCents(input.pricePerDayCents) ??
			new PrismaNamespace.Decimal(0);
		const handover = await this.handover(input, currency);
		const driverDailySupplement =
			input.withDriver && terms?.category?.currency === currency
				? terms.category.driverDailySupplement
				: new PrismaNamespace.Decimal(0);
		const totalAmount = pricePerDay
			.plus(driverDailySupplement)
			.times(daysBetween(startDate, endDate))
			.plus(handover.deliveryFee);
		const fx = await this.conversion.convertFields(totalAmount, currency);

		const depositCurrency = normalizeCurrency(
			input.depositCurrency ?? currency,
		);
		const depositAmount =
			decimalFromCents(input.depositAmountCents) ??
			new PrismaNamespace.Decimal(0);

		assertWholeAmounts(
			currency,
			input.pricePerDayCents,
			input.extraMileageFeePerKmCents,
			...(input.mileagePricingRules?.map((rule) => rule.pricePerKmCents) ?? []),
		);
		assertWholeAmounts(depositCurrency, input.depositAmountCents);

		const status = input.confirmed
			? RentalContractStatus.RESERVED
			: RentalContractStatus.DRAFT;

		try {
			const contract = await this.db.$transaction(async (tx) => {
				await lockVehicle(tx, input.vehicleId);
				await assertAvailable(tx, input.vehicleId, startDate, endDate);

				const created = await tx.rentalContract.create({
					data: {
						vehicleId: input.vehicleId,
						contactId: input.contactId,
						ownerId: input.ownerId,
						channel: input.channel,
						status,
						startDate,
						endDate,
						pickupTime: input.pickupTime ?? null,
						returnTime: input.returnTime ?? null,
						...handover,
						withDriver: input.withDriver ?? false,
						driverDailySupplement,
						pricePerDay,
						currency,
						totalAmount,
						...fx,
						mileageIncludedPerDay:
							input.mileageIncludedPerDay ??
							terms?.category?.mileageIncludedPerDay ??
							null,
						extraMileageFeePerKm: decimalFromCents(
							input.extraMileageFeePerKmCents,
						),
						depositAmount,
						depositCurrency,
						depositMethod: input.depositMethod ?? DepositMethod.NONE,
						notes: input.notes ?? null,
					},
					select: { id: true, vehicleId: true },
				});

				if (input.mileagePricingRules) {
					await tx.rentalContractMileageRule.createMany({
						data: input.mileagePricingRules.map((rule, position) => ({
							contractId: created.id,
							kilometers: rule.kilometers,
							pricePerKm:
								decimalFromCents(rule.pricePerKmCents) ??
								new PrismaNamespace.Decimal(0),
							position,
						})),
					});
				}

				await tx.rentalContractDriver.create({
					data: {
						contractId: created.id,
						contactId: input.contactId,
						role: DriverRole.PRIMARY,
					},
				});

				await this.record(tx, {
					rentalContractId: created.id,
					contactId: input.contactId,
					createdById: actingUserId ?? input.ownerId,
					subject: "Réservation créée",
					meta: { to: status },
				});
				await this.refreshVehicleStatus(tx, input.vehicleId, status);

				return created;
			});

			this.logger.log({
				message: "Rental contract created",
				rentalContractId: contract.id,
				vehicleId: contract.vehicleId,
			});

			return contract;
		} catch (error) {
			throw this.translateRelations(error);
		}
	}

	async update(
		id: string,
		input: RentalContractUpdateInput,
		actingUserId?: string,
	) {
		if (
			input.pricePerDayCents !== undefined ||
			input.currency !== undefined ||
			input.mileageIncludedPerDay !== undefined ||
			input.extraMileageFeePerKmCents !== undefined ||
			input.mileagePricingRules !== undefined
		) {
			assertAllowed("tariff.write");
		}

		const current = await this.db.rentalContract.findUnique({
			where: { id },
			select: {
				...TRANSITION_SELECT,
				pricePerDay: true,
				currency: true,
				pickupPlace: true,
				returnPlace: true,
				flightNumber: true,
				deliveryAddress: true,
				deliveryFee: true,
				withDriver: true,
				driverDailySupplement: true,
				extraMileageAmount: true,
				lateFee: true,
				damageAmount: true,
				signedAt: true,
			},
		});

		if (!current) {
			throw new NotFoundException(`Aucun contrat avec l’identifiant ${id}.`);
		}

		this.assertEditable(current.status, input);

		if (current.signedAt && input.contractDocumentUrl !== undefined) {
			throw new BusinessRuleError(
				"FACTURE_VERROUILLEE",
				"Le contrat signé ne peut pas être remplacé.",
			);
		}

		const data: Prisma.RentalContractUpdateInput = {};
		let startDate = current.startDate;
		let endDate = current.endDate;
		let pricePerDay = current.pricePerDay;
		let driverDailySupplement = current.driverDailySupplement;
		let deliveryFee = current.deliveryFee;
		let currency = normalizeCurrency(current.currency);
		let recompute = false;

		if (
			!isFcfa(currency) &&
			(input.pricePerDayCents !== undefined ||
				input.extraMileageFeePerKmCents !== undefined ||
				input.mileagePricingRules !== undefined)
		) {
			throw new BadRequestException(
				`Ce contrat est en ${currency} : ses tarifs ne se modifient plus. Créez un nouveau contrat en FCFA.`,
			);
		}

		if (input.startDate !== undefined) {
			startDate = requireDate(input.startDate);
			recompute = true;
		}
		if (input.endDate !== undefined) {
			endDate = requireDate(input.endDate);
			recompute = true;
		}
		if (input.pickupTime !== undefined) data.pickupTime = input.pickupTime;
		if (input.returnTime !== undefined) data.returnTime = input.returnTime;
		this.assertDuration(startDate, endDate);

		const moved = input.startDate !== undefined || input.endDate !== undefined;

		if (moved) {
			await assertCanBook(this.db, this.renters(current), endDate);
			await this.vehicleTerms(current.vehicleId, startDate);
			data.startDate = startDate;
			data.endDate = endDate;
		}

		if (input.pricePerDayCents !== undefined) {
			pricePerDay = decimalFromCents(input.pricePerDayCents) ?? pricePerDay;
			data.pricePerDay = pricePerDay;
			recompute = true;
		}
		if (input.currency !== undefined) {
			currency = normalizeCurrency(input.currency);
			data.currency = currency;
			recompute = true;
		}
		if (
			input.pickupPlace !== undefined ||
			input.returnPlace !== undefined ||
			input.flightNumber !== undefined ||
			input.deliveryAddress !== undefined
		) {
			const handover = await this.handover(
				{
					pickupPlace: input.pickupPlace ?? current.pickupPlace,
					returnPlace: input.returnPlace ?? current.returnPlace,
					flightNumber:
						input.flightNumber === undefined
							? current.flightNumber
							: input.flightNumber,
					deliveryAddress:
						input.deliveryAddress === undefined
							? current.deliveryAddress
							: input.deliveryAddress,
				},
				currency,
			);
			Object.assign(data, handover);
			deliveryFee = handover.deliveryFee;
			recompute = true;
		}
		if (input.withDriver !== undefined) {
			const terms = await this.vehicleTerms(current.vehicleId, startDate);
			driverDailySupplement =
				input.withDriver && terms?.category?.currency === currency
					? terms.category.driverDailySupplement
					: new PrismaNamespace.Decimal(0);
			data.withDriver = input.withDriver;
			data.driverDailySupplement = driverDailySupplement;
			recompute = true;
		}
		if (input.mileageIncludedPerDay !== undefined) {
			data.mileageIncludedPerDay = input.mileageIncludedPerDay;
		}
		if (input.extraMileageFeePerKmCents !== undefined) {
			data.extraMileageFeePerKm = decimalFromCents(
				input.extraMileageFeePerKmCents,
			);
		}
		if (input.mileagePricingRules !== undefined) {
			data.mileageRules = {
				deleteMany: {},
				create: input.mileagePricingRules.map((rule, position) => ({
					kilometers: rule.kilometers,
					pricePerKm:
						decimalFromCents(rule.pricePerKmCents) ??
						new PrismaNamespace.Decimal(0),
					position,
				})),
			};
		}
		if (input.contractDocumentUrl !== undefined) {
			data.contractDocumentUrl = input.contractDocumentUrl;
		}
		if (input.notes !== undefined) data.notes = input.notes;

		assertWholeAmounts(
			currency,
			input.pricePerDayCents,
			input.extraMileageFeePerKmCents,
			...(input.mileagePricingRules?.map((rule) => rule.pricePerKmCents) ?? []),
		);

		if (
			recompute ||
			input.mileageIncludedPerDay !== undefined ||
			input.extraMileageFeePerKmCents !== undefined ||
			input.mileagePricingRules !== undefined
		) {
			await assertNotInvoiced(this.db, id);
		}

		if (recompute) {
			const zero = new PrismaNamespace.Decimal(0);
			const totalAmount = pricePerDay
				.plus(driverDailySupplement)
				.times(daysBetween(startDate, endDate))
				.plus(deliveryFee)
				.plus(current.extraMileageAmount ?? zero)
				.plus(current.lateFee)
				.plus(current.damageAmount ?? zero);
			data.totalAmount = totalAmount;
			Object.assign(
				data,
				await this.conversion.convertFields(totalAmount, currency),
			);
		}

		const extended =
			current.status !== RentalContractStatus.DRAFT &&
			current.status !== RentalContractStatus.RESERVED &&
			endDate.getTime() !== current.endDate.getTime();

		try {
			return await this.db.$transaction(async (tx) => {
				if (moved) {
					await lockVehicle(tx, current.vehicleId);
					await assertAvailable(tx, current.vehicleId, startDate, endDate, id);
				}

				if (input.fields) {
					await this.fields.applyValues(
						tx,
						"RENTAL_CONTRACT",
						id,
						input.fields,
					);
				}

				if (extended) {
					await this.record(tx, {
						rentalContractId: id,
						contactId: current.contactId,
						createdById: actingUserId ?? current.ownerId,
						subject: "Prolongation",
						meta: {
							previousEndDate: current.endDate.toISOString(),
							endDate: endDate.toISOString(),
						},
					});
				}

				return await tx.rentalContract.update({
					where: { id },
					data,
					select: { id: true },
				});
			});
		} catch (error) {
			throw this.translate(error, id);
		}
	}

	async delete(id: string): Promise<{ id: string; archived: boolean }> {
		assertAllowed("contract.delete");

		let deleted: { targets: StampTargets | null; archived: boolean };

		try {
			deleted = await this.db.$transaction(async (tx) => {
				const contract = await tx.rentalContract.findUnique({
					where: { id },
					select: {
						status: true,
						vehicle: { select: { plateNumber: true } },
						contact: { select: { firstName: true, lastName: true } },
						_count: { select: { payments: true, invoices: true } },
					},
				});

				if (!contract) {
					throw new NotFoundException(
						`Aucun contrat de location avec l’identifiant ${id}.`,
					);
				}

				const closed =
					contract.status === RentalContractStatus.COMPLETED ||
					contract.status === RentalContractStatus.CANCELLED;

				if (!closed && contract.status !== RentalContractStatus.DRAFT) {
					throw new BusinessRuleError(
						"LOCATION_EN_COURS",
						"Cette location est confirmée ou en cours : annulez-la ou clôturez-la avant de la supprimer.",
					);
				}

				const archived = closed || hasHistory(contract._count);
				let targets: StampTargets | null = null;

				if (archived) {
					await tx.rentalContract.update({
						where: { id },
						data: { deletedAt: new Date() },
					});
				} else {
					targets = await this.stamp.targetsOf({ rentalContractId: id }, tx);
					await tx.rentalContract.delete({ where: { id } });
				}

				await recordAudit(tx, {
					action: AuditAction.RECORD_DELETED,
					entityType: "rentalContract",
					entityId: id,
					entityLabel: contractLabel(contract),
					before: { status: contract.status },
					after: { archived },
				});

				return { targets, archived };
			});
		} catch (error) {
			throw this.translate(error, id);
		}

		if (deleted.targets) {
			await this.stamp.recomputeAfterDelete(deleted.targets, {
				rentalContractId: id,
			});
		}

		this.logger.log({
			message: "Rental contract deleted",
			rentalContractId: id,
			archived: deleted.archived,
		});

		return { id, archived: deleted.archived };
	}

	async setStatus(input: SetRentalContractStatusInput, actingUserId: string) {
		const contract = await this.transitionRow(input.id);

		if (contract.status === input.status) {
			return { id: contract.id, status: contract.status, changed: false };
		}

		if (!canTransition(contract.status, input.status)) {
			refused(contract.status, input.status);
		}

		if (input.status === RentalContractStatus.ACTIVE) {
			await this.depart(contract, {}, actingUserId);
			return { id: contract.id, status: input.status, changed: true };
		}

		if (input.status === RentalContractStatus.LATE) {
			throw new BusinessRuleError(
				"TRANSITION_INTERDITE",
				"Le passage en retard est fait automatiquement.",
			);
		}

		if (
			input.status === RentalContractStatus.RETURN_CHECK ||
			input.status === RentalContractStatus.DISPUTE
		) {
			throw new BusinessRuleError(
				"RETOUR_INVALIDE",
				"Enregistrez le retour du véhicule.",
			);
		}

		if (contract.status === RentalContractStatus.DISPUTE) {
			throw new BusinessRuleError(
				"LITIGE_OUVERT",
				"Le gérant doit clôturer le litige avec le montant final.",
			);
		}

		const cancelling = input.status === RentalContractStatus.CANCELLED;
		const cancelledReason = input.cancelledReason?.trim();
		const cancellationCode = cancelling
			? (input.cancellationCode ?? CancellationCode.OTHER)
			: null;

		if (cancelling) {
			if (!cancelledReason) {
				throw new BusinessRuleError(
					"ANNULATION_REFUSEE",
					"Indiquez le motif de l’annulation : il sert en cas de litige sur la caution.",
				);
			}
			if (
				cancellationCode === CancellationCode.NO_SHOW &&
				new Date() < noShowFrom(contract.startDate, contract.pickupTime)
			) {
				throw new BusinessRuleError(
					"ANNULATION_REFUSEE",
					"Une absence s’enregistre à partir de 2 h après l’heure de départ prévue.",
				);
			}
		}

		if (input.status === RentalContractStatus.RESERVED) {
			await assertCanBook(this.db, this.renters(contract), contract.endDate);
		}

		const now = new Date();

		await this.db.$transaction(async (tx) => {
			if (input.status === RentalContractStatus.RESERVED) {
				await lockVehicle(tx, contract.vehicleId);
				await assertAvailable(
					tx,
					contract.vehicleId,
					contract.startDate,
					contract.endDate,
					contract.id,
				);
			}

			await this.move(tx, contract, input.status, actingUserId, {
				data: {
					cancelledAt: cancelling ? now : null,
					cancelledReason: cancelling ? cancelledReason : null,
					cancellationCode,
				},
				body: cancelledReason,
			});

			if (cancellationCode === CancellationCode.NO_SHOW) {
				await this.countNoShow(tx, contract.contactId, null, cancellationCode);
			}

			if (cancelling) {
				await this.audit(tx, contract.id, AuditAction.BOOKING_CANCELLED, {
					before: { status: contract.status },
					after: { status: input.status, cancellationCode, cancelledReason },
				});
			}
		});

		await this.stamp.touch({ rentalContractId: contract.id }, now);

		return { id: contract.id, status: input.status, changed: true };
	}

	async recordPickup(input: RecordPickupInput, actingUserId?: string) {
		const contract = await this.transitionRow(input.id);
		const details = {
			mileageAtPickup: input.mileageAtPickup,
			fuelLevelAtPickup: input.fuelLevelAtPickup,
			actualPickupAt: input.actualPickupAt,
		};

		if (contract.status !== RentalContractStatus.ACTIVE) {
			await this.depart(contract, details, actingUserId ?? contract.ownerId);
			return { id: contract.id, status: RentalContractStatus.ACTIVE };
		}

		await this.db.rentalContract.update({
			where: { id: input.id },
			data: {
				mileageAtPickup: input.mileageAtPickup,
				fuelLevelAtPickup: input.fuelLevelAtPickup,
				actualPickupAt: parseDate(input.actualPickupAt ?? null) ?? undefined,
			},
		});

		return { id: contract.id, status: contract.status };
	}

	async assertMayDepart(id: string, photos: number): Promise<void> {
		const contract = await this.transitionRow(id);
		if (contract.status === RentalContractStatus.ACTIVE) return;

		await this.assertDeparture(contract, new Date(), photos);
	}

	async assertMayReturn(id: string, mileageAtReturn: number): Promise<void> {
		const contract = await this.db.rentalContract.findUnique({
			where: { id },
			select: { status: true, mileageAtPickup: true },
		});

		if (!contract) {
			throw new NotFoundException(`Aucun contrat avec l’identifiant ${id}.`);
		}

		this.assertReturn(contract, mileageAtReturn);
	}

	async recordReturn(input: RecordReturnInput, actingUserId?: string) {
		const contract = await this.db.rentalContract.findUnique({
			where: { id: input.id },
			select: {
				...TRANSITION_SELECT,
				pricePerDay: true,
				currency: true,
				deliveryFee: true,
				driverDailySupplement: true,
				mileageIncludedPerDay: true,
				extraMileageFeePerKm: true,
				mileageAtPickup: true,
				mileageRules: {
					orderBy: { position: "asc" },
					select: { kilometers: true, pricePerKm: true },
				},
			},
		});

		if (!contract) {
			throw new NotFoundException(
				`Aucun contrat avec l’identifiant ${input.id}.`,
			);
		}

		this.assertReturn(contract, input.mileageAtReturn);

		const actorId = actingUserId ?? contract.ownerId;
		const actualReturnAt =
			parseDate(input.actualReturnAt ?? null) ?? new Date();
		const days = daysBetween(contract.startDate, contract.endDate);
		const extraAmount = extraMileageAmount(
			contract.mileageAtPickup === null
				? 0
				: input.mileageAtReturn - contract.mileageAtPickup,
			contract.mileageIncludedPerDay,
			days,
			contract.mileageRules,
			contract.extraMileageFeePerKm,
		);
		const overdueDays = lateDays(
			rentalInstant(contract.endDate, contract.returnTime, "end"),
			actualReturnAt,
		);
		const lateFee = contract.pricePerDay.times(overdueDays);
		const totalAmount = contract.pricePerDay
			.plus(contract.driverDailySupplement)
			.times(days)
			.plus(contract.deliveryFee)
			.plus(extraAmount)
			.plus(lateFee);
		const fx = await this.conversion.convertFields(
			totalAmount,
			contract.currency,
		);

		const damage = input.damage ?? null;
		const estimate = damage
			? (decimalFromCents(damage.estimateCents) ??
				new PrismaNamespace.Decimal(0))
			: null;
		assertWholeAmounts(contract.currency, damage?.estimateCents);
		const outcome = damage
			? RentalContractStatus.DISPUTE
			: RentalContractStatus.COMPLETED;
		const held = await depositHeld(
			this.db,
			contract.id,
			contract.depositCurrency,
		);

		await this.db.$transaction(async (tx) => {
			await this.move(
				tx,
				contract,
				RentalContractStatus.RETURN_CHECK,
				actorId,
				{
					data: {
						mileageAtReturn: input.mileageAtReturn,
						fuelLevelAtReturn: input.fuelLevelAtReturn,
						actualReturnAt,
						extraMileageAmount: extraAmount,
						lateDays: overdueDays,
						lateFee,
						lateFeeStatus: lateFee.isZero() ? null : PenaltyStatus.PENDING,
						totalAmount,
						...fx,
					},
				},
			);

			await tx.vehicle.update({
				where: { id: contract.vehicleId },
				data: { mileage: input.mileageAtReturn },
			});

			await tx.vehicleMileageEntry.upsert({
				where: { contractId: contract.id },
				create: {
					vehicleId: contract.vehicleId,
					contractId: contract.id,
					mileage: input.mileageAtReturn,
					recordedAt: actualReturnAt,
				},
				update: {
					vehicleId: contract.vehicleId,
					mileage: input.mileageAtReturn,
					recordedAt: actualReturnAt,
				},
			});

			if (damage && estimate) {
				await tx.maintenanceRecord.create({
					data: {
						vehicleId: contract.vehicleId,
						type: MaintenanceType.ACCIDENT,
						description: damage.description,
						cost: estimate,
						currency: contract.currency,
						blocksAvailability: true,
						odometerAtService: input.mileageAtReturn,
					},
				});
			}

			await this.move(
				tx,
				{ ...contract, status: RentalContractStatus.RETURN_CHECK },
				outcome,
				actorId,
				{
					data: estimate
						? {
								depositRetainedAmount: PrismaNamespace.Decimal.min(
									estimate,
									held,
								),
							}
						: {},
					body: damage?.description,
				},
			);

			if (outcome === RentalContractStatus.COMPLETED) {
				await ensureDraft(tx, contract);
			}

			if (estimate) {
				await this.audit(tx, contract.id, AuditAction.DEPOSIT_RETAINED, {
					before: { depositHeld: held },
					after: {
						depositRetainedAmount: PrismaNamespace.Decimal.min(estimate, held),
						damageEstimate: estimate,
						currency: contract.currency,
					},
				});
			}
		});

		await this.stamp.touch({ rentalContractId: contract.id }, actualReturnAt);

		return { id: contract.id, status: outcome };
	}

	async closeDispute(input: CloseDisputeInput, actingUserId: string) {
		assertAllowed("contract.closeDispute");

		const contract = await this.db.rentalContract.findUnique({
			where: { id: input.id },
			select: { ...TRANSITION_SELECT, totalAmount: true, currency: true },
		});

		if (!contract) {
			throw new NotFoundException(
				`Aucun contrat avec l’identifiant ${input.id}.`,
			);
		}

		if (contract.status !== RentalContractStatus.DISPUTE) {
			refused(contract.status, RentalContractStatus.COMPLETED);
		}

		assertWholeAmounts(contract.currency, input.finalAmountCents);
		const damageAmount =
			decimalFromCents(input.finalAmountCents) ??
			new PrismaNamespace.Decimal(0);
		const held = await depositHeld(
			this.db,
			contract.id,
			contract.depositCurrency,
		);
		const retained = PrismaNamespace.Decimal.min(damageAmount, held);
		const returned = held.minus(retained);
		const totalAmount = contract.totalAmount.plus(damageAmount);
		const fx = await this.conversion.convertFields(
			totalAmount,
			contract.currency,
		);
		const settlement = held.isZero()
			? {}
			: {
					depositReturnedAmount: returned,
					depositReturnedAt: new Date(),
					depositStatus: retained.isZero()
						? DepositStatus.RETURNED
						: returned.isZero()
							? DepositStatus.FORFEITED
							: DepositStatus.PARTIALLY_RETURNED,
				};

		await this.db.$transaction(async (tx) => {
			await this.move(
				tx,
				contract,
				RentalContractStatus.COMPLETED,
				actingUserId,
				{
					data: {
						damageAmount,
						depositRetainedAmount: retained,
						...settlement,
						totalAmount,
						...fx,
					},
				},
			);
			await ensureDraft(tx, contract);
			await this.audit(tx, contract.id, AuditAction.DISPUTE_CLOSED, {
				before: { status: RentalContractStatus.DISPUTE },
				after: {
					status: RentalContractStatus.COMPLETED,
					damageAmount,
					depositRetainedAmount: retained,
					depositReturnedAmount:
						"depositReturnedAmount" in settlement
							? settlement.depositReturnedAmount
							: null,
					currency: contract.currency,
				},
			});
		});

		return { id: contract.id, status: RentalContractStatus.COMPLETED };
	}

	async waiveDeposit(input: WaiveDepositInput, actingUserId: string) {
		assertAllowed("contract.waiveDeposit");

		const contract = await this.transitionRow(input.id);

		if (!canTransition(contract.status, RentalContractStatus.CANCELLED)) {
			refused(contract.status, RentalContractStatus.ACTIVE);
		}

		await this.db.$transaction(async (tx) => {
			await tx.rentalContract.update({
				where: { id: input.id },
				data: { depositWaivedReason: input.reason },
			});
			await this.audit(tx, contract.id, AuditAction.DEPOSIT_WAIVED, {
				after: { depositWaivedReason: input.reason },
			});
			await this.record(tx, {
				rentalContractId: contract.id,
				contactId: contract.contactId,
				createdById: actingUserId,
				subject: "Départ sans caution autorisé",
				body: input.reason,
				meta: {},
			});
		});

		return { id: contract.id };
	}

	async setDepositStatus(input: SetDepositStatusInput) {
		const contract = await this.db.rentalContract.findUnique({
			where: { id: input.id },
			select: {
				status: true,
				depositStatus: true,
				depositCurrency: true,
				totalAmount: true,
				currency: true,
			},
		});

		if (!contract) {
			throw new NotFoundException(
				`Aucun contrat avec l’identifiant ${input.id}.`,
			);
		}

		if (contract.status === RentalContractStatus.DISPUTE) {
			throw new BusinessRuleError(
				"LITIGE_OUVERT",
				"La caution se règle à la clôture du litige.",
			);
		}

		if (contract.depositStatus !== DepositStatus.HELD) {
			throw new BadRequestException("Cette caution a déjà été réglée.");
		}

		assertWholeAmounts(contract.currency, input.depositReturnedAmountCents);

		const returnedAmount =
			input.depositStatus === DepositStatus.FORFEITED
				? new PrismaNamespace.Decimal(0)
				: decimalFromCents(input.depositReturnedAmountCents);

		if (
			input.depositStatus !== DepositStatus.FORFEITED &&
			returnedAmount === null
		) {
			throw new BadRequestException(
				"Indiquez le montant de la caution restitué.",
			);
		}

		const held = await depositHeld(this.db, input.id, contract.depositCurrency);

		if (held.isZero()) {
			throw new BadRequestException(
				"Aucune caution n’a été encaissée sur ce contrat.",
			);
		}

		if (returnedAmount?.greaterThan(held)) {
			throw new BadRequestException("Ce montant dépasse la caution détenue.");
		}

		// The retained portion of the deposit (forfeited, or the unreturned
		// remainder of a partial return) is a real charge, not held security
		// anymore, so it joins the contract's total.
		const retainedAmount = held.minus(
			returnedAmount ?? new PrismaNamespace.Decimal(0),
		);
		if (!retainedAmount.isZero()) {
			await assertNotInvoiced(this.db, input.id);
		}
		const totalAmount = contract.totalAmount.plus(retainedAmount);
		const fx = await this.conversion.convertFields(
			totalAmount,
			contract.currency,
		);

		const updated = await this.db.$transaction(async (tx) => {
			const row = await tx.rentalContract.update({
				where: { id: input.id },
				data: {
					depositStatus: input.depositStatus,
					depositReturnedAmount: returnedAmount,
					depositReturnedAt: new Date(),
					totalAmount,
					...fx,
				},
				select: { id: true, depositStatus: true },
			});

			if (!retainedAmount.isZero()) {
				await this.audit(tx, input.id, AuditAction.DEPOSIT_RETAINED, {
					before: { depositStatus: contract.depositStatus },
					after: {
						depositStatus: input.depositStatus,
						depositRetainedAmount: retainedAmount,
						depositReturnedAmount: returnedAmount,
					},
				});
			}

			return row;
		});

		await syncPaidStatus(this.db, input.id);

		return updated;
	}

	async decideLateFee(input: DecideLateFeeInput, actingUserId: string) {
		assertAllowed("invoice.approvePenalty");

		const contract = await this.db.rentalContract.findUnique({
			where: { id: input.id },
			select: {
				id: true,
				contactId: true,
				currency: true,
				totalAmount: true,
				lateFee: true,
				lateFeeStatus: true,
			},
		});

		if (!contract) {
			throw new NotFoundException(
				`Aucun contrat avec l’identifiant ${input.id}.`,
			);
		}

		const waive = input.decision === "WAIVE";
		const reason = input.reason?.trim() || null;

		if (waive && !reason) {
			throw new BadRequestException(
				"Indiquez le motif de l’annulation de la pénalité.",
			);
		}

		const totalAmount = waive
			? contract.totalAmount.minus(contract.lateFee)
			: contract.totalAmount;
		const fx = waive
			? await this.conversion.convertFields(totalAmount, contract.currency)
			: {};
		const status = waive ? PenaltyStatus.WAIVED : PenaltyStatus.APPROVED;

		await this.db.$transaction(async (tx) => {
			const { count } = await tx.rentalContract.updateMany({
				where: { id: contract.id, lateFeeStatus: PenaltyStatus.PENDING },
				data: { lateFeeStatus: status },
			});

			if (count !== 1) {
				throw new BusinessRuleError(
					"TRANSITION_INTERDITE",
					"Aucune pénalité n’attend de validation sur ce contrat.",
				);
			}

			await tx.rentalContract.update({
				where: { id: contract.id },
				data: waive
					? { lateFee: 0, lateFeeWaivedReason: reason, totalAmount, ...fx }
					: {},
			});

			await this.record(tx, {
				rentalContractId: contract.id,
				contactId: contract.contactId,
				createdById: actingUserId,
				subject: waive
					? "Pénalité de retard annulée"
					: "Pénalité de retard validée",
				body: reason,
				meta: {},
			});

			await this.audit(tx, contract.id, AuditAction.LATE_FEE_DECIDED, {
				before: {
					lateFeeStatus: PenaltyStatus.PENDING,
					lateFee: contract.lateFee,
				},
				after: {
					lateFeeStatus: status,
					lateFee: waive ? 0 : contract.lateFee,
					reason,
				},
			});
		});

		return { id: contract.id, status };
	}

	async driverOptions(contractId: string) {
		const contract = await this.db.rentalContract.findUnique({
			where: { id: contractId },
			select: { drivers: { select: { contactId: true } } },
		});

		if (!contract) {
			throw new NotFoundException(
				`Aucun contrat avec l’identifiant ${contractId}.`,
			);
		}

		return await this.db.contact.findMany({
			where: { id: { notIn: contract.drivers.map((row) => row.contactId) } },
			select: CONTACT_SELECT,
			orderBy: [{ firstName: "asc" }, { lastName: "asc" }],
			take: 100,
		});
	}

	async attachDriver(input: AttachDriverInput) {
		const contact = await this.db.contact.findUnique({
			where: { id: input.contactId },
			select: { id: true },
		});

		if (!contact) {
			throw new NotFoundException(
				`Aucun client avec l’identifiant ${input.contactId}.`,
			);
		}

		const contract = await this.db.rentalContract.findUnique({
			where: { id: input.contractId },
			select: { status: true, endDate: true },
		});

		if (!contract) {
			throw new NotFoundException(
				`Aucun contrat avec l’identifiant ${input.contractId}.`,
			);
		}

		const assertEligible =
			contract.status === RentalContractStatus.ACTIVE
				? assertCanDepart
				: assertCanBook;
		await assertEligible(this.db, [input.contactId], contract.endDate);

		await this.db.rentalContractDriver.upsert({
			where: {
				contractId_contactId: {
					contractId: input.contractId,
					contactId: input.contactId,
				},
			},
			create: {
				contractId: input.contractId,
				contactId: input.contactId,
				role: input.role ?? DriverRole.ADDITIONAL,
			},
			update: input.role ? { role: input.role } : {},
		});

		return { contractId: input.contractId, contactId: input.contactId };
	}

	async detachDriver(input: DetachDriverInput) {
		await requireOwned(this.db, { rentalContractId: input.contractId });

		const { count } = await this.db.rentalContractDriver.deleteMany({
			where: { contractId: input.contractId, contactId: input.contactId },
		});

		if (count === 0) {
			throw new NotFoundException(
				"Cette personne n’est pas conductrice sur ce contrat.",
			);
		}

		return { contractId: input.contractId, contactId: input.contactId };
	}

	async setDriverRole(input: SetDriverRoleInput) {
		await requireOwned(this.db, { rentalContractId: input.contractId });

		const { count } = await this.db.rentalContractDriver.updateMany({
			where: { contractId: input.contractId, contactId: input.contactId },
			data: { role: input.role },
		});

		if (count === 0) {
			throw new NotFoundException(
				"Cette personne n’est pas conductrice sur ce contrat.",
			);
		}

		return {
			contractId: input.contractId,
			contactId: input.contactId,
			role: input.role,
		};
	}

	async bulkAssignOwner(
		input: RentalContractBulkOwnerInput,
	): Promise<BulkResult> {
		await requireOwner(this.db, input.ownerId);

		const ids = [...new Set(input.ids)];
		const { count } = await this.db.rentalContract.updateMany({
			where: { id: { in: ids } },
			data: { ownerId: input.ownerId },
		});

		return {
			requested: ids.length,
			succeeded: count,
			failed: ids.length - count,
			message: null,
		};
	}

	async bulkDelete(ids: string[]): Promise<BulkResult> {
		assertAllowed("contract.delete");

		return runBulk(ids, (id) => this.delete(id));
	}

	private async inBusinessCurrency(
		amount: PrismaNamespace.Decimal,
		currency: string,
	): Promise<PrismaNamespace.Decimal> {
		if (isFcfa(currency)) return amount;
		const factor = (await fcfaRates(this.db, [currency])).get(
			normalizeCurrency(currency),
		);
		if (!factor) {
			throw new BadRequestException(
				"Le tarif de ce véhicule est dans une autre devise et aucun taux vers le franc CFA n’est connu. Mettez le tarif en FCFA.",
			);
		}
		return amount.times(factor).toDecimalPlaces(0);
	}

	private isLate(
		status: RentalContractStatus,
		endDate: Date,
		returnTime: string | null,
		now: Date,
	): boolean {
		if (status === RentalContractStatus.LATE) return true;
		if (status !== RentalContractStatus.ACTIVE) return false;

		const due = rentalInstant(endDate, returnTime, "end").getTime();

		return now.getTime() - due > LATE_TOLERANCE_MS;
	}

	private assertDuration(startDate: Date, endDate: Date): void {
		if (endDate <= startDate) {
			throw new BusinessRuleError(
				"DUREE_INVALIDE",
				"La date de retour doit suivre la date de départ.",
			);
		}
	}

	private assertEditable(
		status: RentalContractStatus,
		input: RentalContractUpdateInput,
	): void {
		if (
			status === RentalContractStatus.DRAFT ||
			status === RentalContractStatus.RESERVED
		) {
			return;
		}

		const locked = [
			input.startDate,
			input.pickupTime,
			input.pickupPlace,
			input.returnPlace,
			input.flightNumber,
			input.deliveryAddress,
			input.withDriver,
		];
		const onRoad =
			status === RentalContractStatus.ACTIVE ||
			status === RentalContractStatus.LATE;
		const closed =
			status === RentalContractStatus.COMPLETED ||
			status === RentalContractStatus.CANCELLED;

		if (!onRoad) locked.push(input.endDate, input.returnTime);
		if (closed) {
			locked.push(input.currency);
			if (
				input.pricePerDayCents !== undefined ||
				input.mileagePricingRules !== undefined ||
				input.mileageIncludedPerDay !== undefined ||
				input.extraMileageFeePerKmCents !== undefined
			) {
				locked.push("tariff");
			}
		}

		if (locked.some((value) => value !== undefined)) {
			throw new BusinessRuleError(
				"TRANSITION_INTERDITE",
				`Un contrat « ${STATUS_LABEL[status]} » ne peut plus être modifié.`,
			);
		}
	}

	private async handover(
		input: {
			pickupPlace?: HandoverPlace;
			returnPlace?: HandoverPlace;
			flightNumber?: string | null;
			deliveryAddress?: string | null;
		},
		currency: string,
	) {
		const pickupPlace = input.pickupPlace ?? HandoverPlace.AGENCY;
		const returnPlace = input.returnPlace ?? HandoverPlace.AGENCY;
		const places = [pickupPlace, returnPlace];
		const airport = places.includes(HandoverPlace.AIRPORT);
		const address = places.includes(HandoverPlace.ADDRESS);
		const flightNumber = input.flightNumber?.trim() || null;
		const deliveryAddress = input.deliveryAddress?.trim() || null;

		if (airport && !flightNumber) {
			throw new BusinessRuleError(
				"VOL_MANQUANT",
				"Indiquez le numéro de vol pour une remise à l’aéroport.",
			);
		}

		if (address && !deliveryAddress) {
			throw new BadRequestException("Indiquez l’adresse de livraison.");
		}

		let deliveryFee = new PrismaNamespace.Decimal(0);

		if (airport || address) {
			const agency = await this.db.organization.findUnique({
				where: { id: requireTenant() },
				select: { airportDeliveryFee: true, addressDeliveryFee: true },
			});

			if (agency && airport) {
				deliveryFee = deliveryFee.plus(agency.airportDeliveryFee);
			}
			if (agency && address) {
				deliveryFee = deliveryFee.plus(agency.addressDeliveryFee);
			}
		}

		if (!deliveryFee.isZero() && currency !== "XOF") {
			throw new BadRequestException(
				"Les frais de livraison sont en francs CFA : le contrat doit l’être aussi.",
			);
		}

		return {
			pickupPlace,
			returnPlace,
			flightNumber,
			deliveryAddress,
			deliveryFee,
		};
	}

	private async transitionRow(id: string): Promise<TransitionRow> {
		const contract = await this.db.rentalContract.findUnique({
			where: { id },
			select: TRANSITION_SELECT,
		});

		if (!contract) {
			throw new NotFoundException(`Aucun contrat avec l’identifiant ${id}.`);
		}

		return contract;
	}

	private async departurePhotos(id: string): Promise<number> {
		const inspection = await this.db.vehicleInspection.findFirst({
			where: { rentalContractId: id, type: InspectionType.CHECK_OUT },
			orderBy: { inspectedAt: "desc" },
			select: { photoUrls: true },
		});

		return inspection?.photoUrls.length ?? 0;
	}

	private async audit(
		tx: Prisma.TransactionClient,
		id: string,
		action: AuditAction,
		change: {
			before?: Record<string, unknown>;
			after?: Record<string, unknown>;
		},
	): Promise<void> {
		const row = await tx.rentalContract.findUnique({
			where: { id },
			select: {
				vehicle: { select: { plateNumber: true } },
				contact: { select: { firstName: true, lastName: true } },
			},
		});

		await recordAudit(tx, {
			action,
			entityType: "rentalContract",
			entityId: id,
			entityLabel: row ? contractLabel(row) : null,
			before: change.before,
			after: change.after,
		});
	}

	private async record(
		tx: Prisma.TransactionClient,
		entry: {
			rentalContractId: string;
			contactId: string;
			createdById: string;
			subject: string;
			body?: string | null;
			meta: Prisma.InputJsonObject;
		},
	): Promise<void> {
		await tx.activity.create({
			data: {
				type: ActivityType.STAGE_CHANGE,
				occurredAt: new Date(),
				...entry,
				body: entry.body ?? null,
			},
		});
	}

	private async move(
		tx: Prisma.TransactionClient,
		contract: Pick<TransitionRow, "id" | "status" | "vehicleId" | "contactId">,
		to: RentalContractStatus,
		actorId: string,
		change: {
			data?: Prisma.RentalContractUpdateInput;
			body?: string | null;
		} = {},
	): Promise<void> {
		if (!canTransition(contract.status, to)) refused(contract.status, to);

		const { count } = await tx.rentalContract.updateMany({
			where: { id: contract.id, status: contract.status },
			data: { status: to },
		});
		if (count !== 1) refused(contract.status, to);

		await tx.rentalContract.update({
			where: { id: contract.id },
			data: change.data ?? {},
		});
		await this.record(tx, {
			rentalContractId: contract.id,
			contactId: contract.contactId,
			createdById: actorId,
			subject: `Statut : ${STATUS_LABEL[to]}`,
			body: change.body,
			meta: { from: contract.status, to },
		});
		await this.refreshVehicleStatus(tx, contract.vehicleId, to);
	}

	private async assertDeparture(
		contract: TransitionRow,
		at: Date,
		photos?: number,
	): Promise<void> {
		if (!canTransition(contract.status, RentalContractStatus.ACTIVE)) {
			refused(contract.status, RentalContractStatus.ACTIVE);
		}

		if (blobEnabled()) {
			const taken = photos ?? (await this.departurePhotos(contract.id));
			if (taken < DEPARTURE_PHOTOS) {
				throw new BusinessRuleError(
					"PHOTOS_MANQUANTES",
					`Prenez au moins ${DEPARTURE_PHOTOS} photos du véhicule pour l’état des lieux de départ.`,
				);
			}
		}

		const opens = rentalInstant(
			contract.startDate,
			contract.pickupTime,
			"start",
		).getTime();
		const closes = rentalInstant(
			contract.endDate,
			contract.returnTime,
			"end",
		).getTime();

		if (at.getTime() < opens - DEPARTURE_EARLY_MS || at.getTime() > closes) {
			throw new BusinessRuleError(
				"DEPART_REFUSE",
				"Le départ se fait au plus tôt 24 h avant le début et avant la fin de la réservation.",
			);
		}

		const vehicle = await this.db.vehicle.findUnique({
			where: { id: contract.vehicleId },
			select: {
				status: true,
				category: { select: { depositAmount: true, currency: true } },
			},
		});

		if (
			!vehicle ||
			vehicle.status === VehicleStatus.RENTED ||
			vehicle.status === VehicleStatus.MAINTENANCE ||
			vehicle.status === VehicleStatus.OUT_OF_SERVICE ||
			vehicle.status === VehicleStatus.STOLEN
		) {
			throw new BusinessRuleError(
				"DEPART_REFUSE",
				"Ce véhicule n’est pas disponible pour le départ.",
			);
		}

		await assertCanDepart(this.db, this.renters(contract), contract.endDate);

		const category =
			vehicle.category?.currency === contract.depositCurrency
				? vehicle.category.depositAmount
				: new PrismaNamespace.Decimal(0);
		const required = PrismaNamespace.Decimal.max(
			contract.depositAmount,
			category,
		);

		if (required.isZero() || contract.depositWaivedReason) return;

		const held = await depositHeld(
			this.db,
			contract.id,
			contract.depositCurrency,
		);

		if (held.lessThan(required)) {
			throw new BusinessRuleError(
				"CAUTION_MANQUANTE",
				"Enregistrez le paiement de la caution avant le départ.",
			);
		}
	}

	private async depart(
		contract: TransitionRow,
		details: {
			mileageAtPickup?: number;
			fuelLevelAtPickup?: FuelLevel;
			actualPickupAt?: string | null;
		},
		actorId: string,
	): Promise<void> {
		const actualPickupAt =
			parseDate(details.actualPickupAt ?? null) ?? new Date();

		await this.assertDeparture(contract, actualPickupAt);

		const vehicle = await this.db.vehicle.findUnique({
			where: { id: contract.vehicleId },
			select: { mileage: true },
		});

		await this.db.$transaction(async (tx) => {
			await lockVehicle(tx, contract.vehicleId);
			await this.move(tx, contract, RentalContractStatus.ACTIVE, actorId, {
				data: {
					actualPickupAt,
					mileageAtPickup: details.mileageAtPickup ?? vehicle?.mileage ?? null,
					fuelLevelAtPickup: details.fuelLevelAtPickup,
				},
			});
		});

		await this.stamp.touch({ rentalContractId: contract.id }, actualPickupAt);
	}

	private assertReturn(
		contract: {
			status: RentalContractStatus;
			mileageAtPickup: number | null;
		},
		mileageAtReturn: number,
	): void {
		if (!canTransition(contract.status, RentalContractStatus.RETURN_CHECK)) {
			throw new BusinessRuleError(
				"RETOUR_INVALIDE",
				"Seul un véhicule parti peut être rendu.",
			);
		}

		if (
			contract.mileageAtPickup !== null &&
			mileageAtReturn < contract.mileageAtPickup
		) {
			throw new BusinessRuleError(
				"RETOUR_INVALIDE",
				"Le kilométrage au retour ne peut pas être inférieur à celui du départ.",
			);
		}
	}

	private renters(contract: {
		contactId: string;
		drivers: { contactId: string }[];
	}): string[] {
		return [
			...new Set([
				contract.contactId,
				...contract.drivers.map((driver) => driver.contactId),
			]),
		];
	}

	private async countNoShow(
		tx: Prisma.TransactionClient,
		contactId: string,
		before: CancellationCode | null,
		after: CancellationCode | null,
	): Promise<void> {
		const wasNoShow = before === CancellationCode.NO_SHOW;
		const isNoShow = after === CancellationCode.NO_SHOW;
		if (wasNoShow === isNoShow) return;

		const contact = await tx.contact.update({
			where: { id: contactId },
			data: { noShowCount: { increment: isNoShow ? 1 : -1 } },
			select: { noShowCount: true, status: true },
		});

		if (
			isNoShow &&
			contact.noShowCount >= NO_SHOWS_BEFORE_SUSPENSION &&
			contact.status === ClientStatus.ACTIVE
		) {
			await tx.contact.update({
				where: { id: contactId },
				data: {
					status: ClientStatus.SUSPENDED,
					suspensionReason: NO_SHOW_SUSPENSION,
				},
			});
		}
	}

	private async vehicleTerms(vehicleId: string, startDate: Date) {
		const vehicle = await this.db.vehicle.findUnique({
			where: { id: vehicleId },
			select: {
				dailyRate: true,
				currency: true,
				insuranceExpiresAt: true,
				category: {
					select: {
						dailyRate: true,
						currency: true,
						mileageIncludedPerDay: true,
						driverDailySupplement: true,
					},
				},
			},
		});

		if (vehicle) assertInsured(vehicle.insuranceExpiresAt, startDate);

		return vehicle;
	}

	private async imposedTariff(
		input: RentalContractCreateInput,
		vehicle: Awaited<ReturnType<RentalContractsService["vehicleTerms"]>>,
	) {
		const price = vehicle ? effectiveRate(vehicle) : null;

		if (!price?.dailyRate) {
			throw new ForbiddenException(
				"Ce véhicule n’a pas de tarif. Demandez au gérant d’en définir un.",
			);
		}

		const pricePerDay = await this.inBusinessCurrency(
			price.dailyRate,
			price.currency,
		);
		const asked = decimalFromCents(input.pricePerDayCents);
		const overridden =
			(asked !== null && !asked.equals(pricePerDay)) ||
			(input.mileageIncludedPerDay ?? null) !== null ||
			(input.extraMileageFeePerKmCents ?? null) !== null ||
			(input.mileagePricingRules?.length ?? 0) > 0;

		if (overridden) assertAllowed("tariff.write");

		return { pricePerDay, currency: BUSINESS_CURRENCY };
	}

	private async refreshVehicleStatus(
		tx: Prisma.TransactionClient,
		vehicleId: string,
		reached: RentalContractStatus,
	): Promise<void> {
		const vehicle = await tx.vehicle.findUnique({
			where: { id: vehicleId },
			select: { status: true },
		});

		if (
			!vehicle ||
			vehicle.status === VehicleStatus.OUT_OF_SERVICE ||
			vehicle.status === VehicleStatus.STOLEN
		) {
			return;
		}

		const booking =
			reached === RentalContractStatus.DRAFT ||
			reached === RentalContractStatus.RESERVED;

		if (booking && vehicle.status !== VehicleStatus.AVAILABLE) return;
		if (reached === RentalContractStatus.DRAFT) return;

		const [onRoad, incident, maintenance, reserved] = await Promise.all([
			tx.rentalContract.findFirst({
				where: {
					vehicleId,
					status: {
						in: [RentalContractStatus.ACTIVE, RentalContractStatus.LATE],
					},
				},
				select: { id: true },
			}),
			tx.incident.findFirst({
				where: { vehicleId, resolvedAt: null },
				select: { id: true },
			}),
			tx.maintenanceRecord.findFirst({
				where: { vehicleId, blocksAvailability: true, completedAt: null },
				select: { id: true },
			}),
			tx.rentalContract.findFirst({
				where: { vehicleId, status: RentalContractStatus.RESERVED },
				select: { id: true },
			}),
		]);

		const status = onRoad
			? VehicleStatus.RENTED
			: incident || maintenance
				? VehicleStatus.MAINTENANCE
				: reserved
					? VehicleStatus.RESERVED
					: VehicleStatus.AVAILABLE;

		await tx.vehicle.update({ where: { id: vehicleId }, data: { status } });
	}

	private searchFilter(q: string): Prisma.RentalContractWhereInput {
		const term = q.trim();
		if (!term) return {};

		return {
			OR: [
				{ vehicle: { plateNumber: { contains: term, mode: "insensitive" } } },
				{ vehicle: { make: { contains: term, mode: "insensitive" } } },
				{ vehicle: { model: { contains: term, mode: "insensitive" } } },
				{ contact: { firstName: { contains: term, mode: "insensitive" } } },
				{ contact: { lastName: { contains: term, mode: "insensitive" } } },
			],
		};
	}

	private buildWhere(
		input: RentalContractListInput,
	): Prisma.RentalContractWhereInput {
		const where: Prisma.RentalContractWhereInput = this.searchFilter(input.q);

		if (input.owner !== FACET_ALL) {
			where.ownerId =
				input.owner === FACET_UNASSIGNED ? { in: [] } : input.owner;
		}

		if (input.status !== FACET_ALL) {
			where.status = input.status as RentalContractStatus;
		}

		if (input.vehicle !== FACET_ALL) {
			where.vehicleId = input.vehicle;
		}

		if (input.channel !== FACET_ALL) {
			where.channel = input.channel as RentalChannel;
		}

		return where;
	}

	private async facetCounts(input: RentalContractListInput) {
		const where = this.searchFilter(input.q);

		const [owners, statuses, channels] = await Promise.all([
			this.db.rentalContract.groupBy({
				by: ["ownerId"],
				where,
				_count: { _all: true },
			}),
			this.db.rentalContract.groupBy({
				by: ["status"],
				where,
				_count: { _all: true },
			}),
			this.db.rentalContract.groupBy({
				by: ["channel"],
				where,
				_count: { _all: true },
			}),
		]);

		return {
			owner: countsByKey(owners, "ownerId", FACET_UNASSIGNED),
			status: countsByKey(statuses, "status"),
			channel: countsByKey(channels, "channel"),
		};
	}

	private translate(error: unknown, id: string): unknown {
		if (
			error instanceof PrismaNamespace.PrismaClientKnownRequestError &&
			error.code === "P2025"
		) {
			return new NotFoundException(`Aucun contrat avec l’identifiant ${id}.`);
		}
		return this.translateRelations(error);
	}

	private translateRelations(error: unknown): unknown {
		if (
			error instanceof PrismaNamespace.PrismaClientKnownRequestError &&
			(error.code === "P2003" || error.code === "P2025")
		) {
			return new BadRequestException(
				"Ce véhicule, ce client ou ce responsable n’existe plus.",
			);
		}
		return error;
	}
}
