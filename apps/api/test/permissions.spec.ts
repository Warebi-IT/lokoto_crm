import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { db } from "@crm/db";
import { runInTenant, runUnscoped } from "@crm/db/tenant";
import { ForbiddenException } from "@nestjs/common";
import { AgentQueueService } from "../src/agent/agent-queue.service";
import type { AgentTriggerService } from "../src/agent/agent-trigger.service";
import type { ResearchKeyService } from "../src/agent/research-key.service";
import type { BackfillService } from "../src/backfill/backfill.service";
import { ContactsService } from "../src/contacts/contacts.service";
import { ActivityStampService } from "../src/crm/activity-stamp.service";
import { ConversionService } from "../src/currency/conversion.service";
import { DashboardService } from "../src/dashboard/dashboard.service";
import { FieldsService } from "../src/fields/fields.service";
import { InspectionsService } from "../src/inspections/inspections.service";
import { currentRole, runAsRole } from "../src/permissions/actor";
import { ProfitabilityService } from "../src/profitability/profitability.service";
import { RentalContractsService } from "../src/rental-contracts/rental-contracts.service";
import { SettingsService } from "../src/settings/settings.service";
import { AuthMiddleware } from "../src/trpc/middlewares/auth.middleware";
import { VehicleChargesService } from "../src/vehicle-charges/vehicle-charges.service";
import { VehicleImagesService } from "../src/vehicles/vehicle-images.service";
import { VehiclesService } from "../src/vehicles/vehicles.service";
import { rejectionOf } from "./rejection";

const suffix = process.env.TEST_RUN_ID ?? "permissions-spec";
const agency = `${suffix}-agency`;
const otherAgency = `${suffix}-other`;
const managerId = `${suffix}-manager`;
const employeeId = `${suffix}-employee`;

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
const charges = new VehicleChargesService(db, conversion);
const profitability = new ProfitabilityService(db, conversion);
const dashboard = new DashboardService(db, conversion);
const settings = new SettingsService(
	db,
	{} as ResearchKeyService,
	{} as BackfillService,
);

const asManager = <T>(fn: () => Promise<T>) =>
	runInTenant(agency, () => runAsRole("owner", fn));
const asEmployee = <T>(fn: () => Promise<T>) =>
	runInTenant(agency, () => runAsRole("member", fn));

async function refused(fn: () => Promise<unknown>): Promise<void> {
	const error = await rejectionOf(asEmployee(fn));

	expect(error).toBeInstanceOf(ForbiddenException);
	expect((error as ForbiddenException).getStatus()).toBe(403);
}

let sequence = 0;

function newVehicle(dailyRateCents: number | null = 3_000_000) {
	sequence += 1;

	return vehicles.create({
		type: "CAR",
		fuelType: "GASOLINE",
		seats: 5,
		make: "Perm",
		model: "Test",
		plateNumber: `PERM-${suffix}-${sequence}`,
		dailyRateCents,
		currency: "XOF",
	});
}

function newClient() {
	sequence += 1;

	return contacts.create({
		firstName: "Perm",
		email: `client-${sequence}@${suffix}.test`,
	});
}

function booking(vehicleId: string, contactId: string) {
	sequence += 1;
	const start = Date.now() + sequence * 10 * 86_400_000;

	return {
		vehicleId,
		contactId,
		ownerId: employeeId,
		startDate: new Date(start).toISOString(),
		endDate: new Date(start + 2 * 86_400_000).toISOString(),
		pricePerDayCents: 3_000_000,
		depositAmountCents: 10_000_000,
	};
}

async function closedContract(): Promise<string> {
	const vehicle = await newVehicle();
	const client = await newClient();
	const contract = await contracts.create(booking(vehicle.id, client.id));
	await db.rentalContract.update({
		where: { id: contract.id },
		data: { status: "COMPLETED" },
	});

	return contract.id;
}

async function clean() {
	const organizationId = { in: [agency, otherAgency] };

	await runUnscoped(async () => {
		await db.rentalContract.deleteMany({ where: { organizationId } });
		await db.vehicle.deleteMany({ where: { organizationId } });
		await db.contact.deleteMany({ where: { organizationId } });
		await db.suppressedContact.deleteMany({ where: { organizationId } });
	});
	await db.member.deleteMany({ where: { organizationId } });
	await db.organization.deleteMany({ where: { id: organizationId } });
	await db.user.deleteMany({
		where: { id: { in: [managerId, employeeId] } },
	});
}

beforeAll(async () => {
	await clean();

	for (const id of [agency, otherAgency]) {
		await db.organization.create({
			data: { id, name: id, slug: id, createdAt: new Date() },
		});
	}

	for (const [id, role] of [
		[managerId, "owner"],
		[employeeId, "member"],
	] as const) {
		await db.user.create({
			data: { id, name: id, email: `${id}@example.test` },
		});
		await db.member.create({
			data: {
				id: `${id}-member`,
				organizationId: agency,
				userId: id,
				role,
				createdAt: new Date(),
			},
		});
	}

	await db.member.create({
		data: {
			id: `${suffix}-elsewhere`,
			organizationId: otherAgency,
			userId: employeeId,
			role: "owner",
			createdAt: new Date(Date.now() + 1000),
		},
	});
});

afterAll(clean);

