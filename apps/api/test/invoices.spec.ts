import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { db } from "@crm/db";
import { rentalInstant } from "@crm/db/rental-status";
import { withDeleted } from "@crm/db/soft-delete";
import { runInTenant, runUnscoped } from "@crm/db/tenant";
import { ForbiddenException, NotFoundException } from "@nestjs/common";
import type { AgentQueueService } from "../src/agent/agent-queue.service";
import type { AgentTriggerService } from "../src/agent/agent-trigger.service";
import { ContactsService } from "../src/contacts/contacts.service";
import { ActivityStampService } from "../src/crm/activity-stamp.service";
import { ConversionService } from "../src/currency/conversion.service";
import { FieldsService } from "../src/fields/fields.service";
import { InvoicesService } from "../src/invoices/invoices.service";
import { PaymentsService } from "../src/payments/payments.service";
import { runAsRole } from "../src/permissions/actor";
import { ContractDocumentService } from "../src/rental-contracts/contract-document.service";
import { RentalContractsService } from "../src/rental-contracts/rental-contracts.service";
import { rejectionOf } from "./rejection";

const suffix = process.env.TEST_RUN_ID ?? "invoices";
const orgA = `${suffix}-a`;
const orgB = `${suffix}-b`;
const managerA = `${suffix}-manager-a`;
const employeeA = `${suffix}-employee-a`;
const managerB = `${suffix}-manager-b`;
const users = [managerA, employeeA, managerB];

const agent = {} as unknown as AgentTriggerService;
const stamp = new ActivityStampService(db);
const conversion = new ConversionService(db);
const fields = new FieldsService(db, agent);
const contracts = new RentalContractsService(db, stamp, conversion, fields);
const contacts = new ContactsService(
	db,
	agent,
	{} as AgentQueueService,
	stamp,
	fields,
);
const payments = new PaymentsService(db, conversion);
const invoices = new InvoicesService(db);
const documents = new ContractDocumentService(db);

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
const year = new Date().getUTCFullYear();

let serial = 0;

type Booking = { deposit?: number; paidDeposit?: boolean };

const booking = async (options: Booking = {}) => {
	serial += 1;
	const contact = await asManagerA(() =>
		db.contact.create({
			data: {
				firstName: `Facture${serial}`,
				verification: "VERIFIED",
				licenseNumber: `SN-${suffix}-${serial}`,
				licenseExpiresAt: new Date(day(400)),
			},
			select: { id: true },
		}),
	);
	const vehicle = await asManagerA(() =>
		db.vehicle.create({
			data: {
				type: "CAR",
				fuelType: "GASOLINE",
				seats: 5,
				make: "Facture",
				model: "Test",
				plateNumber: `FAC-${suffix}-${serial}`,
				currency: "XOF",
			},
			select: { id: true },
		}),
	);
	const { id } = await asManagerA(() =>
		contracts.create({
			vehicleId: vehicle.id,
			contactId: contact.id,
			ownerId: managerA,
			startDate: day(0),
			endDate: day(1),
			returnTime: "18:00",
			pricePerDayCents: 11_800_000,
			currency: "XOF",
			depositAmountCents: options.deposit ?? 0,
			confirmed: true,
		}),
	);

	if (options.paidDeposit) {
		await pay(id, "DEPOSIT", options.deposit ?? 0);
	}

	return { id, contactId: contact.id };
};

const pay = (
	rentalContractId: string,
	type: "DEPOSIT" | "RENTAL_FEE",
	amountCents: number,
) =>
	asEmployeeA(() =>
		payments.create(
			{ rentalContractId, type, amountCents, method: "CASH" },
			employeeA,
		),
	);

const depart = (id: string) =>
	asEmployeeA(() =>
		contracts.recordPickup(
			{ id, mileageAtPickup: 10, fuelLevelAtPickup: "FULL" },
			employeeA,
		),
	);

