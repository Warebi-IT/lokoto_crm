import {
	afterAll,
	beforeAll,
	beforeEach,
	describe,
	expect,
	it,
} from "bun:test";
import { db, type FieldEntity } from "@crm/db";
import { AgentQueueService } from "../src/agent/agent-queue.service";
import { AgentTriggerService } from "../src/agent/agent-trigger.service";
import { ContactsService } from "../src/contacts/contacts.service";
import { ActivityStampService } from "../src/crm/activity-stamp.service";
import { ConversionService } from "../src/currency/conversion.service";
import { FieldsService } from "../src/fields/fields.service";
import { VehicleImagesService } from "../src/vehicles/vehicle-images.service";
import { VehiclesService } from "../src/vehicles/vehicles.service";
import { rejectionOf } from "./rejection";

const suffix = process.env.TEST_RUN_ID ?? "fields-spec";
const domain = `fields-${suffix}.test`;
const ownerId = `owner-${suffix}`;

const queued: { entity: FieldEntity; key: string; reason: string }[] = [];

const agent = {
	contactCreated: async () => undefined,
	fieldBackfill: async (entity: FieldEntity, key: string, reason: string) => {
		queued.push({ entity, key, reason });
	},
} as unknown as AgentTriggerService;

const stamp = new ActivityStampService(db);
const queue = new AgentQueueService(db);
const conversion = new ConversionService(db);

const fields = new FieldsService(db, agent);
const contacts = new ContactsService(db, agent, queue, stamp, fields);
const vehicles = new VehiclesService(
	db,
	stamp,
	conversion,
	fields,
	new VehicleImagesService(db),
);

let contactId: string;
let bridgeSecret: string | undefined;

async function clean() {
	await db.agentTask.deleteMany({
		where: { kind: "field-backfill", reason: { contains: "spec_" } },
	});
	await db.vehicle.deleteMany({
		where: { plateNumber: { contains: suffix } },
	});
	await db.fieldValue.deleteMany({
		where: { contact: { email: { endsWith: domain } } },
	});
	await db.contact.deleteMany({ where: { email: { endsWith: domain } } });
	await db.fieldDefinition.deleteMany({
		where: { key: { startsWith: "spec_" } },
	});
	await db.user.deleteMany({ where: { id: ownerId } });
}

async function makeContact(name: string): Promise<string> {
	const contact = await db.contact.create({
		data: { firstName: name, email: `${name}@${domain}` },
		select: { id: true },
	});

	return contact.id;
}

beforeAll(async () => {
	bridgeSecret = process.env.AGENT_BRIDGE_SECRET;
	process.env.AGENT_BRIDGE_SECRET = "";

	await clean();

	await db.user.create({
		data: { id: ownerId, name: "Fields Rep", email: `rep@${domain}` },
	});

	contactId = await makeContact("fields-contact");
});

afterAll(async () => {
	await clean();

	if (bridgeSecret === undefined) {
		delete process.env.AGENT_BRIDGE_SECRET;
	} else {
		process.env.AGENT_BRIDGE_SECRET = bridgeSecret;
	}
});

beforeEach(() => {
	queued.length = 0;
});

