import {
	type Db,
	InvoiceKind,
	InvoiceStatus,
	PaymentStatus,
	PaymentType,
	RentalContractStatus,
	VehicleStatus,
} from "@crm/db";
import { Injectable } from "@nestjs/common";
import { toCents } from "../crm/values";
import { ConversionService } from "../currency/conversion.service";
import { InjectDatabase } from "../database/database.constants";
import {
	CHARGE_SELECT,
	contractLines,
	ISSUED_STATUSES,
	linesTotal,
	paidAmount,
} from "../invoices/ledger";
import { assertAllowed } from "../permissions/actor";
import { DAY_MS, type Period, type PeriodInput, resolvePeriod } from "./period";

const TOP_VEHICLES = 5;

const NON_REVENUE_TYPES = [PaymentType.DEPOSIT, PaymentType.DEPOSIT_REFUND];

const OUT_OF_FLEET = [VehicleStatus.OUT_OF_SERVICE, VehicleStatus.STOLEN];

const OCCUPYING_STATUSES = [
	RentalContractStatus.ACTIVE,
	RentalContractStatus.LATE,
	RentalContractStatus.RETURN_CHECK,
	RentalContractStatus.DISPUTE,
	RentalContractStatus.COMPLETED,
];

const DEPARTURE_STATUSES = [
	RentalContractStatus.RESERVED,
	...OCCUPYING_STATUSES,
];

const MOVEMENT_SELECT = {
	id: true,
	status: true,
	startDate: true,
	endDate: true,
	vehicle: { select: { make: true, model: true, plateNumber: true } },
	contact: { select: { firstName: true, lastName: true } },
} as const;

type MovementRow = {
	id: string;
	status: RentalContractStatus;
	startDate: Date;
	endDate: Date;
	vehicle: { make: string; model: string; plateNumber: string };
	contact: { firstName: string; lastName: string | null };
};

const movement = (row: MovementRow) => ({
	id: row.id,
	status: row.status,
	startDate: row.startDate.toISOString(),
	endDate: row.endDate.toISOString(),
	vehicle: `${row.vehicle.make} ${row.vehicle.model} · ${row.vehicle.plateNumber}`,
	customer: `${row.contact.firstName} ${row.contact.lastName ?? ""}`.trim(),
});

const ratio = (numerator: number, denominator: number) =>
	denominator === 0 ? null : numerator / denominator;

export function occupiedDays(
	from: Date,
	to: Date,
	period: Pick<Period, "start" | "end">,
): number {
	const length = Math.max(
		1,
		Math.ceil((to.getTime() - from.getTime()) / DAY_MS),
	);
	let count = 0;

	for (let index = 0; index < length; index++) {
		const begins = from.getTime() + index * DAY_MS;
		if (begins >= period.start.getTime() && begins < period.end.getTime()) {
			count += 1;
		}
	}

	return count;
}

const UNPAID_LIST_LIMIT = 20;

@Injectable()
export class KpiService {
	constructor(
		@InjectDatabase() private readonly db: Db,
		private readonly conversion: ConversionService,
	) {}

