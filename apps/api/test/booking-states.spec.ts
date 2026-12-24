import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { db } from "@crm/db";
import { canTransition, lateDays, rentalInstant } from "@crm/db/rental-status";
import { runInTenant, runUnscoped } from "@crm/db/tenant";
import { ForbiddenException, NotFoundException } from "@nestjs/common";
import type { AgentTriggerService } from "../src/agent/agent-trigger.service";
import { ActivityStampService } from "../src/crm/activity-stamp.service";
import { ConversionService } from "../src/currency/conversion.service";
import { FieldsService } from "../src/fields/fields.service";
import { runAsRole } from "../src/permissions/actor";
import { RentalContractsService } from "../src/rental-contracts/rental-contracts.service";
import { RentalLateService } from "../src/rental-contracts/rental-late.service";
import { rejectionOf } from "./rejection";

const suffix = process.env.TEST_RUN_ID ?? "booking-states";
const orgA = `${suffix}-a`;
const orgB = `${suffix}-b`;
const managerA = `${suffix}-manager-a`;
const employeeA = `${suffix}-employee-a`;
const managerB = `${suffix}-manager-b`;
const users = [managerA, employeeA, managerB];

const agent = {} as unknown as AgentTriggerService;
const contracts = new RentalContractsService(
	db,
	new ActivityStampService(db),
	new ConversionService(db),
	new FieldsService(db, agent),
);
const late = new RentalLateService(db);

const asManagerA = <T>(fn: () => Promise<T>) =>
	runInTenant(orgA, () => runAsRole("owner", fn));
const asEmployeeA = <T>(fn: () => Promise<T>) =>
	runInTenant(orgA, () => runAsRole("member", fn));
const asManagerB = <T>(fn: () => Promise<T>) =>
	runInTenant(orgB, () => runAsRole("owner", fn));

const DAY = 24 * 60 * 60 * 1000;
const HOUR = 60 * 60 * 1000;
const day = (offset: number) =>
	new Date(Date.now() + offset * DAY).toISOString().slice(0, 10);

let serial = 0;
let categoryId = "";

const renter = async () => {
	serial += 1;
	const created = await asManagerA(() =>
		db.contact.create({
			data: {
				firstName: `Booking${serial}`,
				verification: "VERIFIED",
				licenseNumber: `SN-${suffix}-${serial}`,
				licenseExpiresAt: new Date(day(400)),
			},
			select: { id: true },
		}),
	);
	return created.id;
};

const car = async () => {
	serial += 1;
	const created = await asManagerA(() =>
		db.vehicle.create({
			data: {
				type: "CAR",
				fuelType: "GASOLINE",
				seats: 5,
				make: "Booking",
				model: "Test",
				plateNumber: `BKG-${suffix}-${serial}`,
				currency: "XOF",
				categoryId,
			},
			select: { id: true },
		}),
	);
	return created.id;
};

const book = async (
	overrides: Partial<Parameters<typeof contracts.create>[0]> = {},
) => {
	const vehicleId = overrides.vehicleId ?? (await car());
	const contactId = overrides.contactId ?? (await renter());

	return await asManagerA(() =>
		contracts.create(
			{
				ownerId: managerA,
				startDate: day(0),
				endDate: day(3),
				returnTime: "18:00",
				pricePerDayCents: 3_000_000,
				currency: "XOF",
				depositAmountCents: 0,
				confirmed: true,
				...overrides,
				vehicleId,
				contactId,
			},
			managerA,
		),
	);
};

const move = (id: string, status: Parameters<typeof canTransition>[1]) =>
	asEmployeeA(() => contracts.setStatus({ id, status }, employeeA));

const cancel = (id: string, cancelledReason?: string) =>
	asEmployeeA(() =>
		contracts.setStatus(
			{ id, status: "CANCELLED", cancelledReason },
			employeeA,
		),
	);

const depart = (id: string) =>
	asEmployeeA(() =>
		contracts.recordPickup(
			{ id, mileageAtPickup: 1000, fuelLevelAtPickup: "FULL" },
			employeeA,
		),
	);

