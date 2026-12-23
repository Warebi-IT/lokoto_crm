import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { db } from "@crm/db";
import { runInTenant, runUnscoped } from "@crm/db/tenant";
import {
	BadRequestException,
	ForbiddenException,
	NotFoundException,
} from "@nestjs/common";
import type { AgentTriggerService } from "../src/agent/agent-trigger.service";
import { ActivityStampService } from "../src/crm/activity-stamp.service";
import { ConversionService } from "../src/currency/conversion.service";
import { FieldsService } from "../src/fields/fields.service";
import { runAsRole } from "../src/permissions/actor";
import { RentalContractsService } from "../src/rental-contracts/rental-contracts.service";
import { VehicleCategoriesService } from "../src/vehicle-categories/vehicle-categories.service";
import { VehicleImagesService } from "../src/vehicles/vehicle-images.service";
import { VehiclesService } from "../src/vehicles/vehicles.service";
import { rejectionOf } from "./rejection";

const suffix = process.env.TEST_RUN_ID ?? "categories-spec";
const orgA = `${suffix}-a`;
const orgB = `${suffix}-b`;
const userA = `${suffix}-user-a`;
const userB = `${suffix}-user-b`;
const DAY = 86_400_000;

const agent = {} as AgentTriggerService;
const stamp = new ActivityStampService(db);
const conversion = new ConversionService(db);
const fields = new FieldsService(db, agent);
const categories = new VehicleCategoriesService(db, conversion);
const vehicles = new VehiclesService(
	db,
	stamp,
	conversion,
	fields,
	new VehicleImagesService(db),
);
const contracts = new RentalContractsService(db, stamp, conversion, fields);

const asA = <T>(fn: () => Promise<T>) =>
	runInTenant(orgA, () => runAsRole("owner", fn));
const asB = <T>(fn: () => Promise<T>) =>
	runInTenant(orgB, () => runAsRole("owner", fn));
const asEmployee = <T>(fn: () => Promise<T>) =>
	runInTenant(orgA, () => runAsRole("member", fn));

const day = (offset: number) =>
	new Date(Date.now() + offset * DAY).toISOString();

let sequence = 0;

const newCategory = (name: string) =>
	categories.create({
		name,
		dailyRateCents: 3_000_000,
		depositAmountCents: 10_000_000,
		driverDailySupplementCents: 1_000_000,
		mileageIncludedPerDay: 200,
	});

function newVehicle(extra: {
	categoryId?: string;
	dailyRateCents?: number | null;
	insuranceExpiresAt?: string;
}) {
	sequence += 1;

	return vehicles.create({
		type: "CAR",
		fuelType: "GASOLINE",
		seats: 5,
		make: "Cat",
		model: "Test",
		plateNumber: `CAT-${suffix}-${sequence}`,
		currency: "XOF",
		...extra,
	});
}

async function booking(vehicleId: string, contactId: string, offset: number) {
	return {
		vehicleId,
		contactId,
		ownerId: userA,
		startDate: day(offset),
		endDate: day(offset + 3),
		pricePerDayCents: 0,
		depositAmountCents: 10_000_000,
	};
}

let categoryId = "";
let contactId = "";

const clear = async () => {
	await runUnscoped(async () => {
		const where = { organizationId: { in: [orgA, orgB] } };
		await db.rentalContract.deleteMany({ where });
		await db.vehicle.deleteMany({ where });
		await db.vehicleCategory.deleteMany({ where });
		await db.contact.deleteMany({ where });
	});
	await db.member.deleteMany({ where: { userId: { in: [userA, userB] } } });
	await db.organization.deleteMany({ where: { id: { in: [orgA, orgB] } } });
	await db.user.deleteMany({ where: { id: { in: [userA, userB] } } });
};

beforeAll(async () => {
	await clear();

	for (const [org, user] of [
		[orgA, userA],
		[orgB, userB],
	] as const) {
		await db.organization.create({
			data: { id: org, name: org, slug: org, createdAt: new Date() },
		});
		await db.user.create({
			data: { id: user, name: user, email: `${user}@example.test` },
		});
		await db.member.create({
			data: {
				id: `${user}-member`,
				organizationId: org,
				userId: user,
				role: "owner",
				createdAt: new Date(),
			},
		});
	}

	categoryId = (await asA(() => newCategory("Berline"))).id;
	contactId = (
		await asA(async () => db.contact.create({ data: { firstName: "Cat" } }))
	).id;
});