	async kpis(input: PeriodInput) {
		assertAllowed("revenue.view");

		const now = new Date();
		const period = resolvePeriod(input, now);
		const within = { gte: period.start, lt: period.end };
		const today = resolvePeriod({ period: "today" }, now);
		const todayRange = { gte: today.start, lt: today.end };
		const currency = await this.conversion.reportingCurrency();

		const [
			collected,
			billed,
			billedByContract,
			started,
			completed,
			occupancy,
			unpaid,
			departures,
			returns,
			late,
		] = await Promise.all([
			this.db.payment.aggregate({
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
				_sum: { baseAmount: true },
			}),
			this.db.invoice.aggregate({
				where: {
					kind: InvoiceKind.INVOICE,
					status: { in: ISSUED_STATUSES },
					issuedAt: within,
					currency,
				},
				_sum: { total: true },
			}),
			this.db.invoice.findMany({
				where: {
					kind: InvoiceKind.INVOICE,
					status: { in: ISSUED_STATUSES },
					issuedAt: within,
					currency,
				},
				select: {
					total: true,
					rentalContract: { select: { vehicleId: true } },
				},
			}),
			this.db.rentalContract.count({
				where: {
					status: { in: OCCUPYING_STATUSES },
					actualPickupAt: within,
				},
			}),
			this.db.rentalContract.findMany({
				where: {
					status: RentalContractStatus.COMPLETED,
					actualReturnAt: within,
				},
				select: {
					startDate: true,
					actualPickupAt: true,
					actualReturnAt: true,
					lateDays: true,
				},
			}),
			this.occupancy(period, now),
			this.unpaid(currency),
			this.db.rentalContract.findMany({
				where: {
					status: { in: DEPARTURE_STATUSES },
					startDate: todayRange,
				},
				orderBy: { startDate: "asc" },
				select: MOVEMENT_SELECT,
			}),
			this.db.rentalContract.findMany({
				where: {
					status: { in: DEPARTURE_STATUSES },
					endDate: todayRange,
				},
				orderBy: { endDate: "asc" },
				select: MOVEMENT_SELECT,
			}),
			this.db.rentalContract.findMany({
				where: { status: RentalContractStatus.LATE },
				orderBy: { endDate: "asc" },
				select: MOVEMENT_SELECT,
			}),
		]);

		const durations = completed.flatMap((contract) =>
			contract.actualReturnAt
				? [
						Math.max(
							1,
							Math.ceil(
								(contract.actualReturnAt.getTime() -
									(contract.actualPickupAt ?? contract.startDate).getTime()) /
									DAY_MS,
							),
						),
					]
				: [],
		);

		return {
			period: { from: period.from, to: period.to, days: period.days },
			currency,
			collectedCents: toCents(collected._sum.baseAmount) ?? 0,
			billedCents: toCents(billed._sum.total) ?? 0,
			rentalsStarted: started,
			averageDurationDays: ratio(
				durations.reduce((total, days) => total + days, 0),
				durations.length,
			),
			lateRate: ratio(
				completed.filter((contract) => contract.lateDays > 0).length,
				completed.length,
			),
			completedCount: completed.length,
			occupancy,
			topVehicles: await this.topVehicles(billedByContract),
			unpaid,
			departures: departures.map(movement),
			returns: returns.map(movement),
			late: late.map(movement),
		};
	}

	private async occupancy(period: Period, now: Date) {
		const [vehicles, contracts] = await Promise.all([
			this.db.vehicle.findMany({
				where: { status: { notIn: OUT_OF_FLEET } },
				orderBy: [{ make: "asc" }, { model: "asc" }, { plateNumber: "asc" }],
				select: {
					id: true,
					make: true,
					model: true,
					plateNumber: true,
					category: { select: { name: true } },
				},
			}),
			this.db.rentalContract.findMany({
				where: {
					status: { in: OCCUPYING_STATUSES },
					AND: [
						{
							OR: [
								{ actualPickupAt: { lt: period.end } },
								{ actualPickupAt: null, startDate: { lt: period.end } },
							],
						},
						{
							OR: [
								{ actualReturnAt: null },
								{ actualReturnAt: { gt: period.start } },
							],
						},
					],
				},
				select: {
					vehicleId: true,
					status: true,
					startDate: true,
					endDate: true,
					actualPickupAt: true,
					actualReturnAt: true,
				},
			}),
		]);

		const days = new Map<string, number>();
		for (const contract of contracts) {
			const from = contract.actualPickupAt ?? contract.startDate;
			const to =
				contract.actualReturnAt ??
				(contract.status === RentalContractStatus.COMPLETED
					? contract.endDate
					: now);
			if (from > now) continue;
			days.set(
				contract.vehicleId,
				(days.get(contract.vehicleId) ?? 0) + occupiedDays(from, to, period),
			);
		}

		const rows = vehicles.map((vehicle) => {
			const rented = Math.min(days.get(vehicle.id) ?? 0, period.days);
			return {
				vehicleId: vehicle.id,
				label: `${vehicle.make} ${vehicle.model} · ${vehicle.plateNumber}`,
				category: vehicle.category?.name ?? null,
				rentedDays: rented,
				rate: rented / period.days,
			};
		});

		const categories = new Map<
			string | null,
			{ rentedDays: number; vehicles: number }
		>();
		for (const row of rows) {
			const entry = categories.get(row.category) ?? {
				rentedDays: 0,
				vehicles: 0,
			};
			entry.rentedDays += row.rentedDays;
			entry.vehicles += 1;
			categories.set(row.category, entry);
		}

		const rentedDays = rows.reduce((total, row) => total + row.rentedDays, 0);

		return {
			rentedDays,
			vehiclesInService: rows.length,
			rate: ratio(rentedDays, rows.length * period.days),
			byVehicle: rows.sort((a, b) => b.rate - a.rate),
			byCategory: [...categories.entries()]
				.map(([category, entry]) => ({
					category,
					...entry,
					rate: entry.rentedDays / (entry.vehicles * period.days),
				}))
				.sort((a, b) => b.rate - a.rate),
		};
	}