const giveBack = (
	id: string,
	extra: Partial<Parameters<typeof contracts.recordReturn>[0]> = {},
) =>
	asEmployeeA(() =>
		contracts.recordReturn(
			{ id, mileageAtReturn: 20, fuelLevelAtReturn: "FULL", ...extra },
			employeeA,
		),
	);

const closed = async (options: Booking = {}) => {
	const created = await booking(options);
	await depart(created.id);
	await giveBack(created.id);
	return created;
};

const state = (id: string) => asEmployeeA(() => invoices.forContract(id));

const draftOf = async (id: string) => {
	const found = (await state(id)).invoices.find(
		(row) => row.status === "DRAFT",
	);
	if (!found) throw new Error("no draft");
	return found.id;
};

const issue = async (contractId: string) => {
	const id = await draftOf(contractId);
	const { number } = await asEmployeeA(() => invoices.issue(id, employeeA));
	return { id, number };
};

const read = (id: string) => asEmployeeA(() => invoices.byId(id));

const ruleOf = async (promise: Promise<unknown>) =>
	((await rejectionOf(promise)) as { ruleCode?: string }).ruleCode;

const sequenceOf = (number: string) => Number(number.split("-")[2]);

const setVat = (vatRate: number) =>
	db.organization.update({ where: { id: orgA }, data: { vatRate } });

