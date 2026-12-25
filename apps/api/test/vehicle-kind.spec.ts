import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { db } from "@crm/db";
import { runInTenant, runUnscoped } from "@crm/db/tenant";
import { ActivityStampService } from "../src/crm/activity-stamp.service";
import { ConversionService } from "../src/currency/conversion.service";
import { FieldsService } from "../src/fields/fields.service";
import type { VehicleImagesService } from "../src/vehicles/vehicle-images.service";
import { vehicleCreateInput } from "../src/vehicles/vehicles.contracts";
import { VehiclesService } from "../src/vehicles/vehicles.service";

const suffix = process.env.TEST_RUN_ID ?? "vehicle-kind-spec";
const agency = `${suffix}-agency`;

const vehicles = new VehiclesService(
	db,
	new ActivityStampService(db),
	new ConversionService(db),
	new FieldsService(db, { fieldBackfill: async () => undefined } as never),
	{ requestImages: async () => undefined } as unknown as VehicleImagesService,
);

async function clean() {
	await runUnscoped(() =>
		db.vehicle.deleteMany({ where: { organizationId: agency } }),
	);
	await db.organization.deleteMany({ where: { id: agency } });
}

beforeAll(async () => {
	await clean();
	await db.organization.create({
		data: { id: agency, name: agency, slug: agency, createdAt: new Date() },
	});
});

afterAll(clean);

describe("car type at creation", () => {
	it("keeps the car type chosen in the form", async () => {
		const created = await runInTenant(agency, () =>
			vehicles.create(
				vehicleCreateInput.parse({
					type: "CAR",
					marketCategory: "PICKUP",
					fuelType: "DIESEL",
					seats: 5,
					make: "Toyota",
					model: "Hilux",
					plateNumber: `${suffix}-1`,
				}),
			),
		);
		const vehicle = await runInTenant(agency, () => vehicles.byId(created.id));
		expect(vehicle.marketCategory).toBe("PICKUP");
	});
});
