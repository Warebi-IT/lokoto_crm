import {
	AuditAction,
	type Db,
	type Prisma,
	Prisma as PrismaNamespace,
	VehicleStatus,
	VehicleStatus as VehicleStatusEnum,
} from "@crm/db";
import { normalizeCurrency } from "@crm/db/currency";
import { BOOKING_RENTAL_STATUSES } from "@crm/db/rental-status";
import { closestYearPhoto } from "@crm/db/vehicle-photos";
import {
	BadRequestException,
	Injectable,
	Logger,
	NotFoundException,
} from "@nestjs/common";
import { changedFields, recordAudit } from "../audit/audit-log";
import {
	ActivityStampService,
	type StampTargets,
} from "../crm/activity-stamp.service";
import { type BulkResult, runBulk } from "../crm/bulk";
import { requireOwned } from "../crm/owned";
import { assertNoOpenRental, hasHistory } from "../crm/record-removal";
import {
	assertWholeAmounts,
	decimalFromCents,
	fromCents,
	parseDate,
	toCents,
} from "../crm/values";
import { ConversionService } from "../currency/conversion.service";
import { BUSINESS_CURRENCY } from "../currency/currency.contracts";
import { centsInFcfa, fcfaFactor, fcfaRates, toFcfa } from "../currency/fcfa";
import { InjectDatabase } from "../database/database.constants";
import { FieldsService } from "../fields/fields.service";
import { allowed, assertAllowed } from "../permissions/actor";
import {
	countsByKey,
	FACET_ALL,
	type ListResult,
	paginate,
	resolveOrderBy,
} from "../trpc/list-input";
import { coverFloor } from "./insurance";
import { countPresence, ON_ROAD_STATUSES, presenceOf } from "./presence";
import { effectiveRate } from "./pricing";
import { VehicleImagesService } from "./vehicle-images.service";
import type {
	VehicleAvailabilityInput,
	VehicleBulkStatusInput,
	VehicleCatalogInput,
	VehicleCreateInput,
	VehicleListInput,
	VehicleSetFinancingInput,
	VehicleUpdateInput,
} from "./vehicles.contracts";

const SORTABLE: Record<
	string,
	(dir: Prisma.SortOrder) => Prisma.VehicleOrderByWithRelationInput[]
> = {
	plateNumber: (dir) => [{ plateNumber: dir }],
	make: (dir) => [{ make: dir }, { model: "asc" }],
	status: (dir) => [{ status: dir }],
	type: (dir) => [{ type: dir }],
	dailyRate: (dir) => [
		{ baseAmount: { sort: dir, nulls: "last" } },
		{ category: { currency: "asc" } },
		{ category: { dailyRate: dir } },
	],
	mileage: (dir) => [{ mileage: dir }],
	createdAt: (dir) => [{ createdAt: dir }],
	lastActivity: (dir) => [{ lastActivityAt: { sort: dir, nulls: "last" } }],
};

const EXPIRY_ALERT_DAYS = 30;

const EXPIRY_FIELDS = [
	"insuranceExpiresAt",
	"technicalInspectionExpiresAt",
	"roadTaxExpiresAt",
	"registrationExpiresAt",
] as const;

@Injectable()
export class VehiclesService {
	private readonly logger = new Logger(VehiclesService.name);

	constructor(
		@InjectDatabase() private readonly db: Db,
		private readonly stamp: ActivityStampService,
		private readonly conversion: ConversionService,
		private readonly fields: FieldsService,
		private readonly importer: VehicleImagesService,
	) {}

