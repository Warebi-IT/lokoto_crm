import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { db } from "@crm/db";
import { runInTenant, runUnscoped } from "@crm/db/tenant";
import { ActivityStampService } from "../src/crm/activity-stamp.service";
import { ConversionService } from "../src/currency/conversion.service";
import { FieldsService } from "../src/fields/fields.service";
import { runAsRole } from "../src/permissions/actor";
import { presenceOf } from "../src/vehicles/presence";
import type { VehicleImagesService } from "../src/vehicles/vehicle-images.service";
import { VehiclesService } from "../src/vehicles/vehicles.service";

const suffix = process.env.TEST_RUN_ID ?? "presence-spec";
const agency = `${suffix}-agency`;
const other = `${suffix}-other`;
const userId = `${suffix}-user`;

const vehicles = new VehiclesService(
	db,
	new ActivityStampService(db),
	new ConversionService(db),
	new FieldsService(db, { fieldBackfill: async () => undefined } as never),
	{} as VehicleImagesService,
);

async function clean() {
	await runUnscoped(async () => {
		for (const id of [agency, other]) {
			await db.rentalContract.deleteMany({ where: { organizationId: id } });
			await db.vehicle.deleteMany({ where: { organizationId: id } });
			await db.contact.deleteMany({ where: { organizationId: id } });
		}
	});
	await db.organization.deleteMany({ where: { id: { in: [agency, other] } } });
	await db.user.deleteMany({ where: { id: userId } });
}

const ids: Record<string, string> = {};

beforeAll(async () => {
	await clean();
	for (const id of [agency, other]) {
		await db.organization.create({
			data: { id, name: id, slug: id, createdAt: new Date() },
		});
	}
	await db.user.create({
		data: { id: userId, name: "Gérant", email: `${suffix}@example.test` },
	});

	await runInTenant(agency, async () => {
		const contact = await db.contact.create({ data: { firstName: "Awa" } });
		const specs = [
			["libre", "AVAILABLE"],
			["reservee", "RESERVED"],
			["louee", "RENTED"],
			["entretien", "MAINTENANCE"],
			["hors", "OUT_OF_SERVICE"],
			["volee", "STOLEN"],
			["en-retard", "AVAILABLE"],
			["dehors", "AVAILABLE"],
		] as const;
		for (const [key, status] of specs) {
			const row = await db.vehicle.create({
				data: {
					type: "CAR",
					make: "Toyota",
					model: key,
					plateNumber: `${suffix}-${key}`,
					status,
				},
			});
			ids[key] = row.id;
		}
		const start = new Date(Date.now() - 3 * 86_400_000);
		for (const [key, status] of [
			["en-retard", "LATE"],
			["dehors", "ACTIVE"],
		] as const) {
			await db.rentalContract.create({
				data: {
					vehicleId: ids[key] as string,
					contactId: contact.id,
					ownerId: userId,
					status,
					startDate: start,
					endDate: new Date(
						Date.now() + (status === "LATE" ? -1 : 1) * 86_400_000,
					),
					pricePerDay: 20000,
					totalAmount: 60000,
					depositAmount: 0,
				},
			});
		}
	});

	await runInTenant(other, () =>
		db.vehicle.create({
			data: {
				type: "CAR",
				make: "Kia",
				model: "Picanto",
				plateNumber: `${suffix}-autre`,
			},
		}),
	);
});

afterAll(clean);

describe("vehicles on site", () => {
	it("never counts a rented, serviced, out of service or stolen vehicle as on site", () => {
		expect(presenceOf("AVAILABLE", false)).toBe("ON_SITE");
		expect(presenceOf("RESERVED", false)).toBe("ON_SITE");
		expect(presenceOf("AVAILABLE", true)).toBe("RENTED");
		expect(presenceOf("RENTED", false)).toBe("RENTED");
		expect(presenceOf("MAINTENANCE", false)).toBe("MAINTENANCE");
		expect(presenceOf("OUT_OF_SERVICE", false)).toBe("OUT_OF_SERVICE");
		expect(presenceOf("STOLEN", true)).toBe("STOLEN");
	});

	it("counts the agency's own fleet once, for the manager and the employee alike", async () => {
		for (const role of ["owner", "member"] as const) {
			const result = await runInTenant(agency, () =>
				runAsRole(role, () => vehicles.presence()),
			);
			expect(result.counts).toEqual({
				total: 8,
				onSite: 2,
				rented: 3,
				maintenance: 1,
				outOfService: 1,
				stolen: 1,
			});
			expect(result.byVehicle[ids.libre as string]).toBe("ON_SITE");
			expect(result.byVehicle[ids["en-retard"] as string]).toBe("RENTED");
			expect(result.byVehicle[ids.dehors as string]).toBe("RENTED");
			expect(Object.keys(result.byVehicle)).toHaveLength(8);
		}
	});
});
