import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { db } from "@crm/db";
import { DEFAULT_REPORTING_CURRENCY } from "@crm/db/currency";
import { readReportingCurrency } from "@crm/db/settings";
import { runInTenant, runUnscoped } from "@crm/db/tenant";
import { ActivityStampService } from "../src/crm/activity-stamp.service";
import { ConversionService } from "../src/currency/conversion.service";
import type { FieldsService } from "../src/fields/fields.service";
import { PaymentsService } from "../src/payments/payments.service";
import { ProfitabilityService } from "../src/profitability/profitability.service";
import { RentalContractsService } from "../src/rental-contracts/rental-contracts.service";
import { rejectionOf } from "./rejection";

const suffix = process.env.TEST_RUN_ID ?? "xof-spec";
const agency = `${suffix}-agency`;
const userId = `${suffix}-user`;

const conversion = new ConversionService(db);
const contracts = new RentalContractsService(
	db,
	new ActivityStampService(db),
	conversion,
	{} as FieldsService,
);
const payments = new PaymentsService(db, conversion);
const profitability = new ProfitabilityService(db, conversion);

const inAgency = <T>(fn: () => Promise<T>) => runInTenant(agency, fn);

async function clean() {
	await runUnscoped(async () => {
		await db.payment.deleteMany({ where: { organizationId: agency } });
		await db.rentalContract.deleteMany({ where: { organizationId: agency } });
		await db.vehicle.deleteMany({ where: { organizationId: agency } });
		await db.contact.deleteMany({ where: { organizationId: agency } });
	});
	await db.appSetting.deleteMany({ where: { id: agency } });
	await db.exchangeRate.deleteMany({
		where: { baseCurrency: "XOF", provider: suffix },
	});
	await db.organization.deleteMany({ where: { id: agency } });
	await db.user.deleteMany({ where: { id: userId } });
}

let vehicleId = "";
let contactId = "";

beforeAll(async () => {
	await clean();

	await db.organization.create({
		data: { id: agency, name: agency, slug: agency, createdAt: new Date() },
	});
	await db.user.create({
		data: { id: userId, name: "Gérant", email: `${suffix}@example.test` },
	});
	await db.member.create({
		data: {
			id: `${userId}-member`,
			organizationId: agency,
			userId,
			role: "owner",
			createdAt: new Date(),
		},
	});
	await db.exchangeRate.upsert({
		where: {
			baseCurrency_quoteCurrency_source: {
				baseCurrency: "XOF",
				quoteCurrency: "EUR",
				source: "MANUAL",
			},
		},
		create: {
			baseCurrency: "XOF",
			quoteCurrency: "EUR",
			rate: 655.957,
			asOf: new Date(),
			source: "MANUAL",
			provider: suffix,
		},
		update: { rate: 655.957, provider: suffix },
	});

	await inAgency(async () => {
		const vehicle = await db.vehicle.create({
			data: {
				type: "CAR",
				make: "Toyota",
				model: "Yaris",
				plateNumber: `XOF-${suffix}`,
			},
		});
		const contact = await db.contact.create({ data: { firstName: "Awa" } });
		vehicleId = vehicle.id;
		contactId = contact.id;
	});
});

afterAll(clean);

const booking = (startDay: number, currency?: string) => ({
	vehicleId,
	contactId,
	ownerId: userId,
	startDate: `2027-03-${startDay}T08:00:00.000Z`,
	endDate: `2027-03-${startDay + 3}T08:00:00.000Z`,
	pricePerDayCents: currency === "EUR" ? 40_00 : 30_000_00,
	depositAmountCents: 0,
});

async function asLegacy(id: string, currency: string) {
	const row = await db.rentalContract.findUniqueOrThrow({
		where: { id },
		select: { totalAmount: true },
	});
	const fx = await conversion.convertFields(row.totalAmount, currency);
	await db.rentalContract.update({
		where: { id },
		data: { currency, depositCurrency: currency, ...fx },
	});
	return { id };
}

describe("an agency that works in CFA francs", () => {
	it("starts in XOF without anyone choosing it", async () => {
		expect(DEFAULT_REPORTING_CURRENCY).toBe("XOF");
		expect(await inAgency(() => readReportingCurrency(db))).toBe("XOF");

		const vehicle = await inAgency(() =>
			db.vehicle.findUniqueOrThrow({
				where: { id: vehicleId },
				select: { currency: true },
			}),
		);

		expect(vehicle.currency).toBe("XOF");
	});

	it("totals its contracts and converts a foreign one to whole francs", async () => {
		const local = await inAgency(() => contracts.create(booking(10)));
		const abroad = await inAgency(async () =>
			asLegacy((await contracts.create(booking(20, "EUR"))).id, "EUR"),
		);

		const rows = await inAgency(() =>
			db.rentalContract.findMany({
				where: { id: { in: [local.id, abroad.id] } },
				orderBy: { startDate: "asc" },
				select: {
					currency: true,
					totalAmount: true,
					baseAmount: true,
					baseCurrency: true,
				},
			}),
		);

		expect(
			rows.map((row) => [
				row.currency,
				row.totalAmount.toNumber(),
				row.baseAmount?.toNumber(),
				row.baseCurrency,
			]),
		).toEqual([
			["XOF", 90_000, 90_000, "XOF"],
			["EUR", 120, 78_715, "XOF"],
		]);

		const total = await inAgency(() =>
			db.rentalContract.aggregate({
				where: conversion.countedWhere("XOF"),
				_sum: { baseAmount: true },
			}),
		);

		expect(total._sum.baseAmount?.toNumber()).toBe(168_715);
		expect(
			(await inAgency(() => profitability.summary())).reportingCurrency,
		).toBe("XOF");
	});

	it("records a payment in francs", async () => {
		const contract = await inAgency(() =>
			db.rentalContract.findFirstOrThrow({ select: { id: true } }),
		);
		const payment = await inAgency(() =>
			payments.create(
				{
					rentalContractId: contract.id,
					type: "RENTAL_FEE",
					amountCents: 90_000_00,
					method: "WAVE",
					reference: "WV-1",
				},
				userId,
			),
		);
		const stored = await inAgency(() =>
			db.payment.findUniqueOrThrow({
				where: { id: payment.id },
				select: { currency: true, baseAmount: true },
			}),
		);

		expect(stored.currency).toBe("XOF");
		expect(stored.baseAmount?.toNumber()).toBe(90_000);
	});

	it("refuses decimals", async () => {
		const error = await rejectionOf(
			inAgency(() =>
				contracts.create({ ...booking(25), pricePerDayCents: 30_000_50 }),
			),
		);

		expect(error.message).toContain("décimales");
	});
});