	async list(input: VehicleListInput) {
		const where = this.buildWhere(input);
		const { skip, take } = paginate(input);
		const base = await this.conversion.reportingCurrency();

		const [rows, total, facetCounts, unconverted] = await Promise.all([
			this.db.vehicle.findMany({
				where,
				skip,
				take,
				orderBy: resolveOrderBy(input, SORTABLE, [{ createdAt: "desc" }]),
				select: {
					id: true,
					type: true,
					fuelType: true,
					make: true,
					model: true,
					year: true,
					seats: true,
					photoUrls: true,
					plateNumber: true,
					status: true,
					marketCategory: true,
					color: true,
					dailyRate: true,
					currency: true,
					baseAmount: true,
					baseCurrency: true,
					category: {
						select: { name: true, dailyRate: true, currency: true },
					},
					mileage: true,
					lastActivityAt: true,
					createdAt: true,
				},
			}),
			this.db.vehicle.count({ where }),
			this.facetCounts(input),
			this.conversion.unconverted("vehicle", where),
		]);

		const tableFields = await this.fields.tableValuesFor(
			"VEHICLE",
			rows.map((row) => row.id),
		);

		const listRates = await fcfaRates(
			this.db,
			rows.flatMap((row) => [row.currency, row.category?.currency]),
		);

		return {
			rows: rows.map(
				({
					category,
					dailyRate,
					baseAmount,
					lastActivityAt,
					createdAt,
					...row
				}) => {
					const price = effectiveRate({ ...row, dailyRate, category });
					const shown = toFcfa(
						{
							currency: price.currency,
							dailyRateCents: toCents(price.dailyRate),
						},
						"currency",
						["dailyRateCents"],
						fcfaFactor({ currency: price.currency }, listRates),
					);

					return {
						...row,
						currency: shown.currency,
						dailyRateCents: shown.dailyRateCents,
						rateInherited: price.rateInherited,
						categoryName: category?.name ?? null,
						baseAmountCents: toCents(baseAmount),
						lastActivityAt: lastActivityAt?.toISOString() ?? null,
						createdAt: createdAt.toISOString(),
						fields: tableFields.get(row.id) ?? {},
					};
				},
			),
			total,
			facetCounts,
			reportingCurrency: base,
			unconverted,
		} satisfies ListResult<unknown> & {
			reportingCurrency: string;
			unconverted: { count: number; currencies: string[] };
		};
	}

	async makes() {
		const rows = await this.db.vehicleCatalog.groupBy({
			by: ["make"],
			orderBy: { make: "asc" },
		});
		return rows.map((row) => row.make);
	}

	async catalog(input: VehicleCatalogInput) {
		const q = input.q.trim();
		return this.db.vehicleCatalog.findMany({
			where: {
				...(input.make ? { make: input.make } : {}),
				...(q
					? {
							OR: [
								{ make: { contains: q, mode: "insensitive" } },
								{ model: { contains: q, mode: "insensitive" } },
							],
						}
					: {}),
			},
			orderBy: [{ make: "asc" }, { model: "asc" }],
			take: input.make ? 300 : 100,
			select: {
				id: true,
				make: true,
				model: true,
				yearFrom: true,
				yearTo: true,
				seats: true,
				fuelType: true,
				photoUrls: true,
			},
		});
	}