afterAll(clear);

describe("vehicle categories across agencies", () => {
	it("lists only the agency's own categories", async () => {
		expect((await asB(() => categories.list())).length).toBe(0);
		expect((await asA(() => categories.list())).map((row) => row.name)).toEqual(
			["Berline"],
		);
	});

	it("lets another agency use the same name", async () => {
		await asB(() => newCategory("Berline"));
		const error = await rejectionOf(asA(() => newCategory("Berline")));

		expect(error).toBeInstanceOf(BadRequestException);
	});

	it("refuses another agency's category", async () => {
		const update = await rejectionOf(
			asB(() => categories.update(categoryId, { name: "Volée" })),
		);
		expect(update).toBeInstanceOf(NotFoundException);

		const attach = await rejectionOf(asB(() => newVehicle({ categoryId })));
		expect(attach).toBeInstanceOf(NotFoundException);
	});

	it("keeps an employee away from tariffs", async () => {
		expect((await asEmployee(() => categories.list())).length).toBe(1);

		for (const call of [
			() => newCategory("Interdite"),
			() => categories.update(categoryId, { dailyRateCents: 100 }),
		]) {
			expect(await rejectionOf(asEmployee(call))).toBeInstanceOf(
				ForbiddenException,
			);
		}
	});
});

describe("the price a vehicle is rented at", () => {
	it("takes the category's price when the vehicle has none", async () => {
		const vehicle = await asA(() => newVehicle({ categoryId }));
		const record = await asA(() => vehicles.byId(vehicle.id));

		expect(record.effectiveDailyRateCents).toBe(3_000_000);
		expect(record.rateInherited).toBe(true);
	});

	it("lets the vehicle's own price override the category's", async () => {
		const vehicle = await asA(() =>
			newVehicle({ categoryId, dailyRateCents: 4_500_000 }),
		);
		const record = await asA(() => vehicles.byId(vehicle.id));

		expect(record.effectiveDailyRateCents).toBe(4_500_000);
		expect(record.rateInherited).toBe(false);
	});

	it("books an employee at the category's price and mileage", async () => {
		const vehicle = await asA(() => newVehicle({ categoryId }));
		const input = await booking(vehicle.id, contactId, 10);
		const contract = await asEmployee(() =>
			contracts.create({ ...input, pricePerDayCents: 3_000_000 }),
		);
		const saved = await asA(async () =>
			db.rentalContract.findUniqueOrThrow({ where: { id: contract.id } }),
		);

		expect(saved.pricePerDay.toNumber()).toBe(30_000);
		expect(saved.totalAmount.toNumber()).toBe(90_000);
		expect(saved.mileageIncludedPerDay).toBe(200);

		await asA(() => categories.update(categoryId, { dailyRateCents: 100_00 }));
		const after = await asA(async () =>
			db.rentalContract.findUniqueOrThrow({ where: { id: contract.id } }),
		);
		expect(after.totalAmount.toNumber()).toBe(90_000);
		await asA(() =>
			categories.update(categoryId, { dailyRateCents: 3_000_000 }),
		);
	});
});

describe("expiry dates", () => {
	it("warns at 29 days and not at 31", async () => {
		const soon = await asA(() => newVehicle({ insuranceExpiresAt: day(29) }));
		const later = await asA(() => newVehicle({ insuranceExpiresAt: day(31) }));
		const ids = (await asA(() => vehicles.expiring())).map(
			(row) => row.vehicleId,
		);

		expect(ids).toContain(soon.id);
		expect(ids).not.toContain(later.id);
		expect((await asB(() => vehicles.expiring())).length).toBe(0);
	});

	it("will not book a vehicle whose insurance has run out", async () => {
		const vehicle = await asA(() =>
			newVehicle({ categoryId, insuranceExpiresAt: day(-2) }),
		);
		const input = await booking(vehicle.id, contactId, 20);
		const error = await rejectionOf(asA(() => contracts.create(input)));

		expect(error).toBeInstanceOf(BadRequestException);

		const free = await asA(() =>
			vehicles.availability({ startDate: day(20), endDate: day(23) }),
		);
		expect(free.rows.map((row) => row.id)).not.toContain(vehicle.id);
	});
});