const giveBack = (
	id: string,
	extra: Partial<Parameters<typeof contracts.recordReturn>[0]> = {},
) =>
	asEmployeeA(() =>
		contracts.recordReturn(
			{ id, mileageAtReturn: 1200, fuelLevelAtReturn: "FULL", ...extra },
			employeeA,
		),
	);

const read = (id: string) => asManagerA(() => contracts.byId(id));

const ruleOf = async (promise: Promise<unknown>) =>
	((await rejectionOf(promise)) as { ruleCode?: string }).ruleCode;

const history = async (rentalContractId: string) => {
	const rows = await asManagerA(() =>
		db.activity.findMany({
			where: { rentalContractId, type: "STAGE_CHANGE" },
			select: { meta: true },
		}),
	);
	return rows.map((row) => (row.meta as { to?: string }).to);
};

const clear = async () => {
	const where = { organizationId: { in: [orgA, orgB] } };
	await runUnscoped(async () => {
		await db.invoice.deleteMany({ where });
		await db.rentalContract.deleteMany({ where });
		await db.activity.deleteMany({ where });
		await db.vehicle.deleteMany({ where });
		await db.vehicleCategory.deleteMany({ where });
		await db.contact.deleteMany({ where });
	});
	await db.member.deleteMany({ where: { userId: { in: users } } });
	await db.organization.deleteMany({ where: { id: { in: [orgA, orgB] } } });
	await db.user.deleteMany({ where: { id: { in: users } } });
};