	async byId(id: string) {
		const vehicle = await this.db.vehicle.findUnique({
			where: { id },
			select: {
				id: true,
				type: true,
				fuelType: true,
				make: true,
				model: true,
				year: true,
				plateNumber: true,
				vin: true,
				color: true,
				status: true,
				dailyRate: true,
				currency: true,
				baseAmount: true,
				baseCurrency: true,
				fxRate: true,
				fxRateAt: true,
				mileage: true,
				insurancePolicyNumber: true,
				insuranceExpiresAt: true,
				registrationExpiresAt: true,
				technicalInspectionExpiresAt: true,
				roadTaxExpiresAt: true,
				categoryId: true,
				marketCategory: true,
				marketplacePublished: true,
				category: {
					select: { name: true, dailyRate: true, currency: true },
				},
				nextMaintenanceAtKm: true,
				nextMaintenanceAtDate: true,
				photoUrls: true,
				createdAt: true,
				financing: {
					select: {
						type: true,
						principalAmount: true,
						monthlyPayment: true,
						currency: true,
						baseAmount: true,
						interestRate: true,
						fiscalDepreciationRate: true,
						termMonths: true,
						startDate: true,
					},
				},
				mileageHistory: {
					orderBy: { recordedAt: "asc" },
					select: {
						id: true,
						mileage: true,
						recordedAt: true,
						contractId: true,
					},
				},
			},
		});

		if (!vehicle) {
			throw new NotFoundException(`Aucun véhicule avec l’identifiant ${id}.`);
		}

		const {
			dailyRate,
			baseAmount,
			fxRate,
			fxRateAt,
			financing,
			mileageHistory,
			category,
			...rest
		} = vehicle;
		const price = effectiveRate(vehicle);
		const rates = await fcfaRates(this.db, [
			vehicle.currency,
			price.currency,
			financing?.currency,
		]);
		const ownFactor = fcfaFactor({ currency: vehicle.currency }, rates);
		const effectiveFactor = fcfaFactor({ currency: price.currency }, rates);
		const financingFactor = fcfaFactor(
			{ currency: financing?.currency },
			rates,
		);

		const output = {
			...rest,
			fields: await this.fields.valuesFor("VEHICLE", id),
			dailyRateCents: toCents(dailyRate),
			categoryName: category?.name ?? null,
			effectiveDailyRateCents: toCents(price.dailyRate),
			effectiveCurrency: price.currency,
			rateInherited: price.rateInherited,
			baseAmountCents: toCents(baseAmount),
			reportingCurrency: await this.conversion.reportingCurrency(),
			fxRate: fxRate?.toNumber() ?? null,
			fxRateAt: fxRateAt?.toISOString() ?? null,
			insuranceExpiresAt: vehicle.insuranceExpiresAt?.toISOString() ?? null,
			registrationExpiresAt:
				vehicle.registrationExpiresAt?.toISOString() ?? null,
			technicalInspectionExpiresAt:
				vehicle.technicalInspectionExpiresAt?.toISOString() ?? null,
			roadTaxExpiresAt: vehicle.roadTaxExpiresAt?.toISOString() ?? null,
			nextMaintenanceAtDate:
				vehicle.nextMaintenanceAtDate?.toISOString() ?? null,
			createdAt: vehicle.createdAt.toISOString(),
			mileageHistory: mileageHistory.map((entry) => ({
				...entry,
				recordedAt: entry.recordedAt.toISOString(),
			})),
			financing: financing
				? {
						type: financing.type,
						principalAmountCents: toCents(financing.principalAmount),
						monthlyPaymentCents: toCents(financing.monthlyPayment),
						currency: financing.currency,
						baseAmountCents: toCents(financing.baseAmount),
						interestRate: financing.interestRate?.toNumber() ?? null,
						fiscalDepreciationRate:
							financing.fiscalDepreciationRate?.toNumber() ?? null,
						termMonths: financing.termMonths,
						startDate: financing.startDate.toISOString(),
					}
				: null,
		};
		const own = toFcfa(output, "currency", ["dailyRateCents"], ownFactor);
		const effective = toFcfa(
			own,
			"effectiveCurrency",
			["effectiveDailyRateCents"],
			effectiveFactor,
		);

		return {
			...effective,
			financing: effective.financing
				? toFcfa(
						effective.financing,
						"currency",
						["principalAmountCents", "monthlyPaymentCents"],
						financingFactor,
					)
				: null,
		};
	}

	async availability(input: VehicleAvailabilityInput) {
		const startDate = parseDate(input.startDate);
		const endDate = parseDate(input.endDate);
		if (!startDate || !endDate || endDate <= startDate) {
			throw new BadRequestException(
				"La date de retour doit suivre la date de départ.",
			);
		}

		const rows = await this.db.vehicle.findMany({
			where: {
				status: {
					notIn: [
						VehicleStatusEnum.MAINTENANCE,
						VehicleStatusEnum.OUT_OF_SERVICE,
						VehicleStatusEnum.STOLEN,
					],
				},
				OR: [
					{ insuranceExpiresAt: null },
					{ insuranceExpiresAt: { gte: coverFloor(startDate) } },
				],
				rentalContracts: {
					none: {
						status: {
							in: [...BOOKING_RENTAL_STATUSES],
						},
						startDate: { lt: endDate },
						endDate: { gt: startDate },
					},
				},
			},
			orderBy: [{ make: "asc" }, { model: "asc" }, { plateNumber: "asc" }],
			select: {
				id: true,
				make: true,
				model: true,
				fuelType: true,
				year: true,
				plateNumber: true,
				status: true,
				dailyRate: true,
				currency: true,
				category: {
					select: {
						dailyRate: true,
						currency: true,
						depositAmount: true,
						mileageIncludedPerDay: true,
					},
				},
			},
		});

		const availabilityRates = await fcfaRates(
			this.db,
			rows.flatMap((row) => [row.currency, row.category?.currency]),
		);

		return {
			startDate: startDate.toISOString(),
			endDate: endDate.toISOString(),
			rows: rows.map(({ category, dailyRate, ...vehicle }) => {
				const price = effectiveRate({ ...vehicle, dailyRate, category });
				const shown = toFcfa(
					{
						currency: price.currency,
						dailyRateCents: toCents(price.dailyRate),
					},
					"currency",
					["dailyRateCents"],
					fcfaFactor({ currency: price.currency }, availabilityRates),
				);

				return {
					...vehicle,
					currency: shown.currency,
					dailyRateCents: shown.dailyRateCents,
					depositAmountCents: centsInFcfa(
						toCents(category?.depositAmount ?? null),
						fcfaFactor({ currency: category?.currency }, availabilityRates),
					),
					mileageIncludedPerDay: category?.mileageIncludedPerDay ?? null,
				};
			}),
		};
	}

