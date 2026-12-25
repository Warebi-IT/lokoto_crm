import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { db } from "@crm/db";
import { runInTenant, runUnscoped } from "@crm/db/tenant";
import { ActivitiesService } from "../src/activities/activities.service";
import { AgentQueueService } from "../src/agent/agent-queue.service";
import type { AgentTriggerService } from "../src/agent/agent-trigger.service";
import { ContactsService } from "../src/contacts/contacts.service";
import { ActivityStampService } from "../src/crm/activity-stamp.service";
import { requireOwner } from "../src/crm/bulk";
import { ConversionService } from "../src/currency/conversion.service";
import { FieldsService } from "../src/fields/fields.service";
import { IncidentsService } from "../src/incidents/incidents.service";
import { InspectionsService } from "../src/inspections/inspections.service";
import { InvoicesService } from "../src/invoices/invoices.service";
import { MaintenanceService } from "../src/maintenance/maintenance.service";
import { PaymentsService } from "../src/payments/payments.service";
import { runAsRole } from "../src/permissions/actor";
import { RentalContractsService } from "../src/rental-contracts/rental-contracts.service";
import { UsersService } from "../src/users/users.service";
import { VehicleChargesService } from "../src/vehicle-charges/vehicle-charges.service";
import { VehicleImagesService } from "../src/vehicles/vehicle-images.service";
import { VehiclesService } from "../src/vehicles/vehicles.service";
import { rejectionOf } from "./rejection";

const suffix = process.env.TEST_RUN_ID ?? "isolation-links";
const orgA = `${suffix}-a`;
const orgB = `${suffix}-b`;
const userA = `${suffix}-user-a`;
const userB = `${suffix}-user-b`;

const agent = {
	contactCreated: async () => undefined,
} as unknown as AgentTriggerService;
const stamp = new ActivityStampService(db);
const conversion = new ConversionService(db);
const fields = new FieldsService(db, agent);
const contacts = new ContactsService(
	db,
	agent,
	new AgentQueueService(db),
	stamp,
	fields,
);
const vehicles = new VehiclesService(
	db,
	stamp,
	conversion,
	fields,
	new VehicleImagesService(db),
);
const contracts = new RentalContractsService(db, stamp, conversion, fields);
const inspections = new InspectionsService(db, contracts);
const payments = new PaymentsService(db, conversion);
const incidents = new IncidentsService(db);
const maintenance = new MaintenanceService(db);
const charges = new VehicleChargesService(db, conversion);
const activities = new ActivitiesService(db, stamp);
const users = new UsersService(db);
const invoices = new InvoicesService(db);

const asB = <T>(fn: () => Promise<T>) =>
	runInTenant(orgB, () => runAsRole("owner", fn));

const ids = {
	contact: "",
	ownContact: "",
	vehicle: "",
	ownVehicle: "",
	contract: "",
	incident: "",
	annotation: "",
	document: "",
	fact: "",
};

const refused = (fn: () => Promise<unknown>) => rejectionOf(asB(fn));