beforeAll(async () => {
	await clear();

	for (const id of [orgA, orgB]) {
		await db.organization.create({
			data: {
				id,
				name: id,
				slug: id,
				createdAt: new Date(),
				airportDeliveryFee: 5000,
			},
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

	categoryId = (
		await asManagerA(() =>
			db.vehicleCategory.create({
				data: {
					name: `Berline ${suffix}`,
					dailyRate: 30000,
					driverDailySupplement: 10000,
				},
				select: { id: true },
			}),
		)
	).id;
});

afterAll(clear);

describe("transition table", () => {
	const statuses = [
		"DRAFT",
		"RESERVED",
		"ACTIVE",
		"LATE",
		"RETURN_CHECK",
		"DISPUTE",
		"COMPLETED",
		"CANCELLED",
	] as const;
	const allowed = [
		"DRAFT>RESERVED",
		"DRAFT>CANCELLED",
		"RESERVED>ACTIVE",
		"RESERVED>CANCELLED",
		"ACTIVE>LATE",
		"ACTIVE>RETURN_CHECK",
		"LATE>RETURN_CHECK",
		"RETURN_CHECK>COMPLETED",
		"RETURN_CHECK>DISPUTE",
		"DISPUTE>COMPLETED",
	];

	it("allows exactly the transitions of the specification", () => {
		const open = statuses.flatMap((from) =>
			statuses
				.filter((to) => canTransition(from, to))
				.map((to) => `${from}>${to}`),
		);

		expect(open.sort()).toEqual([...allowed].sort());
	});

	it("counts late days after two hours of tolerance", () => {
		const due = rentalInstant(new Date("2026-03-10"), "18:00", "end");
		const after = (hours: number) =>
			lateDays(due, new Date(due.getTime() + hours * HOUR));

		expect(after(2)).toBe(0);
		expect(after(2 + 1 / 60)).toBe(1);
		expect(after(25)).toBe(2);
	});

	it("refuses forbidden moves and keeps the history of the others", async () => {
		const { id } = await book({ confirmed: false });

		expect(await ruleOf(move(id, "ACTIVE"))).toBe("TRANSITION_INTERDITE");
		expect(await ruleOf(move(id, "COMPLETED"))).toBe("TRANSITION_INTERDITE");
		await move(id, "RESERVED");
		expect(await ruleOf(move(id, "DRAFT"))).toBe("TRANSITION_INTERDITE");
		expect(await ruleOf(move(id, "LATE"))).toBe("TRANSITION_INTERDITE");
		expect(await ruleOf(giveBack(id))).toBe("RETOUR_INVALIDE");
		await depart(id);
		expect(await ruleOf(cancel(id, "x"))).toBe("TRANSITION_INTERDITE");
		await giveBack(id);
		expect(await ruleOf(move(id, "RESERVED"))).toBe("TRANSITION_INTERDITE");

		expect((await history(id)).sort()).toEqual(
			["ACTIVE", "COMPLETED", "DRAFT", "RESERVED", "RETURN_CHECK"].sort(),
		);
	});
});

describe("overlap", () => {
	it("refuses a second booking on the same days", async () => {
		const vehicleId = await car();
		await book({ vehicleId });

		expect(await ruleOf(book({ vehicleId }))).toBe("VEHICULE_INDISPONIBLE");
	});

	it("lets only one of two simultaneous bookings through", async () => {
		for (let attempt = 0; attempt < 5; attempt += 1) {
			const vehicleId = await car();
			const [first, second] = [await renter(), await renter()];
			const results = await Promise.allSettled([
				book({ vehicleId, contactId: first }),
				book({ vehicleId, contactId: second }),
			]);

			expect(results.map((result) => result.status).sort()).toEqual([
				"fulfilled",
				"rejected",
			]);
		}
	});

	it("refuses a return date before the departure", async () => {
		expect(await ruleOf(book({ startDate: day(3), endDate: day(1) }))).toBe(
			"DUREE_INVALIDE",
		);
	});
});

describe("price, delivery and deposit", () => {
	it("adds the driver and one airport fee to the daily price", async () => {
		const { id } = await book({
			withDriver: true,
			pickupPlace: "AIRPORT",
			returnPlace: "AIRPORT",
			flightNumber: "AF718",
		});

		expect((await read(id)).totalAmountCents).toBe(12_500_000);
	});

	it("requires a flight number at the airport", async () => {
		expect(await ruleOf(book({ pickupPlace: "AIRPORT" }))).toBe("VOL_MANQUANT");
	});

	it("holds the departure until the deposit is paid", async () => {
		const { id } = await book({ depositAmountCents: 10_000_000 });

		expect(await ruleOf(depart(id))).toBe("CAUTION_MANQUANTE");
		await asManagerA(() =>
			db.payment.create({
				data: {
					rentalContractId: id,
					type: "DEPOSIT",
					status: "COMPLETED",
					method: "CASH",
					amount: 100000,
					currency: "XOF",
					recordedById: managerA,
				},
			}),
		);

		expect((await depart(id)).status).toBe("ACTIVE");
	});

	it("lets only the manager waive the deposit", async () => {
		const { id } = await book({ depositAmountCents: 10_000_000 });
		const waive = () =>
			contracts.waiveDeposit({ id, reason: "Client fidèle" }, managerA);

		expect(await rejectionOf(asEmployeeA(waive))).toBeInstanceOf(
			ForbiddenException,
		);
		await asManagerA(waive);
		expect((await depart(id)).status).toBe("ACTIVE");
	});

	it("refuses a departure days before the booking", async () => {
		const { id } = await book({ startDate: day(10), endDate: day(12) });

		expect(await ruleOf(depart(id))).toBe("DEPART_REFUSE");
	});
});

describe("cancellation and no-show", () => {
	it("needs a reason", async () => {
		const { id } = await book();

		expect(await ruleOf(cancel(id))).toBe("ANNULATION_REFUSEE");
		await cancel(id, "Voyage annulé");
		expect((await read(id)).status).toBe("CANCELLED");
	});

	it("counts a no-show once and keeps it", async () => {
		const contactId = await renter();
		const { id } = await book({
			contactId,
			startDate: day(-3),
			endDate: day(-2),
		});

		await asEmployeeA(() =>
			contracts.setStatus(
				{
					id,
					status: "CANCELLED",
					cancelledReason: "Absent",
					cancellationCode: "NO_SHOW",
				},
				employeeA,
			),
		);
		expect(await ruleOf(move(id, "RESERVED"))).toBe("TRANSITION_INTERDITE");

		const contact = await asManagerA(() =>
			db.contact.findUniqueOrThrow({ where: { id: contactId } }),
		);
		expect(contact.noShowCount).toBe(1);
	});
});

describe("late return", () => {
	it("marks the rental late after the tolerance and charges the days", async () => {
		const vehicleId = await car();
		const { id } = await book({ vehicleId, endDate: day(1) });
		await depart(id);
		const due = rentalInstant(new Date(day(1)), "18:00", "end").getTime();

		await late.markLate(new Date(due + 2 * HOUR));
		expect((await read(id)).status).toBe("ACTIVE");
		await late.markLate(new Date(due + 2 * HOUR + 60_000));
		expect((await read(id)).status).toBe("LATE");
		expect(
			await ruleOf(book({ vehicleId, startDate: day(20), endDate: day(22) })),
		).toBe("VEHICULE_INDISPONIBLE");

		await giveBack(id, {
			actualReturnAt: new Date(due + 2 * HOUR + 60_000).toISOString(),
		});
		const returned = await read(id);
		expect(returned.status).toBe("COMPLETED");
		expect(returned.lateDays).toBe(1);
		expect(returned.lateFeeCents).toBe(3_000_000);
	});
});

describe("return and dispute", () => {
	it("frees the vehicle and keeps the new mileage", async () => {
		const vehicleId = await car();
		const { id } = await book({ vehicleId });
		await depart(id);

		expect((await giveBack(id)).status).toBe("COMPLETED");
		const vehicle = await asManagerA(() =>
			db.vehicle.findUniqueOrThrow({ where: { id: vehicleId } }),
		);
		expect(vehicle.status).toBe("AVAILABLE");
		expect(vehicle.mileage).toBe(1200);
	});

	it("opens a dispute on damage that only the manager closes", async () => {
		const vehicleId = await car();
		const { id } = await book({ vehicleId, depositAmountCents: 10_000_000 });
		await asManagerA(() =>
			db.payment.create({
				data: {
					rentalContractId: id,
					type: "DEPOSIT",
					status: "COMPLETED",
					method: "CASH",
					amount: 100000,
					currency: "XOF",
					recordedById: managerA,
				},
			}),
		);
		await depart(id);

		const result = await giveBack(id, {
			damage: { description: "Aile enfoncée", estimateCents: 4_000_000 },
		});
		expect(result.status).toBe("DISPUTE");
		const vehicle = await asManagerA(() =>
			db.vehicle.findUniqueOrThrow({ where: { id: vehicleId } }),
		);
		expect(vehicle.status).toBe("MAINTENANCE");
		expect((await read(id)).depositRetainedAmountCents).toBe(4_000_000);
		expect(await ruleOf(move(id, "COMPLETED"))).toBe("LITIGE_OUVERT");

		const close = () =>
			contracts.closeDispute({ id, finalAmountCents: 4_500_000 }, managerA);
		expect(await rejectionOf(asEmployeeA(close))).toBeInstanceOf(
			ForbiddenException,
		);
		await asManagerA(close);
		const closed = await read(id);
		expect(closed.status).toBe("COMPLETED");
		expect(closed.damageAmountCents).toBe(4_500_000);
		expect(closed.totalAmountCents).toBe(13_500_000);
	});
});

describe("isolation between two agencies", () => {
	it("answers 404 to another agency", async () => {
		const { id } = await book();

		for (const call of [
			() => contracts.byId(id),
			() => contracts.setStatus({ id, status: "CANCELLED" }, managerB),
			() => contracts.waiveDeposit({ id, reason: "x" }, managerB),
			() => contracts.closeDispute({ id, finalAmountCents: 0 }, managerB),
		]) {
			expect(await rejectionOf(asManagerB<unknown>(call))).toBeInstanceOf(
				NotFoundException,
			);
		}
	});

	it("counts only its own pending requests", async () => {
		await book({ confirmed: false, startDate: day(30), endDate: day(32) });

		expect((await asManagerB(() => contracts.pending())).count).toBe(0);
		expect((await asManagerA(() => contracts.pending())).count).toBeGreaterThan(
			0,
		);
	});
});