	async presence(): Promise<{
		counts: {
			total: number;
			onSite: number;
			rented: number;
			maintenance: number;
			outOfService: number;
			stolen: number;
		};
		byVehicle: Record<
			string,
			"ON_SITE" | "RENTED" | "MAINTENANCE" | "OUT_OF_SERVICE" | "STOLEN"
		>;
	}> {
		assertAllowed("vehicle.view");

		const vehicles = await this.db.vehicle.findMany({
			select: {
				id: true,
				status: true,
				rentalContracts: {
					where: { status: { in: ON_ROAD_STATUSES } },
					select: { id: true },
					take: 1,
				},
			},
		});

		const byVehicle = Object.fromEntries(
			vehicles.map((vehicle) => [
				vehicle.id,
				presenceOf(vehicle.status, vehicle.rentalContracts.length > 0),
			]),
		);

		return { counts: countPresence(Object.values(byVehicle)), byVehicle };
	}

	async expiring() {
		assertAllowed("vehicle.view");

		const limit = coverFloor(new Date());
		limit.setUTCDate(limit.getUTCDate() + EXPIRY_ALERT_DAYS);
		const due = { lte: limit };

		const vehicles = await this.db.vehicle.findMany({
			where: {
				status: { not: VehicleStatusEnum.STOLEN },
				OR: EXPIRY_FIELDS.map((field) => ({ [field]: due })),
			},
			select: {
				id: true,
				make: true,
				model: true,
				plateNumber: true,
				type: true,
				marketCategory: true,
				color: true,
				photoUrls: true,
				insuranceExpiresAt: true,
				technicalInspectionExpiresAt: true,
				roadTaxExpiresAt: true,
				registrationExpiresAt: true,
			},
		});

		return vehicles
			.flatMap((vehicle) =>
				EXPIRY_FIELDS.flatMap((field) => {
					const date = vehicle[field];
					if (!date || date > limit) return [];

					return [
						{
							vehicleId: vehicle.id,
							label: `${vehicle.make} ${vehicle.model} · ${vehicle.plateNumber}`,
							name: `${vehicle.make} ${vehicle.model}`,
							plateNumber: vehicle.plateNumber,
							visual: {
								type: vehicle.type,
								marketCategory: vehicle.marketCategory,
								color: vehicle.color,
								photoUrls: vehicle.photoUrls,
							},
							field,
							expiresAt: date.toISOString(),
							expired: date < coverFloor(new Date()),
						},
					];
				}),
			)
			.sort((a, b) => a.expiresAt.localeCompare(b.expiresAt));
	}

