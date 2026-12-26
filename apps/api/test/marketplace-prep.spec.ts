import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { db } from "@crm/db";
import { runInTenant, runUnscoped } from "@crm/db/tenant";
import { ForbiddenException, NotFoundException } from "@nestjs/common";
import type { AgentTriggerService } from "../src/agent/agent-trigger.service";
import { ActivityStampService } from "../src/crm/activity-stamp.service";
import { ConversionService } from "../src/currency/conversion.service";
import { FieldsService } from "../src/fields/fields.service";
import { runAsRole } from "../src/permissions/actor";
import { rentalContractCreateInput } from "../src/rental-contracts/rental-contracts.contracts";
import { VehicleImagesService } from "../src/vehicles/vehicle-images.service";
import { VehiclesService } from "../src/vehicles/vehicles.service";
import { WorkspaceService } from "../src/workspace/workspace.service";
import { rejectionOf } from "./rejection";

const suffix = process.env.TEST_RUN_ID ?? "marketplace-prep";
const orgA = `${suffix}-a`;
const orgB = `${suffix}-b`;
const managerA = `${suffix}-manager-a`;
const employeeA = `${suffix}-employee-a`;
const managerB = `${suffix}-manager-b`;
const users = [managerA, employeeA, managerB];

const agent = {} as AgentTriggerService;
const vehicles = new VehiclesService(
	db,
	new ActivityStampService(db),
	new ConversionService(db),
	new FieldsService(db, agent),
	new VehicleImagesService(db),
);
const workspace = new WorkspaceService(db, agent);

const asManagerA = <T>(fn: () => Promise<T>) =>
	runInTenant(orgA, () => runAsRole("owner", fn));
const asEmployeeA = <T>(fn: () => Promise<T>) =>
	runInTenant(orgA, () => runAsRole("member", fn));
const asManagerB = <T>(fn: () => Promise<T>) =>
	runInTenant(orgB, () => runAsRole("owner", fn));

let vehicleId = "";

const clear = async () => {
	await runUnscoped(async () => {
		await db.vehicle.deleteMany({
			where: { organizationId: { in: [orgA, orgB] } },
		});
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
				verificationStatus: "VALIDEE",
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

	vehicleId = (
		await asManagerA(() =>
			vehicles.create({
				type: "CAR",
				fuelType: "GASOLINE",
				seats: 5,
				make: "Market",
				model: "Test",
				plateNumber: `MKT-${suffix}`,
				currency: "XOF",
			}),
		)
	).id;
});

afterAll(clear);

describe("marketplace preparation", () => {
	it("starts hidden and unpublished", async () => {
		const agency = await asManagerA(() => workspace.get(managerA));
		const vehicle = await asManagerA(() => vehicles.byId(vehicleId));

		expect(agency.marketplaceVisible).toBe(false);
		expect(vehicle.marketplacePublished).toBe(false);
		expect(vehicle.marketCategory).toBeNull();
	});

	it("refuses an employee", async () => {
		const calls: (() => Promise<unknown>)[] = [
			() => workspace.updateProfile(employeeA, { marketplaceVisible: true }),
			() => vehicles.update(vehicleId, { marketplacePublished: true }),
			() => vehicles.update(vehicleId, { marketCategory: "SUV" }),
		];

		for (const call of calls) {
			expect(await rejectionOf(asEmployeeA(call))).toBeInstanceOf(
				ForbiddenException,
			);
		}
	});

	it("lets the manager set the agency's details", async () => {
		const agency = await asManagerA(() =>
			workspace.updateProfile(managerA, {
				city: " Dakar ",
				district: "Almadies",
				address: "Route de Ngor",
				phone: "+221 33 800 00 00",
				marketplaceVisible: true,
			}),
		);

		expect(agency.city).toBe("Dakar");
		expect(agency.marketplaceVisible).toBe(true);

		const partial = await asManagerA(() =>
			workspace.updateProfile(managerA, { district: "" }),
		);

		expect(partial.district).toBeNull();
		expect(partial.city).toBe("Dakar");
	});

	it("never lets one agency touch another's", async () => {
		await asManagerB(() =>
			workspace.updateProfile(managerB, {
				city: "Thiès",
				marketplaceVisible: false,
			}),
		);
		const agencyA = await asManagerA(() => workspace.get(managerA));

		expect(agencyA.city).toBe("Dakar");
		expect(agencyA.marketplaceVisible).toBe(true);

		const error = await rejectionOf(
			asManagerB(() =>
				vehicles.update(vehicleId, { marketplacePublished: true }),
			),
		);
		const vehicle = await asManagerA(() => vehicles.byId(vehicleId));

		expect(error).toBeInstanceOf(NotFoundException);
		expect(vehicle.marketplacePublished).toBe(false);
	});

	it("publishes a vehicle for its own manager", async () => {
		await asManagerA(() =>
			vehicles.update(vehicleId, {
				marketCategory: "SUV",
				marketplacePublished: true,
			}),
		);
		const vehicle = await asManagerA(() => vehicles.byId(vehicleId));

		expect(vehicle.marketCategory).toBe("SUV");
		expect(vehicle.marketplacePublished).toBe(true);
	});

	it("keeps the marketplace channel unused", () => {
		const parsed =
			rentalContractCreateInput.shape.channel.safeParse("MARKETPLACE");

		expect(parsed.success).toBe(false);
	});
});
