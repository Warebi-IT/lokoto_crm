import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { db } from "@crm/db";
import { runInTenant, runUnscoped } from "@crm/db/tenant";
import { ActivityStampService } from "../src/crm/activity-stamp.service";
import { ConversionService } from "../src/currency/conversion.service";
import {
	businessCurrency,
	setReportingCurrencyInput,
} from "../src/currency/currency.contracts";
import { FieldsService } from "../src/fields/fields.service";
import { InvoicesService } from "../src/invoices/invoices.service";
import { paymentCreateInput } from "../src/payments/payments.contracts";
import { PaymentsService } from "../src/payments/payments.service";
import { runAsRole } from "../src/permissions/actor";
import {
	rentalContractCreateInput,
	rentalContractListInput,
	rentalContractUpdateArgs,
} from "../src/rental-contracts/rental-contracts.contracts";
import { RentalContractsService } from "../src/rental-contracts/rental-contracts.service";
import { vehicleChargeCreateInput } from "../src/vehicle-charges/vehicle-charges.contracts";
import type { VehicleImagesService } from "../src/vehicles/vehicle-images.service";
import {
	vehicleCreateInput,
	vehicleListInput,
	vehicleUpdateArgs,
} from "../src/vehicles/vehicles.contracts";
import { VehiclesService } from "../src/vehicles/vehicles.service";
import { rejectionOf } from "./rejection";

const suffix = process.env.TEST_RUN_ID ?? "fcfa-only-spec";
const agency = `${suffix}-agency`;
const userId = `${suffix}-user`;
const RATE = 700;

const conversion = new ConversionService(db);
const fields = new FieldsService(db, {
	fieldBackfill: async () => undefined,
} as never);
const contracts = new RentalContractsService(
	db,
	new ActivityStampService(db),
	conversion,
	fields,
);
const vehicles = new VehiclesService(
	db,
	new ActivityStampService(db),
	conversion,
	fields,
	{} as VehicleImagesService,
);
const payments = new PaymentsService(db, conversion);
const invoices = new InvoicesService(db);

const inAgency = <T>(fn: () => Promise<T>) => runInTenant(agency, fn);

async function clean() {
	await runUnscoped(async () => {
		await db.payment.deleteMany({ where: { organizationId: agency } });
		await db.invoice.deleteMany({ where: { organizationId: agency } });
		await db.rentalContract.deleteMany({ where: { organizationId: agency } });
		await db.vehicle.deleteMany({ where: { organizationId: agency } });
		await db.contact.deleteMany({ where: { organizationId: agency } });
	});
	await db.exchangeRate.deleteMany({
		where: { baseCurrency: "XOF", quoteCurrency: "CHF", provider: suffix },
	});
	await db.member.deleteMany({ where: { organizationId: agency } });
	await db.organization.deleteMany({ where: { id: agency } });
	await db.user.deleteMany({ where: { id: userId } });
}

let vehicleId = "";
let legacyVehicleId = "";
let contactId = "";
let legacyContractId = "";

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
				quoteCurrency: "CHF",
				source: "MANUAL",
			},
		},
		create: {
			baseCurrency: "XOF",
			quoteCurrency: "CHF",
			rate: RATE,
			asOf: new Date(),
			source: "MANUAL",
			provider: suffix,
		},
		update: { rate: RATE, provider: suffix },
	});

	await inAgency(async () => {
		const vehicle = await db.vehicle.create({
			data: {
				type: "CAR",
				make: "Toyota",
				model: "Yaris",
				plateNumber: `FCFA-${suffix}`,
			},
		});
		const legacy = await db.vehicle.create({
			data: {
				type: "CAR",
				make: "Peugeot",
				model: "308",
				plateNumber: `CHF-${suffix}`,
				dailyRate: 50,
				currency: "CHF",
			},
		});
		const contact = await db.contact.create({ data: { firstName: "Awa" } });
		vehicleId = vehicle.id;
		legacyVehicleId = legacy.id;
		contactId = contact.id;

		const created = await contracts.create({
			vehicleId,
			contactId,
			ownerId: userId,
			startDate: "2027-05-10T08:00:00.000Z",
			endDate: "2027-05-13T08:00:00.000Z",
			pricePerDayCents: 40_00,
			depositAmountCents: 100_00,
		});
		const row = await db.rentalContract.findUniqueOrThrow({
			where: { id: created.id },
			select: { totalAmount: true },
		});
		await db.rentalContract.update({
			where: { id: created.id },
			data: {
				currency: "CHF",
				depositCurrency: "CHF",
				...(await conversion.convertFields(row.totalAmount, "CHF")),
			},
		});
		legacyContractId = created.id;
	});
});

afterAll(clean);

