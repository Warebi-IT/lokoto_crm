import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { db } from "@crm/db";
import { runInTenant, runUnscoped } from "@crm/db/tenant";
import {
	ConflictException,
	ForbiddenException,
	NotFoundException,
} from "@nestjs/common";
import type { AgentQueueService } from "../src/agent/agent-queue.service";
import type { AgentTriggerService } from "../src/agent/agent-trigger.service";
import { ContactsService } from "../src/contacts/contacts.service";
import { ActivityStampService } from "../src/crm/activity-stamp.service";
import { ConversionService } from "../src/currency/conversion.service";
import { FieldsService } from "../src/fields/fields.service";
import { runAsRole } from "../src/permissions/actor";
import { RentalContractsService } from "../src/rental-contracts/rental-contracts.service";
import { rejectionOf } from "./rejection";

const suffix = process.env.TEST_RUN_ID ?? "client-verification";
const orgA = `${suffix}-a`;
const orgB = `${suffix}-b`;
const managerA = `${suffix}-manager-a`;
const employeeA = `${suffix}-employee-a`;
const managerB = `${suffix}-manager-b`;
const users = [managerA, employeeA, managerB];

const agent = {
	contactCreated: async () => undefined,
} as unknown as AgentTriggerService;
const queue = {
	isQueued: async () => false,
} as unknown as AgentQueueService;
const stamp = new ActivityStampService(db);
const fields = new FieldsService(db, agent);
const contacts = new ContactsService(db, agent, queue, stamp, fields);
const contracts = new RentalContractsService(
	db,
	stamp,
	new ConversionService(db),
	fields,
);

const asManagerA = <T>(fn: () => Promise<T>) =>
	runInTenant(orgA, () => runAsRole("owner", fn));
const asEmployeeA = <T>(fn: () => Promise<T>) =>
	runInTenant(orgA, () => runAsRole("member", fn));
const asManagerB = <T>(fn: () => Promise<T>) =>
	runInTenant(orgB, () => runAsRole("owner", fn));

const DAY = 24 * 60 * 60 * 1000;
const day = (offset: number) =>
	new Date(Date.now() + offset * DAY).toISOString().slice(0, 10);

let serial = 0;

const client = async (
	as: typeof asManagerA,
	data: Record<string, unknown> = {},
) => {
	serial += 1;
	const created = await as(() =>
		contacts.create({ firstName: `Client${serial}` }),
	);
	if (Object.keys(data).length > 0) {
		await runUnscoped(() =>
			db.contact.update({ where: { id: created.id }, data }),
		);
	}
	return created.id;
};

const verified = (expiresIn = 365) => ({
	verification: "VERIFIED",
	licenseNumber: "SN-1",
	licenseExpiresAt: new Date(day(expiresIn)),
});

const booking = async (contactId: string, from: number, to: number) => {
	serial += 1;
	const vehicle = await asManagerA(() =>
		db.vehicle.create({
			data: {
				type: "CAR",
				fuelType: "GASOLINE",
				seats: 5,
				make: "Client",
				model: "Test",
				plateNumber: `CLI-${suffix}-${serial}`,
				currency: "XOF",
			},
			select: { id: true },
		}),
	);

	return await asManagerA(() =>
		contracts.create({
			vehicleId: vehicle.id,
			contactId,
			ownerId: managerA,
			startDate: day(from),
			endDate: day(to),
			pickupTime: "09:00",
			pricePerDayCents: 1_000_000,
			currency: "XOF",
			depositAmountCents: 0,
		}),
	);
};

const reserve = (id: string) =>
	asEmployeeA(() => contracts.setStatus({ id, status: "RESERVED" }, employeeA));

const depart = (id: string) =>
	asEmployeeA(() =>
		contracts.recordPickup({
			id,
			mileageAtPickup: 10,
			fuelLevelAtPickup: "FULL",
		}),
	);

