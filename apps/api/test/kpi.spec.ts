import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { db } from "@crm/db";
import { runInTenant, runUnscoped } from "@crm/db/tenant";
import { ForbiddenException } from "@nestjs/common";
import { ConversionService } from "../src/currency/conversion.service";
import { DashboardService } from "../src/dashboard/dashboard.service";
import { KpiService, occupiedDays } from "../src/dashboard/kpi.service";
import { resolvePeriod } from "../src/dashboard/period";
import { runAsRole } from "../src/permissions/actor";
import {
	proratedMonthly,
	VehicleResultsService,
} from "../src/profitability/vehicle-results.service";
import { rejectionOf } from "./rejection";

const suffix = process.env.TEST_RUN_ID ?? "kpi";
const orgA = `${suffix}-a`;
const orgB = `${suffix}-b`;
const managerA = `${suffix}-manager-a`;
const employeeA = `${suffix}-employee-a`;
const managerB = `${suffix}-manager-b`;
const users = [managerA, employeeA, managerB];

const conversion = new ConversionService(db);
const kpi = new KpiService(db, conversion);
const results = new VehicleResultsService(db, conversion);
const dashboard = new DashboardService(db, conversion);

const asManagerA = <T>(fn: () => Promise<T>) =>
	runInTenant(orgA, () => runAsRole("owner", fn));
const asEmployeeA = <T>(fn: () => Promise<T>) =>
	runInTenant(orgA, () => runAsRole("member", fn));
const asManagerB = <T>(fn: () => Promise<T>) =>
	runInTenant(orgB, () => runAsRole("owner", fn));

const march = {
	period: "custom",
	from: "2025-03-01",
	to: "2025-03-31",
} as const;
const at = (value: string) => new Date(`2025-${value}:00.000Z`);
const DAY = 24 * 60 * 60 * 1000;
const plate = (name: string) => `${suffix}-${name}`;

let currency = "XOF";
const vehicles: Record<string, string> = {};

const clear = async () => {
	const where = { organizationId: { in: [orgA, orgB] } };
	await runUnscoped(async () => {
		await db.invoice.deleteMany({ where });
		await db.rentalContract.deleteMany({ where });
		await db.vehicle.deleteMany({ where });
		await db.vehicleCategory.deleteMany({ where });
		await db.contact.deleteMany({ where });
	});
	await db.member.deleteMany({ where: { userId: { in: users } } });
	await db.organization.deleteMany({ where: { id: { in: [orgA, orgB] } } });
	await db.user.deleteMany({ where: { id: { in: users } } });
};

const addVehicle = async (
	name: string,
	categoryId: string | null,
	status: "AVAILABLE" | "OUT_OF_SERVICE" = "AVAILABLE",
) => {
	const { id } = await db.vehicle.create({
		data: {
			type: "CAR",
			make: name,
			model: "Kpi",
			plateNumber: plate(name),
			categoryId,
			status,
		},
		select: { id: true },
	});
	vehicles[name] = id;
};

const rent = async (options: {
	vehicle: string;
	contactId: string;
	status: "COMPLETED" | "LATE" | "RESERVED";
	start: Date;
	end: Date;
	pickup?: Date;
	returned?: Date;
	price: number;
	lateDays?: number;
	lateFee?: number;
}) => {
	const { id } = await db.rentalContract.create({
		data: {
			vehicleId: vehicles[options.vehicle] ?? "",
			contactId: options.contactId,
			ownerId: managerA,
			status: options.status,
			startDate: options.start,
			endDate: options.end,
			actualPickupAt: options.pickup,
			actualReturnAt: options.returned,
			pricePerDay: options.price,
			totalAmount: options.price,
			depositAmount: 0,
			currency,
			lateDays: options.lateDays ?? 0,
			lateFee: options.lateFee ?? 0,
		},
		select: { id: true },
	});

	return id;
};

const pay = (
	rentalContractId: string,
	type: "RENTAL_FEE" | "DEPOSIT",
	amount: number,
	paidAt: Date,
) =>
	db.payment.create({
		data: {
			rentalContractId,
			type,
			amount,
			currency,
			baseAmount: amount,
			baseCurrency: currency,
			method: "CASH",
			status: "COMPLETED",
			paidAt,
			recordedById: managerA,
		},
	});

const bill = (
	rentalContractId: string,
	status: "ISSUED" | "PAID",
	total: number,
	number: string,
) =>
	db.invoice.create({
		data: {
			rentalContractId,
			status,
			number,
			issuedAt: at("03-20T12:00"),
			currency,
			total,
		},
	});