describe("field definitions", () => {
	it("derives a key from the label and queues a backfill", async () => {
		const field = await fields.create({
			entity: "CONTACT",
			label: "Spec runs on",
			type: "SELECT",
			options: [{ label: "AWS" }, { label: "Azure" }],
			agentFilled: true,
			agentBrief: "Which cloud they run production on.",
			required: false,
			showOnSheet: true,
			showOnTable: false,
		});

		expect(field.key).toBe("spec_runs_on");
		expect(field.options.map((option) => option.label)).toEqual([
			"AWS",
			"Azure",
		]);
		expect(queued).toEqual([
			{ entity: "CONTACT", key: "spec_runs_on", reason: "New field" },
		]);
	});

	it("refuses a duplicate key", async () => {
		expect(
			(
				await rejectionOf(
					fields.create({
						entity: "CONTACT",
						label: "Spec runs on",
						type: "TEXT",
						options: [],
						agentFilled: false,
						agentBrief: null,
						required: false,
						showOnSheet: true,
						showOnTable: false,
					}),
				)
			).message,
		).toMatch(/already a field/);
	});

	it("keeps the same key when the label is renamed", async () => {
		const before = await fields.byKey("CONTACT", "spec_runs_on");

		const after = await fields.update(before.id, { label: "Spec cloud" });

		expect(after.key).toBe("spec_runs_on");
		expect(after.label).toBe("Spec cloud");
	});

	it("will not retype a field that already holds values", async () => {
		const field = await fields.byKey("CONTACT", "spec_runs_on");

		await fields.applyValues(db, "CONTACT", contactId, {
			spec_runs_on: "AWS",
		});

		expect(
			(await rejectionOf(fields.update(field.id, { type: "TEXT" }))).message,
		).toMatch(/cannot change/);
	});

	it("will not turn a field into a select with nothing to choose", async () => {
		const field = await fields.create({
			entity: "VEHICLE",
			label: "Spec plain",
			type: "TEXT",
			options: [],
			agentFilled: false,
			agentBrief: null,
			required: false,
			showOnSheet: true,
			showOnTable: false,
		});

		expect(
			(await rejectionOf(fields.update(field.id, { type: "SELECT" }))).message,
		).toMatch(/au moins une option/);
	});

	it("archives without losing values, and restores them", async () => {
		const field = await fields.byKey("CONTACT", "spec_runs_on");

		await fields.archive(field.id);

		expect(
			(await fields.valuesFor("CONTACT", contactId)).map((entry) => entry.key),
		).not.toContain("spec_runs_on");
		expect(await db.fieldValue.count({ where: { fieldId: field.id } })).toBe(1);

		await fields.restore(field.id);

		const back = await fields.valuesFor("CONTACT", contactId);
		expect(back.map((entry) => entry.key)).toContain("spec_runs_on");
	});

	it("says a field is missing without swallowing other failures", async () => {
		const missing = `missing-${suffix}`;

		expect((await rejectionOf(fields.archive(missing))).message).toMatch(
			/n’existe pas/,
		);
		expect((await rejectionOf(fields.restore(missing))).message).toMatch(
			/n’existe pas/,
		);
		expect((await rejectionOf(fields.delete(missing))).message).toMatch(
			/n’existe pas/,
		);
	});

	it("reorders inside one entity only", async () => {
		const second = await fields.create({
			entity: "CONTACT",
			label: "Spec seats",
			type: "NUMBER",
			options: [],
			agentFilled: false,
			agentBrief: null,
			required: false,
			showOnSheet: true,
			showOnTable: false,
		});

		const first = await fields.byKey("CONTACT", "spec_runs_on");

		const reordered = await fields.reorder({
			entity: "CONTACT",
			ids: [second.id, first.id],
		});

		const keys = reordered.map((field) => field.key);

		expect(keys).toContain("spec_seats");
		expect(keys.indexOf("spec_seats")).toBeLessThan(
			keys.indexOf("spec_runs_on"),
		);

		expect(
			(
				await rejectionOf(
					fields.reorder({ entity: "VEHICLE", ids: [first.id] }),
				)
			).message,
		).toMatch(/absent de ce type de fiche/);
	});
});