	async create(input: VehicleCreateInput) {
		assertAllowed("vehicle.write");

		const currency = normalizeCurrency(input.currency ?? BUSINESS_CURRENCY);
		assertWholeAmounts(currency, input.dailyRateCents);
		const fx = await this.conversion.convertFields(
			decimalFromCents(input.dailyRateCents),
			currency,
		);
		await requireOwned(this.db, { categoryId: input.categoryId });

		const catalog = await this.db.vehicleCatalog.findFirst({
			where: input.vehicleCatalogId
				? { id: input.vehicleCatalogId }
				: {
						make: { equals: input.make.trim(), mode: "insensitive" },
						model: { equals: input.model.trim(), mode: "insensitive" },
					},
			select: { photoUrls: true },
		});
		const photo = catalog
			? closestYearPhoto(catalog.photoUrls, input.year ?? null)
			: null;

		try {
			const vehicle = await this.db.vehicle.create({
				data: {
					type: input.type,
					fuelType: input.fuelType,
					seats: input.seats,
					marketCategory: input.marketCategory ?? null,
					photoUrls: photo ? [photo] : [],
					make: input.make.trim(),
					model: input.model.trim(),
					year: input.year ?? null,
					plateNumber: input.plateNumber.trim(),
					vin: input.vin ?? null,
					color: input.color ?? null,
					dailyRate: fromCents(input.dailyRateCents),
					currency,
					...fx,
					mileage: input.mileage ?? 0,
					insurancePolicyNumber: input.insurancePolicyNumber ?? null,
					insuranceExpiresAt: parseDate(input.insuranceExpiresAt),
					registrationExpiresAt: parseDate(input.registrationExpiresAt),
					technicalInspectionExpiresAt: parseDate(
						input.technicalInspectionExpiresAt,
					),
					roadTaxExpiresAt: parseDate(input.roadTaxExpiresAt),
					categoryId: input.categoryId ?? null,
					nextMaintenanceAtKm: input.nextMaintenanceAtKm ?? null,
					nextMaintenanceAtDate: parseDate(input.nextMaintenanceAtDate),
				},
				select: { id: true, plateNumber: true, make: true, model: true },
			});

			this.logger.log({
				message: "Vehicle created",
				vehicleId: vehicle.id,
				plateNumber: vehicle.plateNumber,
			});

			if (!catalog?.photoUrls.length)
				void this.importer.requestImages(
					vehicle.make,
					vehicle.model,
					input.year ?? null,
				);

			return vehicle;
		} catch (error) {
			throw this.translateRelations(error);
		}
	}

	async update(id: string, input: VehicleUpdateInput) {
		await this.assertMayUpdate(id, input);

		const data: Prisma.VehicleUpdateInput = {};
		let rateChange:
			| (NonNullable<ReturnType<typeof changedFields>> & { label?: string })
			| null = null;

		if (input.type !== undefined) data.type = input.type;
		if (input.fuelType !== undefined) data.fuelType = input.fuelType;
		if (input.seats !== undefined) data.seats = input.seats;
		if (input.make !== undefined) data.make = input.make.trim();
		if (input.model !== undefined) data.model = input.model.trim();
		if (input.year !== undefined) data.year = input.year;
		if (input.plateNumber !== undefined) {
			data.plateNumber = input.plateNumber.trim();
		}
		if (input.vin !== undefined) data.vin = input.vin;
		if (input.color !== undefined) data.color = input.color;
		if (input.status !== undefined) data.status = input.status;
		if (input.mileage !== undefined) data.mileage = input.mileage;
		if (input.insurancePolicyNumber !== undefined) {
			data.insurancePolicyNumber = input.insurancePolicyNumber;
		}
		if (input.insuranceExpiresAt !== undefined) {
			data.insuranceExpiresAt = parseDate(input.insuranceExpiresAt);
		}
		if (input.registrationExpiresAt !== undefined) {
			data.registrationExpiresAt = parseDate(input.registrationExpiresAt);
		}
		if (input.technicalInspectionExpiresAt !== undefined) {
			data.technicalInspectionExpiresAt = parseDate(
				input.technicalInspectionExpiresAt,
			);
		}
		if (input.roadTaxExpiresAt !== undefined) {
			data.roadTaxExpiresAt = parseDate(input.roadTaxExpiresAt);
		}
		if (input.marketCategory !== undefined) {
			data.marketCategory = input.marketCategory;
		}
		if (input.marketplacePublished !== undefined) {
			data.marketplacePublished = input.marketplacePublished;
		}
		if (input.categoryId !== undefined) {
			await requireOwned(this.db, { categoryId: input.categoryId });
			data.category = input.categoryId
				? { connect: { id: input.categoryId } }
				: { disconnect: true };
		}
		if (input.nextMaintenanceAtKm !== undefined) {
			data.nextMaintenanceAtKm = input.nextMaintenanceAtKm;
		}
		if (input.nextMaintenanceAtDate !== undefined) {
			data.nextMaintenanceAtDate = parseDate(input.nextMaintenanceAtDate);
		}
		if (input.dailyRateCents !== undefined) {
			data.dailyRate = fromCents(input.dailyRateCents);
		}
		if (input.currency !== undefined || input.dailyRateCents !== undefined) {
			data.currency = BUSINESS_CURRENCY;
		}

		if (input.dailyRateCents !== undefined || input.currency !== undefined) {
			const current = await this.db.vehicle.findUnique({
				where: { id },
				select: { dailyRate: true, currency: true, plateNumber: true },
			});

			if (!current) {
				throw new NotFoundException(`Aucun véhicule avec l’identifiant ${id}.`);
			}

			const dailyRate =
				input.dailyRateCents !== undefined
					? decimalFromCents(input.dailyRateCents)
					: current.dailyRate;
			const currency =
				input.currency !== undefined || input.dailyRateCents !== undefined
					? BUSINESS_CURRENCY
					: normalizeCurrency(current.currency);

			assertWholeAmounts(currency, input.dailyRateCents);

			Object.assign(
				data,
				await this.conversion.convertFields(dailyRate, currency),
			);

			rateChange = changedFields(current, { dailyRate, currency });
			if (rateChange) rateChange.label = current.plateNumber;
		}

		try {
			return await this.db.$transaction(async (tx) => {
				if (input.fields) {
					await this.fields.applyValues(tx, "VEHICLE", id, input.fields);
				}

				if (rateChange) {
					await recordAudit(tx, {
						action: AuditAction.RATE_CHANGED,
						entityType: "vehicle",
						entityId: id,
						entityLabel: rateChange.label,
						before: rateChange.before,
						after: rateChange.after,
					});
				}

				return await tx.vehicle.update({
					where: { id },
					data,
					select: { id: true, plateNumber: true },
				});
			});
		} catch (error) {
			throw this.translate(error, id);
		}
	}

