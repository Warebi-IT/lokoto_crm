import { AuditAction, type Db, Prisma } from "@crm/db";
import { normalizeCurrency } from "@crm/db/currency";
import {
	BadRequestException,
	Injectable,
	Logger,
	NotFoundException,
} from "@nestjs/common";
import { changedFields, recordAudit } from "../audit/audit-log";
import { assertWholeAmounts, fromCents, toCents } from "../crm/values";
import { ConversionService } from "../currency/conversion.service";
import { InjectDatabase } from "../database/database.constants";
import { assertAllowed } from "../permissions/actor";
import type {
	VehicleCategoryCreateInput,
	VehicleCategoryUpdateInput,
} from "./vehicle-categories.contracts";

const SELECT = {
	id: true,
	name: true,
	description: true,
	dailyRate: true,
	depositAmount: true,
	driverDailySupplement: true,
	mileageIncludedPerDay: true,
	currency: true,
	_count: { select: { vehicles: true } },
} satisfies Prisma.VehicleCategorySelect;

@Injectable()
export class VehicleCategoriesService {
	private readonly logger = new Logger(VehicleCategoriesService.name);

	constructor(
		@InjectDatabase() private readonly db: Db,
		private readonly conversion: ConversionService,
	) {}

	async list() {
		assertAllowed("vehicle.view");

		const rows = await this.db.vehicleCategory.findMany({
			orderBy: { name: "asc" },
			select: SELECT,
		});

		return rows.map(
			({
				dailyRate,
				depositAmount,
				driverDailySupplement,
				_count,
				...category
			}) => ({
				...category,
				dailyRateCents: toCents(dailyRate) ?? 0,
				depositAmountCents: toCents(depositAmount) ?? 0,
				driverDailySupplementCents: toCents(driverDailySupplement) ?? 0,
				vehicleCount: _count.vehicles,
			}),
		);
	}

	async create(input: VehicleCategoryCreateInput) {
		assertAllowed("tariff.write");

		const currency = normalizeCurrency(
			await this.conversion.reportingCurrency(),
		);
		assertWholeAmounts(
			currency,
			input.dailyRateCents,
			input.depositAmountCents,
			input.driverDailySupplementCents,
		);

		try {
			const category = await this.db.vehicleCategory.create({
				data: {
					name: input.name,
					description: input.description || null,
					dailyRate: fromCents(input.dailyRateCents) ?? 0,
					depositAmount: fromCents(input.depositAmountCents) ?? 0,
					driverDailySupplement:
						fromCents(input.driverDailySupplementCents) ?? 0,
					mileageIncludedPerDay: input.mileageIncludedPerDay ?? null,
					currency,
				},
				select: { id: true, name: true },
			});

			this.logger.log({
				message: "Vehicle category created",
				categoryId: category.id,
			});

			return category;
		} catch (error) {
			throw this.translate(error);
		}
	}

	async update(id: string, input: VehicleCategoryUpdateInput) {
		assertAllowed("tariff.write");

		const current = await this.db.vehicleCategory.findUnique({
			where: { id },
			select: {
				currency: true,
				name: true,
				dailyRate: true,
				depositAmount: true,
				driverDailySupplement: true,
			},
		});

		if (!current) throw this.missing(id);

		assertWholeAmounts(
			current.currency,
			input.dailyRateCents,
			input.depositAmountCents,
			input.driverDailySupplementCents,
		);

		const rates = {
			dailyRate: fromCents(input.dailyRateCents) ?? undefined,
			depositAmount: fromCents(input.depositAmountCents) ?? undefined,
			driverDailySupplement:
				fromCents(input.driverDailySupplementCents) ?? undefined,
		};
		const change = changedFields(current, rates);

		try {
			return await this.db.$transaction(async (tx) => {
				if (change) {
					await recordAudit(tx, {
						action: AuditAction.RATE_CHANGED,
						entityType: "category",
						entityId: id,
						entityLabel: current.name,
						before: { ...change.before, currency: current.currency },
						after: { ...change.after, currency: current.currency },
					});
				}

				return await tx.vehicleCategory.update({
					where: { id },
					data: {
						name: input.name,
						description:
							input.description === undefined
								? undefined
								: input.description || null,
						dailyRate: fromCents(input.dailyRateCents) ?? undefined,
						depositAmount: fromCents(input.depositAmountCents) ?? undefined,
						driverDailySupplement:
							fromCents(input.driverDailySupplementCents) ?? undefined,
						mileageIncludedPerDay: input.mileageIncludedPerDay,
					},
					select: { id: true, name: true },
				});
			});
		} catch (error) {
			throw this.translate(error);
		}
	}

	private missing(id: string): NotFoundException {
		return new NotFoundException(`Aucune catégorie avec l’identifiant ${id}.`);
	}

	private translate(error: unknown): unknown {
		if (
			error instanceof Prisma.PrismaClientKnownRequestError &&
			error.code === "P2002"
		) {
			return new BadRequestException("Une catégorie porte déjà ce nom.");
		}
		return error;
	}
}
