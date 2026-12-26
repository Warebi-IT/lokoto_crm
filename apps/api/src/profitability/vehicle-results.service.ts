import {
	ChargeCategory,
	ChargeFrequency,
	type Db,
	PaymentStatus,
	PaymentType,
} from "@crm/db";
import { Injectable } from "@nestjs/common";
import { limitHeavyWork } from "../crm/rate-limit";
import { toCents } from "../crm/values";
import { ConversionService } from "../currency/conversion.service";
import {
	type Period,
	type PeriodInput,
	resolvePeriod,
} from "../dashboard/period";
import { InjectDatabase } from "../database/database.constants";
import { assertAllowed } from "../permissions/actor";

const NON_REVENUE_TYPES = [PaymentType.DEPOSIT, PaymentType.DEPOSIT_REFUND];

const HEADERS = [
	"Immatriculation",
	"Véhicule",
	"Catégorie",
	"Revenus",
	"Maintenance",
	"Assurance",
	"Taxes",
	"Autres charges",
	"Incidents",
	"Financement",
	"Résultat (revenus - maintenance - assurance - taxes)",
	"Résultat net",
];

function csvCell(value: string): string {
	const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;

	return `"${safe.replaceAll('"', '""')}"`;
}

const amountCell = (cents: number) => `"${cents / 100}"`;

const startOfDay = (date: Date) =>
	Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());

export function proratedMonthly(
	monthly: number,
	startsAt: Date,
	endsBefore: number | null,
	period: Pick<Period, "start" | "end">,
): number {
	const from = Math.max(period.start.getTime(), startOfDay(startsAt));
	const to = Math.min(period.end.getTime(), endsBefore ?? period.end.getTime());
	let total = 0;
	let cursor = from;

	while (cursor < to) {
		const date = new Date(cursor);
		const year = date.getUTCFullYear();
		const month = date.getUTCMonth();
		const nextMonth = Date.UTC(year, month + 1, 1);
		const inMonth = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
		const covered = (Math.min(to, nextMonth) - cursor) / 86_400_000;
		total += (monthly * covered) / inMonth;
		cursor = nextMonth;
	}

	return total;
}

@Injectable()
export class VehicleResultsService {
	constructor(
		@InjectDatabase() private readonly db: Db,
		private readonly conversion: ConversionService,
	) {}