beforeAll(async () => {
	await clear();

	for (const id of [orgA, orgB]) {
		await db.organization.create({
			data: { id, name: id, slug: id, createdAt: new Date() },
		});
	}

	for (const [userId, organizationId, role] of [
		[managerA, orgA, "owner"],
		[employeeA, orgA, "member"],
		[managerB, orgB, "owner"],
	] as const) {
		await db.user.create({
			data: { id: userId, name: userId, email: `${userId}@example.test` },
		});
		await db.member.create({
			data: {
				id: `${userId}-member`,
				organizationId,
				userId,
				role,
				createdAt: new Date(),
			},
		});
	}

	await asManagerA(async () => {
		currency = await conversion.reportingCurrency();
		const category = await db.vehicleCategory.create({
			data: { name: "Berline", dailyRate: 30000 },
			select: { id: true },
		});
		await addVehicle("V1", category.id);
		await addVehicle("V2", category.id);
		await addVehicle("V3", null);
		await addVehicle("V4", null, "OUT_OF_SERVICE");
		const contact = await db.contact.create({
			data: { firstName: "Indicateur" },
			select: { id: true },
		});
		const contactId = contact.id;

		const first = await rent({
			vehicle: "V1",
			contactId,
			status: "COMPLETED",
			start: at("03-02T00:00"),
			end: at("03-05T00:00"),
			pickup: at("03-02T10:00"),
			returned: at("03-05T10:00"),
			price: 30000,
		});
		await pay(first, "RENTAL_FEE", 90000, at("03-02T10:00"));
		await pay(first, "DEPOSIT", 100000, at("03-02T10:00"));
		await bill(first, "PAID", 90000, plate("FA-1"));

		const second = await rent({
			vehicle: "V2",
			contactId,
			status: "COMPLETED",
			start: at("03-10T00:00"),
			end: at("03-16T00:00"),
			pickup: at("03-10T09:00"),
			returned: at("03-16T09:00"),
			price: 30000,
			lateDays: 1,
			lateFee: 30000,
		});
		await pay(second, "RENTAL_FEE", 50000, at("03-16T10:00"));
		await bill(second, "ISSUED", 210000, plate("FA-2"));

		await rent({
			vehicle: "V3",
			contactId,
			status: "COMPLETED",
			start: at("02-27T00:00"),
			end: at("03-03T00:00"),
			pickup: at("02-27T10:00"),
			returned: at("03-03T10:00"),
			price: 20000,
		});

		const now = new Date();
		const late = await rent({
			vehicle: "V1",
			contactId,
			status: "LATE",
			start: new Date(now.getTime() - 3 * DAY),
			end: new Date(now.getTime() - DAY),
			pickup: new Date(now.getTime() - 3 * DAY),
			price: 30000,
		});
		await pay(late, "DEPOSIT", 75000, now);
		await rent({
			vehicle: "V2",
			contactId,
			status: "RESERVED",
			start: now,
			end: new Date(now.getTime() + 2 * DAY),
			price: 30000,
		});

		for (const charge of [
			["Assurance", "INSURANCE", "MONTHLY", 31000, "01-01T00:00"],
			["Vignette", "TAX", "ONE_TIME", 5000, "03-15T00:00"],
			["Lavage", "OTHER", "ONE_TIME", 2000, "03-15T00:00"],
		] as const) {
			await db.vehicleCharge.create({
				data: {
					vehicleId: vehicles.V1 ?? "",
					label: charge[0],
					category: charge[1],
					frequency: charge[2],
					amount: charge[3],
					currency,
					baseAmount: charge[3],
					baseCurrency: currency,
					startDate: at(charge[4]),
				},
			});
		}
		await db.maintenanceRecord.create({
			data: {
				vehicleId: vehicles.V1 ?? "",
				type: "REPAIR",
				description: "Freins",
				completedAt: at("03-20T00:00"),
				cost: 10000,
				currency,
			},
		});
	});
});

afterAll(clear);

describe("periods", () => {
	it("resolves the presets to whole days", () => {
		const now = new Date("2025-03-19T15:00:00.000Z");

		expect(resolvePeriod({ period: "today" }, now).days).toBe(1);
		expect(resolvePeriod({ period: "week" }, now).from).toBe("2025-03-13");
		expect(resolvePeriod({ period: "month" }, now).days).toBe(19);
		expect(resolvePeriod(march, now).days).toBe(31);
		expect(() =>
			resolvePeriod({ period: "custom", from: "2025-03-02", to: "2025-03-01" }),
		).toThrow();
	});

	it("counts a rented day in the period where it starts", () => {
		const period = resolvePeriod(march);

		expect(occupiedDays(at("02-27T10:00"), at("03-03T10:00"), period)).toBe(2);
		expect(occupiedDays(at("03-02T10:00"), at("03-02T12:00"), period)).toBe(1);
	});

	it("spreads a monthly charge over the days of the period", () => {
		const period = resolvePeriod({
			period: "custom",
			from: "2025-03-01",
			to: "2025-03-10",
		});

		expect(proratedMonthly(3100, at("01-01T00:00"), null, period)).toBe(1000);
	});
});