const clear = async () => {
	const where = { organizationId: { in: [orgA, orgB] } };
	await runUnscoped(async () => {
		await db.invoice.deleteMany({ where });
		await db.invoiceSequence.deleteMany({ where });
		await db.rentalContract.deleteMany({ where });
		await db.activity.deleteMany({ where });
		await db.vehicle.deleteMany({ where });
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
});

afterAll(clear);

describe("numbering and VAT", () => {
	it("creates a draft at closure, without a number", async () => {
		const { id } = await closed();
		const [draft] = (await state(id)).invoices;

		expect(draft?.status).toBe("DRAFT");
		expect(draft?.number).toBeNull();
		expect(draft?.totalCents).toBe(11_800_000);
	});

	it("gives consecutive numbers to two simultaneous issues", async () => {
		for (let attempt = 0; attempt < 3; attempt += 1) {
			const first = await closed();
			const second = await closed();
			const issued = await Promise.all([issue(first.id), issue(second.id)]);
			const [low, high] = issued
				.map((entry) => sequenceOf(entry.number))
				.sort((a, b) => a - b);

			expect(issued[0]?.number).toStartWith(`FA-${year}-`);
			expect(high).toBe((low ?? 0) + 1);
		}

		const numbers = await asManagerA(() =>
			db.invoice.findMany({
				where: { number: { startsWith: "FA-" } },
				select: { sequence: true },
				orderBy: { sequence: "asc" },
			}),
		);
		expect(numbers.map((row) => row.sequence)).toEqual(
			numbers.map((_, index) => index + 1),
		);
	});

	it("uses no number when the same draft is issued twice at once", async () => {
		const { id } = await closed();
		const draft = await draftOf(id);
		const results = await Promise.allSettled([
			asEmployeeA(() => invoices.issue(draft, employeeA)),
			asEmployeeA(() => invoices.issue(draft, employeeA)),
		]);
		expect(results.map((result) => result.status).sort()).toEqual([
			"fulfilled",
			"rejected",
		]);

		const before = sequenceOf((await read(draft)).number ?? "");
		const next = await closed();
		expect(sequenceOf((await issue(next.id)).number)).toBe(before + 1);
	});

	it("splits a tax-included price at 18 % and at 0 %", async () => {
		const taxed = await issue((await closed()).id);
		const invoice = await read(taxed.id);
		expect(invoice.totalCents).toBe(11_800_000);
		expect(invoice.subtotalCents).toBe(10_000_000);
		expect(invoice.vatCents).toBe(1_800_000);

		await setVat(0);
		const exempt = await issue((await closed()).id);
		await setVat(18);
		const free = await read(exempt.id);
		expect(free.vatCents).toBe(0);
		expect(free.subtotalCents).toBe(11_800_000);
		expect((await read(taxed.id)).vatRate).toBe(18);
	});
});

describe("an issued invoice", () => {
	it("cannot be changed, and deleting the contract behind it only archives it", async () => {
		const { id, contactId } = await closed();
		const payment = await pay(id, "RENTAL_FEE", 1_000_000);
		const invoice = await issue(id);

		for (const call of [
			() => invoices.issue(invoice.id, employeeA),
			() => payments.delete(payment.id),
		]) {
			expect(await ruleOf(asManagerA<unknown>(call))).toBe(
				"FACTURE_VERROUILLEE",
			);
		}

		expect((await asManagerA(() => contracts.delete(id))).archived).toBe(true);
		await asManagerA(() => contacts.delete(contactId));
		expect((await read(invoice.id)).number).toBe(invoice.number);
		const kept = await asManagerA(() =>
			withDeleted(() =>
				db.rentalContract.findUniqueOrThrow({
					where: { id },
					select: { deletedAt: true, contact: { select: { deletedAt: true } } },
				}),
			),
		);
		expect(kept.deletedAt).not.toBeNull();
		expect(kept.contact.deletedAt).not.toBeNull();
	});

	it("turns paid once the balance is settled", async () => {
		const { id } = await closed();
		const invoice = await issue(id);
		expect((await state(id)).balanceCents).toBe(11_800_000);

		await pay(id, "RENTAL_FEE", 11_800_000);

		expect((await state(id)).balanceCents).toBe(0);
		expect((await read(invoice.id)).status).toBe("PAID");
	});

	it("is cancelled by a credit note that only the manager writes", async () => {
		const { id } = await closed();
		const invoice = await issue(id);
		const note = () =>
			invoices.creditNote({ id: invoice.id, reason: "Erreur" }, managerA);

		expect(await rejectionOf(asEmployeeA(note))).toBeInstanceOf(
			ForbiddenException,
		);
		const credit = await asManagerA(note);

		expect(credit.number).toStartWith(`AV-${year}-`);
		expect((await read(invoice.id)).status).toBe("CANCELLED");
		expect((await read(credit.id)).totalCents).toBe(-11_800_000);
		expect(await ruleOf(asManagerA(note))).toBe("FACTURE_VERROUILLEE");

		const again = await issue(id);
		expect(sequenceOf(again.number)).toBeGreaterThan(
			sequenceOf(invoice.number),
		);
	});

	it("exports and renders", async () => {
		const invoice = await issue((await closed()).id);
		const file = await asEmployeeA(() => invoices.pdf(invoice.id));
		const csv = await asEmployeeA(() =>
			invoices.exportCsv({
				q: "",
				sort: "",
				dir: "asc",
				page: 1,
				pageSize: 20,
				status: "all",
				contact: "all",
				period: "this_year",
			}),
		);

		expect(Buffer.from(file.base64, "base64").subarray(0, 4).toString()).toBe(
			"%PDF",
		);
		expect(csv.content).toContain(invoice.number);
	});
});

describe("deposit and damage", () => {
	it("charges the retained part of the deposit once", async () => {
		const { id } = await closed({ deposit: 10_000_000, paidDeposit: true });
		await asEmployeeA(() =>
			contracts.setDepositStatus({
				id,
				depositStatus: "PARTIALLY_RETURNED",
				depositReturnedAmountCents: 7_000_000,
			}),
		);
		const invoice = await read((await issue(id)).id);

		expect(invoice.totalCents).toBe(14_800_000);
		expect((await state(id)).paidCents).toBe(3_000_000);
		expect((await state(id)).balanceCents).toBe(11_800_000);
	});

	it("settles a dispute against the deposit actually paid", async () => {
		const { id } = await booking({ deposit: 10_000_000, paidDeposit: true });
		await depart(id);
		await giveBack(id, {
			damage: { description: "Pare-chocs", estimateCents: 4_000_000 },
		});
		await asManagerA(() =>
			contracts.closeDispute({ id, finalAmountCents: 4_000_000 }, managerA),
		);
		const contract = await asManagerA(() => contracts.byId(id));
		const invoice = await read((await issue(id)).id);

		expect(contract.depositReturnedAmountCents).toBe(6_000_000);
		expect(invoice.totalCents).toBe(15_800_000);
		expect((await state(id)).paidCents).toBe(4_000_000);
	});

	it("retains nothing when no deposit was collected", async () => {
		const { id } = await booking({ deposit: 10_000_000 });
		await asManagerA(() =>
			contracts.waiveDeposit({ id, reason: "Client fidèle" }, managerA),
		);
		await depart(id);
		await giveBack(id, {
			damage: { description: "Rétroviseur", estimateCents: 4_000_000 },
		});
		await asManagerA(() =>
			contracts.closeDispute({ id, finalAmountCents: 4_000_000 }, managerA),
		);
		const contract = await asManagerA(() => contracts.byId(id));

		expect(contract.depositRetainedAmountCents).toBe(0);
		expect(contract.depositReturnedAmountCents).toBeNull();
		expect((await state(id)).paidCents).toBe(0);
	});
});

describe("late penalty", () => {
	it("waits for the manager before invoicing", async () => {
		const { id } = await booking();
		await depart(id);
		const due = rentalInstant(new Date(day(1)), "18:00", "end").getTime();
		await giveBack(id, {
			actualReturnAt: new Date(due + 3 * HOUR).toISOString(),
		});

		expect(await ruleOf(issue(id))).toBe("PENALITE_A_VALIDER");
		const waive = () =>
			contracts.decideLateFee(
				{ id, decision: "WAIVE", reason: "Embouteillage" },
				managerA,
			);
		expect(await rejectionOf(asEmployeeA(waive))).toBeInstanceOf(
			ForbiddenException,
		);
		await asManagerA(waive);

		expect((await read((await issue(id)).id)).totalCents).toBe(11_800_000);
	});
});

describe("payments and signature", () => {
	it("requires a reference for Wave", async () => {
		const { id } = await booking();

		expect(
			await ruleOf(
				asEmployeeA(() =>
					payments.create(
						{
							rentalContractId: id,
							type: "RENTAL_FEE",
							amountCents: 100_00,
							method: "WAVE",
						},
						employeeA,
					),
				),
			),
		).toBe("REFERENCE_MANQUANTE");
	});

	it("signs a contract once and renders it", async () => {
		const { id } = await booking();
		const signature =
			"data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==";
		const sign = () =>
			documents.sign({ id, signerName: "Awa Ndiaye", signature }, employeeA);

		await asEmployeeA(sign);

		expect(await ruleOf(asEmployeeA(sign))).toBe("TRANSITION_INTERDITE");
		expect((await asManagerA(() => contracts.byId(id))).signerName).toBe(
			"Awa Ndiaye",
		);
		const file = await asEmployeeA(() => documents.pdf(id));
		expect(Buffer.from(file.base64, "base64").subarray(0, 4).toString()).toBe(
			"%PDF",
		);
	});
});

describe("isolation between two agencies", () => {
	it("answers 404 to another agency and numbers each one apart", async () => {
		const { id } = await closed();
		const invoice = await issue(id);

		for (const call of [
			() => invoices.byId(invoice.id),
			() => invoices.forContract(id),
			() => invoices.pdf(invoice.id),
			() => invoices.creditNote({ id: invoice.id, reason: "x" }, managerB),
			() => documents.pdf(id),
		]) {
			expect(await rejectionOf(asManagerB<unknown>(call))).toBeInstanceOf(
				NotFoundException,
			);
		}

		const listed = await asManagerB(() =>
			invoices.list({
				q: "",
				sort: "",
				dir: "asc",
				page: 1,
				pageSize: 20,
				status: "all",
				contact: "all",
				period: "all",
			}),
		);
		expect(listed.total).toBe(0);
		expect(await asManagerB(() => db.invoiceSequence.findMany())).toHaveLength(
			0,
		);
	});
});