	async byPeriod(input: PeriodInput) {
		assertAllowed("revenue.view");

		const period = resolvePeriod(input);
		const within = { gte: period.start, lt: period.end };
		const currency = await this.conversion.reportingCurrency();

		const [vehicles, payments, maintenance, incidents, charges, financing] =
			await Promise.all([
				this.db.vehicle.findMany({
					orderBy: [{ make: "asc" }, { model: "asc" }, { plateNumber: "asc" }],
					select: {
						id: true,
						make: true,
						model: true,
						plateNumber: true,
						type: true,
						marketCategory: true,
						color: true,
						photoUrls: true,
						category: { select: { name: true } },
					},
				}),
				this.db.payment.findMany({
					where: {
						AND: [
							{
								status: PaymentStatus.COMPLETED,
								type: { notIn: NON_REVENUE_TYPES },
								paidAt: within,
							},
							this.conversion.countedWhere(currency),
						],
					},
					select: {
						baseAmount: true,
						rentalContract: { select: { vehicleId: true } },
					},
				}),
				this.db.maintenanceRecord.findMany({
					where: { completedAt: within, cost: { not: null } },
					select: { vehicleId: true, cost: true, currency: true },
				}),
				this.db.incident.findMany({
					where: {
						actualCost: { not: null },
						OR: [
							{ resolvedAt: within },
							{ resolvedAt: null, reportedAt: within },
						],
					},
					select: { vehicleId: true, actualCost: true, currency: true },
				}),
				this.db.vehicleCharge.findMany({
					where: { startDate: { lt: period.end }, baseCurrency: currency },
					select: {
						vehicleId: true,
						category: true,
						frequency: true,
						baseAmount: true,
						startDate: true,
						endDate: true,
					},
				}),
				this.db.vehicleFinancing.findMany({
					where: { startDate: { lt: period.end }, baseCurrency: currency },
					select: {
						vehicleId: true,
						baseAmount: true,
						startDate: true,
						termMonths: true,
					},
				}),
			]);

		const empty = () => ({
			revenue: 0,
			maintenance: 0,
			insurance: 0,
			tax: 0,
			otherCharges: 0,
			incidents: 0,
			financing: 0,
		});
		const totals = new Map<string, ReturnType<typeof empty>>();
		const of = (vehicleId: string) => {
			const entry = totals.get(vehicleId) ?? empty();
			totals.set(vehicleId, entry);
			return entry;
		};

		for (const payment of payments) {
			of(payment.rentalContract.vehicleId).revenue +=
				toCents(payment.baseAmount) ?? 0;
		}

		for (const record of maintenance) {
			if (!record.currency) continue;
			const converted = await this.conversion.convert(
				record.cost,
				record.currency,
			);
			of(record.vehicleId).maintenance +=
				toCents(converted?.baseAmount ?? null) ?? 0;
		}

		for (const incident of incidents) {
			if (!incident.currency) continue;
			const converted = await this.conversion.convert(
				incident.actualCost,
				incident.currency,
			);
			of(incident.vehicleId).incidents +=
				toCents(converted?.baseAmount ?? null) ?? 0;
		}

		for (const charge of charges) {
			const cents = toCents(charge.baseAmount) ?? 0;
			const amount =
				charge.frequency === ChargeFrequency.ONE_TIME
					? charge.startDate >= period.start
						? cents
						: 0
					: proratedMonthly(
							cents,
							charge.startDate,
							charge.endDate ? startOfDay(charge.endDate) + 86_400_000 : null,
							period,
						);
			const key =
				charge.category === ChargeCategory.INSURANCE
					? "insurance"
					: charge.category === ChargeCategory.TAX
						? "tax"
						: "otherCharges";
			of(charge.vehicleId)[key] += amount;
		}

		for (const plan of financing) {
			const start = plan.startDate;
			const endsBefore = plan.termMonths
				? Date.UTC(
						start.getUTCFullYear(),
						start.getUTCMonth() + plan.termMonths,
						start.getUTCDate(),
					)
				: null;
			of(plan.vehicleId).financing += proratedMonthly(
				toCents(plan.baseAmount) ?? 0,
				start,
				endsBefore,
				period,
			);
		}

		const whole = (cents: number) => Math.round(cents / 100) * 100;

		const rows = vehicles
			.map((vehicle) => {
				const raw = totals.get(vehicle.id) ?? empty();
				const values = {
					revenueCents: whole(raw.revenue),
					maintenanceCents: whole(raw.maintenance),
					insuranceCents: whole(raw.insurance),
					taxCents: whole(raw.tax),
					otherChargesCents: whole(raw.otherCharges),
					incidentsCents: whole(raw.incidents),
					financingCents: whole(raw.financing),
				};
				const resultCents =
					values.revenueCents -
					values.maintenanceCents -
					values.insuranceCents -
					values.taxCents;

				return {
					vehicleId: vehicle.id,
					plateNumber: vehicle.plateNumber,
					name: `${vehicle.make} ${vehicle.model}`,
					category: vehicle.category?.name ?? null,
					visual: {
						type: vehicle.type,
						marketCategory: vehicle.marketCategory,
						color: vehicle.color,
						photoUrls: vehicle.photoUrls,
					},
					...values,
					resultCents,
					netCents:
						resultCents -
						values.otherChargesCents -
						values.incidentsCents -
						values.financingCents,
				};
			})
			.sort((a, b) => b.resultCents - a.resultCents);

		return {
			period: { from: period.from, to: period.to, days: period.days },
			currency,
			rows,
		};
	}

	async exportCsv(input: PeriodInput) {
		await limitHeavyWork(this.db);
		const report = await this.byPeriod(input);
		const lines = report.rows.map((row) =>
			[
				csvCell(row.plateNumber),
				csvCell(row.name),
				csvCell(row.category ?? ""),
				amountCell(row.revenueCents),
				amountCell(row.maintenanceCents),
				amountCell(row.insuranceCents),
				amountCell(row.taxCents),
				amountCell(row.otherChargesCents),
				amountCell(row.incidentsCents),
				amountCell(row.financingCents),
				amountCell(row.resultCents),
				amountCell(row.netCents),
			].join(";"),
		);

		return {
			fileName: `rentabilite-${report.period.from}-${report.period.to}.csv`,
			content: `\uFEFF${[HEADERS.map(csvCell).join(";"), ...lines].join("\r\n")}\r\n`,
		};
	}
}