const clear = async () => {
	await runUnscoped(async () => {
		const where = { organizationId: { in: [orgA, orgB] } };
		await db.activity.deleteMany({ where });
		await db.payment.deleteMany({ where });
		await db.incident.deleteMany({ where });
		await db.rentalContract.deleteMany({ where });
		await db.vehicle.deleteMany({ where });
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

	await runInTenant(orgA, async () => {
		const contact = await db.contact.create({ data: { firstName: "A" } });
		const vehicle = await db.vehicle.create({
			data: {
				type: "CAR",
				make: "Iso",
				model: "A",
				plateNumber: `${suffix}-A`,
			},
		});
		const contract = await db.rentalContract.create({
			data: {
				vehicleId: vehicle.id,
				contactId: contact.id,
				startDate: new Date("2027-01-01"),
				endDate: new Date("2027-01-03"),
				totalAmount: 100,
				pricePerDay: 50,
				depositAmount: 0,
				ownerId: userA,
				currency: "XOF",
				drivers: { create: { contactId: contact.id, role: "PRIMARY" } },
			},
		});
		const incident = await db.incident.create({
			data: {
				vehicleId: vehicle.id,
				type: "ACCIDENT",
				description: "A",
				reportedById: userA,
				damageAnnotations: {
					create: {
						view: "FRONT",
						type: "SCRATCH",
						severity: "MINOR",
						x: 1,
						y: 1,
					},
				},
			},
			select: { id: true, damageAnnotations: { select: { id: true } } },
		});
		const document = await db.contactDocument.create({
			data: {
				contactId: contact.id,
				type: "OTHER",
				url: "https://example.test/a.pdf",
			},
		});
		const fact = await db.contactFact.create({
			data: {
				contactId: contact.id,
				field: "title",
				value: "A",
				score: 1,
				band: "VERIFIED",
				evidence: [],
				method: "test",
			},
		});

		ids.contact = contact.id;
		ids.vehicle = vehicle.id;
		ids.contract = contract.id;
		ids.incident = incident.id;
		ids.annotation = incident.damageAnnotations[0]?.id ?? "";
		ids.document = document.id;
		ids.fact = fact.id;
	});

	await runInTenant(orgB, async () => {
		const contact = await db.contact.create({ data: { firstName: "B" } });
		const vehicle = await db.vehicle.create({
			data: {
				type: "CAR",
				make: "Iso",
				model: "B",
				plateNumber: `${suffix}-B`,
			},
		});
		ids.ownContact = contact.id;
		ids.ownVehicle = vehicle.id;
	});
});

afterAll(clear);

describe("one agency acting with another agency's ids", () => {
	it("cannot book its own vehicle for the other agency's client", async () => {
		await refused(() =>
			contracts.create({
				vehicleId: ids.ownVehicle,
				contactId: ids.contact,
				ownerId: userB,
				startDate: "2027-02-01T00:00:00.000Z",
				endDate: "2027-02-03T00:00:00.000Z",
				pricePerDayCents: 100_000,
				depositAmountCents: 0,
				currency: "XOF",
			}),
		);

		expect(await asB(() => db.rentalContract.count({ where: {} }))).toBe(0);
	});

	it("cannot name somebody from another agency as owner", async () => {
		await refused(() => requireOwner(db, userA));
		await asB(() => requireOwner(db, userB));
	});

	it("only lists its own people", async () => {
		const list = await asB(() => users.list());

		expect(list.map((user) => user.id)).toEqual([userB]);
	});

	it("cannot add, change or remove a driver on the other contract", async () => {
		const contractId = ids.contract;

		await refused(() =>
			contracts.attachDriver({ contractId, contactId: ids.ownContact }),
		);
		await refused(() =>
			contracts.setDriverRole({
				contractId,
				contactId: ids.contact,
				role: "ADDITIONAL",
			}),
		);
		await refused(() =>
			contracts.detachDriver({ contractId, contactId: ids.contact }),
		);

		const drivers = await db.rentalContractDriver.findMany({
			where: { contractId },
		});
		expect(drivers.map((row) => [row.contactId, row.role])).toEqual([
			[ids.contact, "PRIMARY"],
		]);
	});

	it("cannot record a payment or an inspection on the other contract", async () => {
		const rentalContractId = ids.contract;

		await refused(() =>
			payments.create(
				{
					rentalContractId,
					type: "RENTAL_FEE",
					method: "CASH",
					amountCents: 100_000,
					currency: "XOF",
				},
				userB,
			),
		);
		await refused(() =>
			inspections.create(
				{
					rentalContractId,
					type: "CHECK_OUT",
					odometer: 10,
					fuelLevel: "FULL",
				},
				userB,
			),
		);

		await runUnscoped(async () => {
			expect(await db.payment.count({ where: { rentalContractId } })).toBe(0);
			expect(
				await db.vehicleInspection.count({ where: { rentalContractId } }),
			).toBe(0);
		});
	});

	it("cannot attach anything to the other vehicle", async () => {
		const vehicleId = ids.vehicle;

		await refused(() =>
			maintenance.create({ vehicleId, type: "REPAIR", description: "B" }),
		);
		await refused(() =>
			charges.create({
				vehicleId,
				label: "B",
				amountCents: 100_000,
				currency: "XOF",
				frequency: "MONTHLY",
				startDate: "2027-01-01T00:00:00.000Z",
			}),
		);
		await refused(() =>
			vehicles.setFinancing({
				vehicleId,
				type: "LOAN",
				monthlyPaymentCents: 100_000,
				startDate: "2027-01-01T00:00:00.000Z",
				currency: "XOF",
			}),
		);
		await refused(() =>
			incidents.create(
				{ vehicleId, type: "ACCIDENT", description: "B" },
				userB,
			),
		);
		await refused(() =>
			activities.create({ type: "NOTE", body: "B", vehicleId }, userB),
		);

		await runUnscoped(async () => {
			const where = { vehicleId };
			expect(await db.maintenanceRecord.count({ where })).toBe(0);
			expect(await db.vehicleCharge.count({ where })).toBe(0);
			expect(await db.vehicleFinancing.count({ where })).toBe(0);
			expect(await db.incident.count({ where })).toBe(1);
			expect(await db.activity.count({ where })).toBe(0);
		});
	});

	it("cannot touch the other agency's damage notes, documents or suggestions", async () => {
		const damage = {
			view: "REAR" as const,
			type: "DENT" as const,
			severity: "SEVERE" as const,
			x: 2,
			y: 2,
		};

		await refused(() =>
			incidents.createDamageAnnotation({
				...damage,
				incidentId: ids.incident,
			}),
		);
		await refused(() =>
			incidents.updateDamageAnnotation(ids.annotation, damage),
		);
		await refused(() => incidents.deleteDamageAnnotation(ids.annotation));
		await refused(() => contacts.deleteDocument(ids.contact, ids.document));
		await refused(() =>
			contacts.decideFact({ factId: ids.fact, decision: "dismiss" }, userB),
		);

		const annotations = await db.incidentDamageAnnotation.findMany({
			where: { incidentId: ids.incident },
		});
		expect(annotations.map((row) => row.view)).toEqual(["FRONT"]);
		expect(
			await runUnscoped(() =>
				db.contactDocument.count({ where: { id: ids.document } }),
			),
		).toBe(1);
		expect(
			(await db.contactFact.findUniqueOrThrow({ where: { id: ids.fact } }))
				.status,
		).toBe("PROPOSED");
	});
});

describe("contact situations", () => {
	it("leave out another organization’s contracts", async () => {
		const own = await runInTenant(orgA, () =>
			runAsRole("owner", () => contacts.situations([ids.contact])),
		);
		const foreign = await asB(() => contacts.situations([ids.contact]));

		expect(own.map((row) => row.contactId)).toEqual([ids.contact]);
		expect(foreign).toEqual([]);
	});
});

describe("contract balances", () => {
	it("leave out another organization’s contract", async () => {
		const own = await runInTenant(orgA, () =>
			runAsRole("owner", () => invoices.balances([ids.contract])),
		);
		const foreign = await asB(() => invoices.balances([ids.contract]));

		expect(Object.keys(own)).toEqual([ids.contract]);
		expect(own[ids.contract]?.dueCents).toBeGreaterThan(0);
		expect(foreign).toEqual({});
	});
});