const noShow = (id: string) =>
	asEmployeeA(() =>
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

const ruleOf = async (promise: Promise<unknown>) =>
	((await rejectionOf(promise)) as { ruleCode?: string }).ruleCode;

const read = (id: string) => asManagerA(() => contacts.byId(id));

let accountId = "";

const clear = async () => {
	const where = { organizationId: { in: [orgA, orgB] } };
	await runUnscoped(async () => {
		await db.rentalContract.deleteMany({ where });
		await db.activity.deleteMany({ where });
		await db.vehicle.deleteMany({ where });
		await db.contact.deleteMany({ where });
	});
	await db.member.deleteMany({ where: { userId: { in: users } } });
	await db.organization.deleteMany({ where: { id: { in: [orgA, orgB] } } });
	await db.user.deleteMany({ where: { id: { in: users } } });
	await db.clientAccount.deleteMany({
		where: { email: `${suffix}@example.test` },
	});
};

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

	accountId = (
		await db.clientAccount.create({
			data: { email: `${suffix}@example.test` },
			select: { id: true },
		})
	).id;
});

afterAll(clear);

describe("licence and verification before departure", () => {
	it("refuses to book past the licence expiry", async () => {
		const id = await client(asManagerA, verified(11));

		expect(await ruleOf(booking(id, 10, 13))).toBe("PERMIS_EXPIRE");
	});

	it("refuses the departure when the licence expires before the end", async () => {
		const id = await client(asManagerA, verified());
		const contract = await booking(id, 0, 3);
		await runUnscoped(() =>
			db.contact.update({
				where: { id },
				data: { licenseExpiresAt: new Date(day(2)) },
			}),
		);

		expect(await ruleOf(depart(contract.id))).toBe("PERMIS_EXPIRE");
	});

	it("books an unverified client but holds the departure", async () => {
		const id = await client(asManagerA);
		const contract = await booking(id, 0, 2);
		await reserve(contract.id);

		expect(await ruleOf(depart(contract.id))).toBe("CLIENT_NON_VERIFIE");
		expect(
			await ruleOf(
				asEmployeeA(() =>
					contracts.setStatus({ id: contract.id, status: "ACTIVE" }, employeeA),
				),
			),
		).toBe("CLIENT_NON_VERIFIE");

		await runUnscoped(() =>
			db.contact.update({ where: { id }, data: verified() as never }),
		);
		expect((await depart(contract.id)).status).toBe("ACTIVE");
	});

	it("checks an additional driver on a running rental", async () => {
		const contract = await booking(await client(asManagerA, verified()), 0, 2);
		await depart(contract.id);
		const passenger = await client(asManagerA);

		expect(
			await ruleOf(
				asEmployeeA(() =>
					contracts.attachDriver({
						contractId: contract.id,
						contactId: passenger,
					}),
				),
			),
		).toBe("CLIENT_NON_VERIFIE");
	});

	it("never departs from a cancelled contract", async () => {
		const contract = await booking(await client(asManagerA, verified()), 0, 2);
		await asEmployeeA(() =>
			contracts.setStatus(
				{ id: contract.id, status: "CANCELLED", cancelledReason: "Test" },
				employeeA,
			),
		);

		expect((await rejectionOf(depart(contract.id))).message).toContain(
			"annulé",
		);
	});

	it("verifies only a complete record and forgets on change", async () => {
		const id = await client(asManagerA);
		const verify = () =>
			asEmployeeA(() => contacts.verify({ id, decision: "VERIFIED" }));

		await rejectionOf(verify());
		await asEmployeeA(() =>
			contacts.update(id, {
				identityDocumentType: "NATIONAL_ID",
				identityDocumentNumber: "123",
				licenseNumber: `LIC-${suffix}`,
				licenseExpiresAt: day(200),
			}),
		);
		await verify();
		expect((await read(id)).verification).toBe("VERIFIED");

		await asEmployeeA(() =>
			contacts.update(id, { licenseExpiresAt: day(200) }),
		);
		expect((await read(id)).verification).toBe("VERIFIED");

		await asEmployeeA(() => contacts.update(id, { licenseNumber: "OTHER" }));
		expect((await read(id)).verification).toBe("UNVERIFIED");

		await rejectionOf(
			asEmployeeA(() => contacts.verify({ id, decision: "REJECTED" })),
		);
		expect((await read(id)).verification).toBe("UNVERIFIED");
	});
});