describe("FCFA only in V1", () => {
	it("refuses another currency on every create and update input", () => {
		expect(businessCurrency.safeParse("EUR").success).toBe(false);
		expect(businessCurrency.safeParse(" xof ").data).toBe("XOF");
		expect(
			setReportingCurrencyInput.safeParse({ currency: "USD" }).success,
		).toBe(false);

		const refused = [
			vehicleCreateInput.safeParse({
				type: "CAR",
				make: "A",
				model: "B",
				plateNumber: "X",
				currency: "EUR",
			}),
			vehicleUpdateArgs.safeParse({ id: "v", data: { currency: "EUR" } }),
			rentalContractCreateInput.safeParse({
				vehicleId: "v",
				contactId: "c",
				ownerId: "o",
				startDate: "2027-01-01",
				endDate: "2027-01-02",
				pricePerDayCents: 1,
				depositAmountCents: 0,
				currency: "USD",
			}),
			rentalContractUpdateArgs.safeParse({
				id: "r",
				data: { currency: "USD" },
			}),
			paymentCreateInput.safeParse({
				rentalContractId: "r",
				type: "RENTAL_FEE",
				amountCents: 100,
				method: "CASH",
				currency: "EUR",
			}),
			vehicleChargeCreateInput.safeParse({
				vehicleId: "v",
				label: "Assurance",
				category: "INSURANCE",
				amountCents: 100,
				frequency: "ONCE",
				startDate: "2027-01-01",
				currency: "EUR",
			}),
		];

		for (const result of refused) {
			expect(result.success).toBe(false);
			expect(JSON.stringify(result.error?.issues)).toContain("franc CFA");
		}
	});

	it("creates in XOF when nobody names a currency", async () => {
		const contract = await inAgency(() =>
			contracts.create({
				vehicleId,
				contactId,
				ownerId: userId,
				startDate: "2027-06-10T08:00:00.000Z",
				endDate: "2027-06-12T08:00:00.000Z",
				pricePerDayCents: 25_000_00,
				depositAmountCents: 0,
			}),
		);
		const stored = await inAgency(() =>
			db.rentalContract.findUniqueOrThrow({
				where: { id: contract.id },
				select: { currency: true, depositCurrency: true },
			}),
		);

		expect(stored).toEqual({ currency: "XOF", depositCurrency: "XOF" });
	});

	it("books a vehicle priced in another currency in francs, at its converted rate", async () => {
		const contract = await inAgency(() =>
			runAsRole("member", () =>
				contracts.create({
					vehicleId: legacyVehicleId,
					contactId,
					ownerId: userId,
					startDate: "2027-07-10T08:00:00.000Z",
					endDate: "2027-07-12T08:00:00.000Z",
					pricePerDayCents: 50 * RATE * 100,
					depositAmountCents: 0,
				}),
			),
		);
		const stored = await inAgency(() =>
			db.rentalContract.findUniqueOrThrow({
				where: { id: contract.id },
				select: { currency: true, pricePerDay: true },
			}),
		);

		expect(stored.currency).toBe("XOF");
		expect(stored.pricePerDay.toNumber()).toBe(50 * RATE);
	});

	it("shows an old contract in francs, the same in the list, the record and the balance", async () => {
		const record = await inAgency(() => contracts.byId(legacyContractId));
		const list = await inAgency(() =>
			contracts.list(rentalContractListInput.parse({ pageSize: 50 })),
		);
		const row = list.rows.find((item) => item.id === legacyContractId);
		const stored = await inAgency(() =>
			db.rentalContract.findUniqueOrThrow({
				where: { id: legacyContractId },
				select: { baseAmount: true },
			}),
		);
		const balance = await inAgency(() => invoices.balances([legacyContractId]));

		const francs = 120 * RATE * 100;
		expect(record.currency).toBe("XOF");
		expect(record.totalAmountCents).toBe(francs);
		expect(record.pricePerDayCents).toBe(40 * RATE * 100);
		expect(record.depositCurrency).toBe("XOF");
		expect(record.depositAmountCents).toBe(100 * RATE * 100);
		expect(row?.currency).toBe("XOF");
		expect(row?.totalAmountCents).toBe(francs);
		expect((stored.baseAmount?.toNumber() ?? 0) * 100).toBe(francs);
		expect(balance[legacyContractId]?.currency).toBe("XOF");
		expect(balance[legacyContractId]?.dueCents).toBe(francs);
	});

	it("counts a payment in francs against an old contract", async () => {
		await inAgency(() =>
			payments.create(
				{
					rentalContractId: legacyContractId,
					type: "RENTAL_FEE",
					amountCents: 20 * RATE * 100,
					method: "CASH",
				},
				userId,
			),
		);
		const balance = await inAgency(() => invoices.balances([legacyContractId]));

		expect(balance[legacyContractId]?.paidCents).toBe(20 * RATE * 100);
		expect(balance[legacyContractId]?.balanceCents).toBe(100 * RATE * 100);
	});

	it("shows an old vehicle rate in francs in the list and the record", async () => {
		const record = await inAgency(() => vehicles.byId(legacyVehicleId));
		const list = await inAgency(() =>
			vehicles.list(vehicleListInput.parse({ pageSize: 50 })),
		);
		const row = list.rows.find((item) => item.id === legacyVehicleId);

		expect(record.currency).toBe("XOF");
		expect(record.dailyRateCents).toBe(50 * RATE * 100);
		expect(row?.currency).toBe("XOF");
		expect(row?.dailyRateCents).toBe(50 * RATE * 100);
	});

	it("refuses to reprice an old contract", async () => {
		const error = await rejectionOf(
			inAgency(() =>
				contracts.update(legacyContractId, { pricePerDayCents: 30_000_00 }),
			),
		);

		expect(error.message).toContain("FCFA");
	});
});
