import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { db } from "@crm/db";
import { runInTenant, runUnscoped } from "@crm/db/tenant";
import { AgentQueueService } from "../src/agent/agent-queue.service";
import type { AgentTriggerService } from "../src/agent/agent-trigger.service";
import { contactListInput } from "../src/contacts/contacts.contracts";
import { ContactsService } from "../src/contacts/contacts.service";
import { ActivityStampService } from "../src/crm/activity-stamp.service";
import { FieldsService } from "../src/fields/fields.service";

const suffix = process.env.TEST_RUN_ID ?? "client-order-spec";
const agency = `${suffix}-agency`;
const userId = `${suffix}-user`;

const agent = {
	contactCreated: async () => undefined,
} as unknown as AgentTriggerService;
const contacts = new ContactsService(
	db,
	agent,
	new AgentQueueService(db),
	new ActivityStampService(db),
	new FieldsService(db, agent),
);

const DAY = 86_400_000;
const now = Date.now();
const today = new Date(new Date().toISOString().slice(0, 10)).getTime();

async function clean() {
	await runUnscoped(async () => {
		await db.rentalContract.deleteMany({ where: { organizationId: agency } });
		await db.vehicle.deleteMany({ where: { organizationId: agency } });
		await db.contact.deleteMany({ where: { organizationId: agency } });
	});
	await db.organization.deleteMany({ where: { id: agency } });
	await db.user.deleteMany({ where: { id: userId } });
}

beforeAll(async () => {
	await clean();
	await db.organization.create({
		data: { id: agency, name: agency, slug: agency, createdAt: new Date() },
	});
	await db.user.create({
		data: { id: userId, name: "Gérant", email: `${suffix}@example.test` },
	});

	await runInTenant(agency, async () => {
		const vehicle = await db.vehicle.create({
			data: {
				type: "CAR",
				make: "Toyota",
				model: "Yaris",
				plateNumber: `${suffix}-1`,
			},
		});
		const plan: [string, string | null, number, number][] = [
			["Zoé Autre", null, 0, 0],
			["Yacine Réservé", "RESERVED", today + 3 * DAY, today + 5 * DAY],
			["Xavier EnCours", "ACTIVE", now - 2 * DAY, today + 4 * DAY],
			["Wassa Demande", "DRAFT", today + 2 * DAY, today + 4 * DAY],
			["Victor Retour", "ACTIVE", now - 3 * DAY, today + 20 * 3_600_000],
			["Ursule Départ", "RESERVED", today + 10 * 3_600_000, today + 3 * DAY],
			["Thierno Retard", "LATE", now - 6 * DAY, now - DAY],
			["Awa Autre", null, 0, 0],
		];
		for (const [name, status, start, end] of plan) {
			const [firstName, lastName] = name.split(" ");
			const contact = await db.contact.create({
				data: { firstName: firstName as string, lastName },
			});
			if (!status) continue;
			await db.rentalContract.create({
				data: {
					vehicleId: vehicle.id,
					contactId: contact.id,
					ownerId: userId,
					status: status as never,
					startDate: new Date(start),
					endDate: new Date(end),
					pricePerDay: 20000,
					totalAmount: 60000,
					depositAmount: 0,
				},
			});
		}
	});
});

afterAll(clean);

describe("client list order", () => {
	it("puts late returns first, then today, requests, rentals, bookings, then the rest by name", async () => {
		const result = await runInTenant(agency, () =>
			contacts.list(
				contactListInput.parse({ sort: "situation", pageSize: 50 }),
			),
		);
		expect(result.rows.map((row) => row.lastName)).toEqual([
			"Retard",
			"Départ",
			"Retour",
			"Demande",
			"EnCours",
			"Réservé",
			"Autre",
			"Autre",
		]);
		expect(result.rows.slice(-2).map((row) => row.firstName)).toEqual([
			"Awa",
			"Zoé",
		]);
	});

	it("keeps the order across pages", async () => {
		const pages = await runInTenant(agency, async () => [
			await contacts.list(
				contactListInput.parse({ sort: "situation", pageSize: 3 }),
			),
			await contacts.list(
				contactListInput.parse({ sort: "situation", pageSize: 3, page: 2 }),
			),
		]);
		expect(
			pages.flatMap((page) => page.rows.map((row) => row.lastName)),
		).toEqual(["Retard", "Départ", "Retour", "Demande", "EnCours", "Réservé"]);
		expect(pages[0]?.total).toBe(8);
	});
});