describe("field values", () => {
	it("round-trips each storage class", async () => {
		await fields.create({
			entity: "CONTACT",
			label: "Spec renewal",
			type: "DATE",
			options: [],
			agentFilled: false,
			agentBrief: null,
			required: false,
			showOnSheet: true,
			showOnTable: false,
		});

		await fields.applyValues(db, "CONTACT", contactId, {
			spec_seats: "240",
			spec_renewal: "2027-03-31",
		});

		const values = await fields.valuesFor("CONTACT", contactId);
		const byKey = new Map(values.map((field) => [field.key, field.value]));

		expect(byKey.get("spec_seats")).toBe(240);
		expect(byKey.get("spec_renewal")).toBe("2027-03-31T00:00:00.000Z");
	});

	it("takes a date as ISO 8601 and nothing else", async () => {
		const record = await makeContact("dates");

		await fields.applyValues(db, "CONTACT", record, {
			spec_renewal: "2027-03-31T12:30:00.000Z",
		});

		const values = await fields.valuesFor("CONTACT", record);
		const renewal = values.find((field) => field.key === "spec_renewal");
		expect(renewal?.value).toBe("2027-03-31T12:30:00.000Z");

		for (const raw of ["2027/03/31", "03-31-2027", "31 March 2027"]) {
			expect(
				(
					await rejectionOf(
						fields.applyValues(db, "CONTACT", record, { spec_renewal: raw }),
					)
				).message,
			).toMatch(/takes a date/);
		}

		expect(
			(await fields.valuesFor("CONTACT", record)).find(
				(field) => field.key === "spec_renewal",
			)?.value,
		).toBe("2027-03-31T12:30:00.000Z");
	});

	it("rejects a value the type cannot hold", async () => {
		expect(
			(
				await rejectionOf(
					fields.applyValues(db, "CONTACT", contactId, { spec_seats: "loads" }),
				)
			).message,
		).toMatch(/takes a number/);
	});

	it("rejects an unknown key", async () => {
		expect(
			(
				await rejectionOf(
					fields.applyValues(db, "CONTACT", contactId, { nope: "x" }),
				)
			).message,
		).toMatch(/no field called/);
	});

	it("writes none of a batch when one value in it is refused", async () => {
		const record = await makeContact("batch");

		expect(
			(
				await rejectionOf(
					fields.applyValues(db, "CONTACT", record, {
						spec_seats: "12",
						spec_renewal: "the spring",
					}),
				)
			).message,
		).toMatch(/takes a date/);

		expect(await db.fieldValue.count({ where: { contactId: record } })).toBe(0);
	});

	it("refuses a user who does not work here, and keeps the batch out", async () => {
		const record = await makeContact("people");

		await fields.create({
			entity: "CONTACT",
			label: "Spec champion",
			type: "USER",
			options: [],
			agentFilled: false,
			agentBrief: null,
			required: false,
			showOnSheet: true,
			showOnTable: false,
		});

		expect(
			(
				await rejectionOf(
					fields.applyValues(db, "CONTACT", record, {
						spec_seats: "12",
						spec_champion: `nobody-${suffix}`,
					}),
				)
			).message,
		).toMatch(/works here/);

		expect(await db.fieldValue.count({ where: { contactId: record } })).toBe(0);

		await fields.applyValues(db, "CONTACT", record, {
			spec_champion: ownerId,
		});

		expect(
			(await fields.valuesFor("CONTACT", record)).find(
				(field) => field.key === "spec_champion",
			)?.value,
		).toBe(ownerId);
	});

	it("clears a value when it is blanked", async () => {
		await fields.applyValues(db, "CONTACT", contactId, { spec_seats: "" });

		const values = await fields.valuesFor("CONTACT", contactId);
		const seats = values.find((field) => field.key === "spec_seats");

		expect(seats?.value).toBeNull();
	});

	it("goes with the record when the record is deleted", async () => {
		const doomed = await makeContact("doomed");

		await fields.applyValues(db, "CONTACT", doomed, {
			spec_renewal: "2027-01-01",
		});

		await db.contact.delete({ where: { id: doomed } });

		expect(await db.fieldValue.count({ where: { contactId: doomed } })).toBe(0);
	});
});