describe("an employee is refused", () => {
	it("creating, editing or deleting a vehicle", async () => {
		const vehicle = await asManager(() => newVehicle());

		await refused(() => newVehicle());
		await refused(() => vehicles.update(vehicle.id, { color: "red" }));
		await refused(() => vehicles.delete(vehicle.id));
		await refused(() => vehicles.bulkDelete([vehicle.id]));
		await refused(() =>
			vehicles.bulkSetStatus({ ids: [vehicle.id], status: "AVAILABLE" }),
		);
		await refused(() => vehicles.clearFinancing(vehicle.id));
		await refused(() =>
			charges.create({
				vehicleId: vehicle.id,
				label: "Assurance",
				amountCents: 100_00,
				frequency: "ONE_TIME",
				startDate: "2026-01-01",
			}),
		);
	});

	it("changing a tariff", async () => {
		const vehicle = await asManager(() => newVehicle());
		const client = await asManager(newClient);
		const contract = await asEmployee(() =>
			contracts.create(booking(vehicle.id, client.id)),
		);

		await refused(() => vehicles.update(vehicle.id, { dailyRateCents: 1_00 }));
		await refused(() =>
			contracts.update(contract.id, { pricePerDayCents: 1_00 }),
		);
		await refused(() =>
			contracts.create({
				...booking(vehicle.id, client.id),
				pricePerDayCents: 1_00,
			}),
		);
		await refused(() =>
			contracts.create({
				...booking(vehicle.id, client.id),
				extraMileageFeePerKmCents: 1_00,
			}),
		);
	});

	it("deleting a contract or a client", async () => {
		const id = await asManager(closedContract);
		const client = await asManager(newClient);

		await refused(() => contracts.delete(id));
		await refused(() => contracts.bulkDelete([id]));
		await refused(() => contacts.delete(client.id));
		await refused(() => contacts.bulkDelete([client.id]));
	});

	it("reading the agency's figures or changing its settings", async () => {
		await refused(() => profitability.summary());
		await refused(() => profitability.topVehicles());
		await refused(() => profitability.topClients());
		await refused(() => profitability.bySegment());
		await refused(() => settings.setResearchKey("key"));

		const summary = await asEmployee(() =>
			dashboard.summary(employeeId, { scope: "everyone" }),
		);

		expect(summary.figuresHidden).toBe(true);
		expect(summary.fleet.totalCents).toBe(0);
		expect(summary.today.paymentsCents).toBe(0);
		expect(summary.dueBackThisMonth.valueCents).toBe(0);
	});
});

describe("a closed contract stays closed", () => {
	it("for the employee and the manager alike", async () => {
		const id = await asManager(closedContract);

		for (const as of [asEmployee, asManager]) {
			const calls = [
				() =>
					contracts.setStatus(
						{ id, status: "CANCELLED", cancelledReason: "Erreur" },
						managerId,
					),
				() =>
					contracts.recordPickup({
						id,
						mileageAtPickup: 10,
						fuelLevelAtPickup: "FULL",
					}),
				() =>
					inspections.create(
						{
							rentalContractId: id,
							type: "CHECK_IN",
							odometer: 10,
							fuelLevel: "FULL",
						},
						employeeId,
					),
			];

			for (const call of calls) {
				await rejectionOf(as<unknown>(call));
			}
		}

		expect(
			await asManager(() =>
				db.vehicleInspection.count({ where: { rentalContractId: id } }),
			),
		).toBe(0);
	});
});

describe("an employee still works the counter", () => {
	it("books at the vehicle's tariff and puts a vehicle into maintenance", async () => {
		const vehicle = await asManager(() => newVehicle());
		const client = await asEmployee(newClient);
		const contract = await asEmployee(() =>
			contracts.create(booking(vehicle.id, client.id)),
		);
		const stored = await asManager(() =>
			db.rentalContract.findUniqueOrThrow({
				where: { id: contract.id },
				select: { pricePerDay: true, currency: true },
			}),
		);

		expect(stored.pricePerDay.toNumber()).toBe(30_000);
		expect(stored.currency).toBe("XOF");

		await asEmployee(() =>
			vehicles.update(vehicle.id, { status: "MAINTENANCE" }),
		);
		await asEmployee(() =>
			vehicles.update(vehicle.id, { status: "AVAILABLE" }),
		);
	});
});

describe("a manager is allowed", () => {
	it("every action an employee is refused", async () => {
		await asManager(async () => {
			const vehicle = await newVehicle();
			await vehicles.update(vehicle.id, { dailyRateCents: 2_000_000 });
			const id = await closedContract();
			await contracts.delete(id);
			const client = await newClient();
			await contacts.delete(client.id);
			await vehicles.delete(vehicle.id);
			await profitability.summary();
			const summary = await dashboard.summary(managerId, { scope: "everyone" });
			expect(summary.figuresHidden).toBe(false);
		});
	});
});

describe("the request carries the role held in the active agency", () => {
	const roleIn = async (activeOrganizationId: string) => {
		let seen: string | null = null;
		await new AuthMiddleware().use({
			ctx: {
				session: {
					user: { id: employeeId },
					session: { activeOrganizationId },
				},
			},
			next: async () => {
				seen = currentRole();
				return { ok: true };
			},
		} as never);

		return seen as string | null;
	};

	it("is an employee in one agency and a manager in another", async () => {
		expect(await roleIn(agency)).toBe("member");
		expect(await roleIn(otherAgency)).toBe("owner");
	});
});