	async delete(
		id: string,
	): Promise<{ id: string; plateNumber: string; archived: boolean }> {
		assertAllowed("vehicle.write");

		let deleted: {
			targets: StampTargets | null;
			plateNumber: string;
			archived: boolean;
		};

		try {
			deleted = await this.db.$transaction(async (tx) => {
				const vehicle = await tx.vehicle.findUnique({
					where: { id },
					select: {
						plateNumber: true,
						make: true,
						model: true,
						_count: {
							select: {
								rentalContracts: true,
								incidents: true,
								maintenanceRecords: true,
								charges: true,
							},
						},
					},
				});

				if (!vehicle) {
					throw new NotFoundException(
						`Aucun véhicule avec l’identifiant ${id}.`,
					);
				}

				await assertNoOpenRental(
					tx,
					{ vehicleId: id },
					"Ce véhicule a une location en cours ou à venir : annulez-la ou clôturez-la avant de le supprimer.",
				);

				const archived = hasHistory(vehicle._count);
				let targets: StampTargets | null = null;

				if (archived) {
					await tx.vehicle.update({
						where: { id },
						data: { deletedAt: new Date() },
					});
				} else {
					targets = await this.stamp.targetsOf({ vehicleId: id }, tx);
					await tx.vehicle.delete({ where: { id } });
				}

				await recordAudit(tx, {
					action: AuditAction.RECORD_DELETED,
					entityType: "vehicle",
					entityId: id,
					entityLabel: vehicle.plateNumber,
					before: {
						plateNumber: vehicle.plateNumber,
						make: vehicle.make,
						model: vehicle.model,
					},
					after: { archived },
				});

				return { targets, plateNumber: vehicle.plateNumber, archived };
			});
		} catch (error) {
			throw this.translate(error, id);
		}

		if (deleted.targets) {
			await this.stamp.recomputeAfterDelete(deleted.targets, {
				vehicleId: id,
			});
		}

		this.logger.log({
			message: "Vehicle deleted",
			vehicleId: id,
			archived: deleted.archived,
		});

		return { id, plateNumber: deleted.plateNumber, archived: deleted.archived };
	}

	async bulkSetStatus(input: VehicleBulkStatusInput): Promise<BulkResult> {
		assertAllowed(
			input.status === VehicleStatus.MAINTENANCE
				? "vehicle.maintenance"
				: "vehicle.write",
		);

		return runBulk(input.ids, (id) =>
			this.db.vehicle.update({ where: { id }, data: { status: input.status } }),
		);
	}

	async bulkDelete(ids: string[]): Promise<BulkResult> {
		assertAllowed("vehicle.write");

		return runBulk(ids, (id) => this.delete(id));
	}