describe("a select option that was taken away", () => {
	it("still labels what it left behind, but cannot be chosen again", async () => {
		const record = await makeContact("retired");

		const field = await fields.create({
			entity: "CONTACT",
			label: "Spec tier",
			type: "SELECT",
			options: [{ label: "Gold" }, { label: "Silver" }],
			agentFilled: false,
			agentBrief: null,
			required: false,
			showOnSheet: true,
			showOnTable: false,
		});

		const gold = field.options.find((option) => option.label === "Gold");
		const silver = field.options.find((option) => option.label === "Silver");

		await fields.applyValues(db, "CONTACT", record, { spec_tier: "Gold" });

		await fields.update(field.id, {
			options: [{ id: silver?.id, label: "Silver" }],
		});

		const [tier] = (await fields.valuesFor("CONTACT", record)).filter(
			(entry) => entry.key === "spec_tier",
		);

		expect(tier?.value).toBe(gold?.id);
		expect(tier?.options.find((option) => option.id === gold?.id)?.label).toBe(
			"Gold",
		);

		expect(
			(await fields.byKey("CONTACT", "spec_tier")).options.map(
				(option) => option.label,
			),
		).toEqual(["Silver"]);

		expect(
			(
				await rejectionOf(
					fields.applyValues(db, "CONTACT", record, { spec_tier: "Gold" }),
				)
			).message,
		).toMatch(/no option/);
	});

	it("still reads as a label in a table, not as an option id", async () => {
		const record = await makeContact("retired-table");

		const field = await fields.create({
			entity: "CONTACT",
			label: "Spec plan",
			type: "SELECT",
			options: [{ label: "Pilot" }, { label: "Rollout" }],
			agentFilled: false,
			agentBrief: null,
			required: false,
			showOnSheet: true,
			showOnTable: true,
		});

		const rollout = field.options.find((option) => option.label === "Rollout");

		await fields.applyValues(db, "CONTACT", record, { spec_plan: "Pilot" });

		await fields.update(field.id, {
			options: [{ id: rollout?.id, label: "Rollout" }],
		});

		const table = await fields.tableValuesFor("CONTACT", [record]);

		expect(table.get(record)?.spec_plan).toBe("Pilot");
	});
});

describe("a record update that fails", () => {
	it("leaves a contact's field values as they were", async () => {
		await fields.create({
			entity: "CONTACT",
			label: "Spec note",
			type: "TEXT",
			options: [],
			agentFilled: false,
			agentBrief: null,
			required: false,
			showOnSheet: true,
			showOnTable: false,
		});

		const contact = await db.contact.create({
			data: { firstName: "Ada", email: `ada@${domain}` },
			select: { id: true },
		});

		await rejectionOf(
			contacts.update(contact.id, {
				fields: { spec_unknown: "Reads the docs" },
			}),
		);

		expect(
			await db.fieldValue.count({ where: { contactId: contact.id } }),
		).toBe(0);
	});

	it("leaves a vehicle's field values as they were", async () => {
		await fields.create({
			entity: "VEHICLE",
			label: "Spec risk",
			type: "TEXT",
			options: [],
			agentFilled: false,
			agentBrief: null,
			required: false,
			showOnSheet: true,
			showOnTable: false,
		});

		const vehicle = await db.vehicle.create({
			data: {
				type: "CAR",
				make: "Toyota",
				model: "Corolla",
				plateNumber: `SPEC-${suffix}`,
			},
			select: { id: true },
		});

		await vehicles.update(vehicle.id, {
			fields: { spec_risk: "Champion left" },
		});

		expect(
			await db.fieldValue.count({ where: { vehicleId: vehicle.id } }),
		).toBe(1);
	});
});

describe("queueing a backfill", () => {
	it("keeps one entity's field apart from another's with the same key", async () => {
		const trigger = new AgentTriggerService(db);

		await trigger.fieldBackfill("CONTACT", "spec_website", "New field");
		await trigger.fieldBackfill("VEHICLE", "spec_website", "New field");
		await trigger.fieldBackfill("CONTACT", "spec_website", "Brief changed");

		const tasks = await db.agentTask.findMany({
			where: { kind: "field-backfill", reason: { contains: "spec_website" } },
			select: { reason: true },
		});

		expect(tasks.map((task) => task.reason).sort()).toEqual([
			"contact.spec_website: New field",
			"vehicle.spec_website: New field",
		]);
	});
});