describe("indicators, checked by hand on three contracts", () => {
	it("adds up revenue without deposits, billing and unpaid balances", async () => {
		const data = await asManagerA(() => kpi.kpis(march));

		expect(data.collectedCents).toBe(14_000_000);
		expect(data.billedCents).toBe(30_000_000);
		expect(data.unpaid.count).toBe(2);
		expect(data.unpaid.cents).toBe(24_000_000);
		expect(data.unpaid.contracts).toHaveLength(2);
		expect(
			data.unpaid.contracts.reduce((sum, row) => sum + row.balanceCents, 0),
		).toBe(24_000_000);
		expect(data.topVehicles.map((row) => row.billedCents)).toEqual([
			21_000_000, 9_000_000,
		]);
	});

	it("measures occupancy per vehicle and per category", async () => {
		const { occupancy } = await asManagerA(() => kpi.kpis(march));

		expect(occupancy.vehiclesInService).toBe(3);
		expect(occupancy.rentedDays).toBe(11);
		expect(occupancy.rate).toBeCloseTo(11 / 93, 6);
		expect(
			occupancy.byVehicle.map((row) => [row.vehicleId, row.rentedDays]),
		).toEqual([
			[vehicles.V2 ?? "", 6],
			[vehicles.V1 ?? "", 3],
			[vehicles.V3 ?? "", 2],
		]);
		expect(
			occupancy.byCategory.map((row) => [row.category, row.rentedDays]),
		).toEqual([
			["Berline", 9],
			[null, 2],
		]);
	});

	it("counts rentals, their duration and how many came back late", async () => {
		const data = await asManagerA(() => kpi.kpis(march));

		expect(data.rentalsStarted).toBe(2);
		expect(data.averageDurationDays).toBeCloseTo(13 / 3, 6);
		expect(data.lateRate).toBeCloseTo(1 / 3, 6);
	});

	it("lists what leaves today and what is late", async () => {
		const data = await asManagerA(() => kpi.kpis(march));

		expect(data.departures).toHaveLength(1);
		expect(data.late).toHaveLength(1);
		expect(data.late[0]?.vehicle).toContain(plate("V1"));
	});

	it("keeps deposits out of the money received today", async () => {
		const summary = await asManagerA(() =>
			dashboard.summary(managerA, { scope: "everyone" }),
		);

		expect(summary.today.paymentsCents).toBe(0);
	});
});

describe("results per vehicle", () => {
	it("subtracts maintenance, insurance and taxes from revenue", async () => {
		const { rows } = await asManagerA(() => results.byPeriod(march));
		const row = rows.find((entry) => entry.vehicleId === vehicles.V1);

		expect(row).toMatchObject({
			revenueCents: 9_000_000,
			maintenanceCents: 1_000_000,
			insuranceCents: 3_100_000,
			taxCents: 500_000,
			otherChargesCents: 200_000,
			resultCents: 4_400_000,
			netCents: 4_200_000,
		});
	});

	it("exports the same figures as CSV", async () => {
		const file = await asManagerA(() => results.exportCsv(march));

		expect(file.fileName).toBe("rentabilite-2025-03-01-2025-03-31.csv");
		expect(file.content.charCodeAt(0)).toBe(0xfeff);
		expect(file.content).toContain(`"${plate("V1")}"`);
		expect(file.content).toContain('"90000";"10000";"31000";"5000"');
	});
});

describe("access", () => {
	it("refuses the employee the indicators and the results", async () => {
		const calls: (() => Promise<unknown>)[] = [
			() => kpi.kpis(march),
			() => results.byPeriod(march),
			() => results.exportCsv(march),
		];

		for (const call of calls) {
			expect(await rejectionOf(asEmployeeA(call))).toBeInstanceOf(
				ForbiddenException,
			);
		}
	});

	it("shows another agency none of it", async () => {
		const data = await asManagerB(() => kpi.kpis(march));
		const report = await asManagerB(() => results.byPeriod(march));

		expect(data.collectedCents).toBe(0);
		expect(data.billedCents).toBe(0);
		expect(data.unpaid.count).toBe(0);
		expect(data.occupancy.vehiclesInService).toBe(0);
		expect(data.late).toEqual([]);
		expect(report.rows).toEqual([]);
	});
});