	async setFinancing(input: VehicleSetFinancingInput) {
		assertAllowed("vehicle.write");

		const currency = normalizeCurrency(input.currency ?? BUSINESS_CURRENCY);
		assertWholeAmounts(
			currency,
			input.principalAmountCents,
			input.monthlyPaymentCents,
		);
		const principal = decimalFromCents(input.principalAmountCents);
		const monthlyPayment =
			input.type === "PURCHASE"
				? principal?.dividedBy(input.termMonths ?? 1)
				: decimalFromCents(input.monthlyPaymentCents);
		if (!monthlyPayment) {
			throw new BadRequestException(
				"Un financement doit avoir un montant valide.",
			);
		}
		const fx = await this.conversion.convertFields(monthlyPayment, currency);
		const fields = {
			type: input.type,
			principalAmount: principal,
			monthlyPayment,
			currency,
			...fx,
			interestRate: input.interestRate ?? null,
			fiscalDepreciationRate:
				input.type === "LEASING"
					? null
					: (input.fiscalDepreciationRate ?? null),
			termMonths: input.termMonths ?? null,
			startDate: parseDate(input.startDate) ?? new Date(),
		};

		await requireOwned(this.db, { vehicleId: input.vehicleId });

		try {
			await this.db.vehicleFinancing.upsert({
				where: { vehicleId: input.vehicleId },
				create: { vehicleId: input.vehicleId, ...fields },
				update: fields,
			});
		} catch (error) {
			throw this.translate(error, input.vehicleId);
		}

		this.logger.log({
			message: "Vehicle financing set",
			vehicleId: input.vehicleId,
			type: input.type,
		});

		return { vehicleId: input.vehicleId };
	}

	async clearFinancing(vehicleId: string): Promise<{ vehicleId: string }> {
		assertAllowed("vehicle.write");

		await this.db.vehicleFinancing.deleteMany({ where: { vehicleId } });
		return { vehicleId };
	}

	private searchFilter(q: string): Prisma.VehicleWhereInput {
		const term = q.trim();
		if (!term) return {};

		return {
			OR: [
				{ plateNumber: { contains: term, mode: "insensitive" } },
				{ make: { contains: term, mode: "insensitive" } },
				{ model: { contains: term, mode: "insensitive" } },
			],
		};
	}

	private buildWhere(input: VehicleListInput): Prisma.VehicleWhereInput {
		const where: Prisma.VehicleWhereInput = this.searchFilter(input.q);

		if (input.status !== FACET_ALL) {
			where.status = input.status as VehicleStatus;
		}

		if (input.type !== FACET_ALL) {
			where.type = input.type as Prisma.EnumVehicleTypeFilter["equals"];
		}

		return where;
	}

	private async assertMayUpdate(
		id: string,
		input: VehicleUpdateInput,
	): Promise<void> {
		if (allowed("vehicle.write")) return;

		const changed = Object.entries(input)
			.filter(([, value]) => value !== undefined)
			.map(([key]) => key);

		if (changed.length === 1 && changed[0] === "status") {
			if (input.status === VehicleStatus.MAINTENANCE) return;

			if (input.status === VehicleStatus.AVAILABLE) {
				const current = await this.db.vehicle.findUnique({
					where: { id },
					select: { status: true },
				});

				if (current?.status === VehicleStatus.MAINTENANCE) return;
			}
		}

		assertAllowed("vehicle.write");
	}

	private async facetCounts(input: VehicleListInput) {
		const where = this.searchFilter(input.q);

		const [statuses, types] = await Promise.all([
			this.db.vehicle.groupBy({
				by: ["status"],
				where,
				_count: { _all: true },
			}),
			this.db.vehicle.groupBy({ by: ["type"], where, _count: { _all: true } }),
		]);

		return {
			status: countsByKey(statuses, "status"),
			type: countsByKey(types, "type"),
		};
	}

	private translate(error: unknown, id: string): unknown {
		if (
			error instanceof PrismaNamespace.PrismaClientKnownRequestError &&
			error.code === "P2025"
		) {
			return new NotFoundException(`Aucun véhicule avec l’identifiant ${id}.`);
		}
		return this.translateRelations(error);
	}

	private translateRelations(error: unknown): unknown {
		if (
			error instanceof PrismaNamespace.PrismaClientKnownRequestError &&
			error.code === "P2002"
		) {
			return new BadRequestException(
				"Un véhicule avec cette immatriculation existe déjà. S’il a été supprimé, restaurez-le depuis Paramètres → Corbeille.",
			);
		}
		if (
			error instanceof PrismaNamespace.PrismaClientKnownRequestError &&
			(error.code === "P2003" || error.code === "P2025")
		) {
			return new BadRequestException(
				"Ce lien avec le véhicule n’est plus valide.",
			);
		}
		return error;
	}
}