describe("suspension", () => {
	it("suspends on the third no-show and lets only the manager lift it", async () => {
		const id = await client(asManagerA, verified());

		for (const offset of [-30, -20, -10]) {
			await noShow((await booking(id, offset, offset + 1)).id);
		}

		const suspended = await read(id);
		expect(suspended.noShowCount).toBe(3);
		expect(suspended.status).toBe("SUSPENDED");
		expect(await ruleOf(booking(id, 40, 42))).toBe("CLIENT_SUSPENDU");

		expect(
			await rejectionOf(asEmployeeA(() => contacts.liftSuspension(id))),
		).toBeInstanceOf(ForbiddenException);
		expect(
			await rejectionOf(
				asEmployeeA(() => contacts.suspend({ id, reason: "x" })),
			),
		).toBeInstanceOf(ForbiddenException);

		await asManagerA(() => contacts.liftSuspension(id));
		expect((await booking(id, 40, 42)).id).toBeString();
	});

	it("refuses a no-show before the departure is two hours late", async () => {
		const id = await client(asManagerA, verified());
		const contract = await booking(id, 5, 6);

		await rejectionOf(noShow(contract.id));
		expect((await read(id)).noShowCount).toBe(0);
	});

	it("takes the no-show back when the contract is reinstated", async () => {
		const id = await client(asManagerA, verified());
		const contract = await booking(id, -5, -4);

		await noShow(contract.id);
		await reserve(contract.id);

		expect((await read(id)).noShowCount).toBe(0);
	});
});

describe("phone numbers and e-mails", () => {
	it("keeps one record per number in an agency", async () => {
		const first = await asManagerA(() =>
			contacts.create({ firstName: "Awa", phone: "77 555 01 02" }),
		);
		const again = () =>
			contacts.create({ firstName: "Awa", phone: "+221775550102" });

		expect(await rejectionOf(asManagerA(again))).toBeInstanceOf(
			ConflictException,
		);
		expect(
			(await asManagerA(() => contacts.byPhone("00221 77 555 01 02")))?.id,
		).toBe(first.id);
		expect((await asManagerB(again)).id).not.toBe(first.id);
	});

	it("accepts the same e-mail in two agencies and once in each", async () => {
		const create = () =>
			contacts.create({
				firstName: "Modou",
				email: `${suffix}-modou@example.test`,
			});

		await asManagerA(create);
		await asManagerB(create);

		expect(await rejectionOf(asManagerA(create))).toBeInstanceOf(
			ConflictException,
		);
	});

	it("answers 404 across agencies", async () => {
		const id = await client(asManagerA);

		for (const call of [
			() => contacts.byId(id),
			() => contacts.verify({ id, decision: "VERIFIED" as const }),
			() => contacts.suspend({ id, reason: "x" }),
			() => contacts.liftSuspension(id),
		]) {
			expect(await rejectionOf(asManagerB<unknown>(call))).toBeInstanceOf(
				NotFoundException,
			);
		}
	});

	it("hides one agency's record from another sharing the account", async () => {
		const inA = await client(asManagerA, {
			clientAccountId: accountId,
			noShowCount: 2,
		});
		const inB = await client(asManagerB, { clientAccountId: accountId });

		const seenByB = await asManagerB(() =>
			db.contact.findMany({ where: { clientAccountId: accountId } }),
		);
		expect(seenByB.map((row) => row.id)).toEqual([inB]);
		expect(
			await rejectionOf(asManagerB(() => contacts.byId(inA))),
		).toBeInstanceOf(NotFoundException);
		expect((await asManagerB(() => contacts.byId(inB))).noShowCount).toBe(0);
	});
});