	private async topVehicles(
		invoices: {
			total: { toNumber(): number };
			rentalContract: { vehicleId: string };
		}[],
	) {
		const billed = new Map<string, number>();
		for (const invoice of invoices) {
			const vehicleId = invoice.rentalContract.vehicleId;
			billed.set(
				vehicleId,
				(billed.get(vehicleId) ?? 0) +
					Math.round(invoice.total.toNumber() * 100),
			);
		}

		const top = [...billed.entries()]
			.sort((a, b) => b[1] - a[1])
			.slice(0, TOP_VEHICLES);
		const vehicles = await this.db.vehicle.findMany({
			where: { id: { in: top.map(([id]) => id) } },
			select: { id: true, make: true, model: true, plateNumber: true },
		});

		return top.flatMap(([id, billedCents]) => {
			const vehicle = vehicles.find((row) => row.id === id);
			return vehicle
				? [
						{
							vehicleId: id,
							label: `${vehicle.make} ${vehicle.model} · ${vehicle.plateNumber}`,
							billedCents,
						},
					]
				: [];
		});
	}

	private async unpaid(currency: string) {
		const contracts = await this.db.rentalContract.findMany({
			where: {
				status: RentalContractStatus.COMPLETED,
				currency,
				invoices: {
					none: { kind: InvoiceKind.INVOICE, status: InvoiceStatus.PAID },
				},
			},
			orderBy: { endDate: "asc" },
			select: {
				...CHARGE_SELECT,
				id: true,
				endDate: true,
				contact: { select: { firstName: true, lastName: true } },
				invoices: {
					where: {
						kind: InvoiceKind.INVOICE,
						status: InvoiceStatus.ISSUED,
					},
					select: { total: true },
				},
			},
		});

		let count = 0;
		let cents = 0;
		const items: {
			id: string;
			name: string;
			endDate: string;
			balanceCents: number;
		}[] = [];
		for (const contract of contracts) {
			const due =
				contract.invoices[0]?.total ?? linesTotal(contractLines(contract));
			const balance = toCents(due.minus(paidAmount(contract))) ?? 0;
			if (balance <= 0) continue;
			count += 1;
			cents += balance;
			if (items.length < UNPAID_LIST_LIMIT) {
				items.push({
					id: contract.id,
					name: [contract.contact.firstName, contract.contact.lastName]
						.filter(Boolean)
						.join(" "),
					endDate: contract.endDate.toISOString(),
					balanceCents: balance,
				});
			}
		}

		return { count, cents, contracts: items };
	}
}
