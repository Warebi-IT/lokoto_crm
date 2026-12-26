import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import {
	CLIENT_IP_HEADER,
	CLIENT_IP_SIGNATURE_HEADER,
	setClientIp,
	verifiedClientIp,
} from "@crm/auth/client-ip";
import { db } from "@crm/db";
import { runInTenant, runUnscoped } from "@crm/db/tenant";
import { HttpException, NotFoundException } from "@nestjs/common";
import type { AgentTriggerService } from "../src/agent/agent-trigger.service";
import { ActivityStampService } from "../src/crm/activity-stamp.service";
import { ConversionService } from "../src/currency/conversion.service";
import { FieldsService } from "../src/fields/fields.service";
import { NotificationService } from "../src/notifications/notification.service";
import { runAsRole } from "../src/permissions/actor";
import { publicRequestInput } from "../src/public-booking/public-booking.contracts";
import {
	PublicCatalogueService,
	resolveStay,
} from "../src/public-booking/public-catalogue.service";
import { RentalContractsService } from "../src/rental-contracts/rental-contracts.service";
import { rejectionOf } from "./rejection";

const suffix = process.env.TEST_RUN_ID ?? "public";
const orgA = `${suffix}-a`;
const orgB = `${suffix}-b`;
const managerA = `${suffix}-manager-a`;
const managerB = `${suffix}-manager-b`;
const users = [managerA, managerB];

const conversion = new ConversionService(db);
const notifications = new NotificationService(db);
const catalogue = new PublicCatalogueService(db, conversion, notifications);
const contracts = new RentalContractsService(
	db,
	new ActivityStampService(db),
	conversion,
	new FieldsService(db, {} as unknown as AgentTriggerService),
);

const onlyA = { agencyIds: [orgA], marketplace: false };
const market = { agencyIds: [orgA, orgB], marketplace: true };

const DAY = 24 * 60 * 60 * 1000;
const day = (offset: number) =>
	new Date(Date.now() + offset * DAY).toISOString().slice(0, 10);

const vehicles: Record<string, string> = {};
let serial = 0;

const nextPhone = () => {
	serial += 1;
	return `77${String(1_000_000 + serial)}`;
};

const nextAddress = () => `${suffix}-10.0.0.${serial}-${Math.random()}`;

const clear = async () => {
	const where = { organizationId: { in: [orgA, orgB] } };
	await runUnscoped(async () => {
		await db.activity.deleteMany({ where });
		await db.rentalContract.deleteMany({ where });
		await db.vehicle.deleteMany({ where });
		await db.vehicleCategory.deleteMany({ where });
		await db.contact.deleteMany({ where });
	});
	await db.rateLimit.deleteMany({ where: { key: { startsWith: "booking:" } } });
	await db.member.deleteMany({ where: { userId: { in: users } } });
	await db.organization.deleteMany({ where: { id: { in: [orgA, orgB] } } });
	await db.user.deleteMany({ where: { id: { in: users } } });
};

const addVehicle = async (
	agency: string,
	name: string,
	extra: {
		published?: boolean;
		status?: "AVAILABLE" | "MAINTENANCE";
		insurance?: Date;
	} = {},
) => {
	await runInTenant(agency, async () => {
		const category = await db.vehicleCategory.upsert({
			where: {
				organizationId_name: { organizationId: agency, name: "Berline" },
			},
			create: {
				name: "Berline",
				dailyRate: 30000,
				depositAmount: 100000,
				driverDailySupplement: 10000,
			},
			update: {},
			select: { id: true },
		});
		const { id } = await db.vehicle.create({
			data: {
				type: "CAR",
				make: name,
				model: "Public",
				plateNumber: `PLAQUE-${suffix}-${name}`,
				vin: `VIN-${suffix}-${name}`,
				categoryId: category.id,
				marketplacePublished: extra.published ?? true,
				status: extra.status ?? "AVAILABLE",
				insuranceExpiresAt: extra.insurance,
			},
			select: { id: true },
		});
		vehicles[name] = id;
	});
};

const input = (vehicle: string, overrides: Record<string, unknown> = {}) =>
	publicRequestInput.parse({
		slug: orgA,
		vehicleId: vehicles[vehicle],
		from: day(10),
		to: day(13),
		firstName: "Awa",
		lastName: "Diop",
		phone: nextPhone(),
		consent: true,
		...overrides,
	});

const send = (
	vehicle: string,
	overrides: Record<string, unknown> = {},
	address = nextAddress(),
) => catalogue.request(onlyA, orgA, input(vehicle, overrides), address);

const contractsOf = (vehicle: string) =>
	runInTenant(orgA, () =>
		db.rentalContract.findMany({
			where: { vehicleId: vehicles[vehicle] },
			select: {
				status: true,
				channel: true,
				trackingCode: true,
				totalAmount: true,
				depositAmount: true,
				contactId: true,
				organizationId: true,
			},
		}),
	);

const statusOf = async (promise: Promise<unknown>) =>
	((await rejectionOf(promise)) as HttpException).getStatus();

beforeAll(async () => {
	await clear();

	for (const id of [orgA, orgB]) {
		await db.organization.create({
			data: {
				id,
				name: id,
				slug: id,
				createdAt: new Date(),
				publicPageEnabled: true,
				verificationStatus: "VALIDEE",
				airportDeliveryFee: 5000,
				marketplaceVisible: id === orgA,
			},
		});
	}

	for (const [userId, organizationId] of [
		[managerA, orgA],
		[managerB, orgB],
	] as const) {
		await db.user.create({
			data: { id: userId, name: userId, email: `${userId}@example.test` },
		});
		await db.member.create({
			data: {
				id: `${userId}-member`,
				organizationId,
				userId,
				role: "owner",
				createdAt: new Date(),
			},
		});
	}

	for (const name of ["Amount", "Race", "Limit", "Phone", "Known", "Counter"]) {
		await addVehicle(orgA, name);
	}
	await addVehicle(orgA, "Hidden", { published: false });
	await addVehicle(orgA, "Garage", { status: "MAINTENANCE" });
	await addVehicle(orgA, "Uninsured", {
		insurance: new Date(Date.now() - 2 * DAY),
	});
	await addVehicle(orgB, "Other");
});

afterAll(clear);

describe("what the public sees", () => {
	it("lists only the bookable vehicles of the agency in the address", async () => {
		const rows = await catalogue.vehicles(onlyA, null);
		const names = rows.map((row) => row.make);

		expect(names).toContain("Amount");
		expect(names).toContain("Hidden");
		expect(names).not.toContain("Garage");
		expect(names).not.toContain("Uninsured");
		expect(names).not.toContain("Other");
	});

	it("returns public fields and nothing else", async () => {
		const stay = resolveStay(day(10), day(13));
		const detail = await catalogue.vehicle(onlyA, vehicles.Amount ?? "", stay);

		expect(Object.keys(detail.vehicle).sort()).toEqual([
			"category",
			"color",
			"currency",
			"dailyRateCents",
			"depositCents",
			"depositCurrency",
			"driverDailyCents",
			"estimateCents",
			"fuelType",
			"id",
			"make",
			"marketCategory",
			"model",
			"photoUrls",
			"seats",
			"type",
			"year",
		]);
		expect(JSON.stringify(detail)).not.toContain("PLAQUE-");
		expect(JSON.stringify(detail)).not.toContain("VIN-");
		expect(detail.vehicle.estimateCents).toBe(9_000_000);

		const agency = await catalogue.agencyBySlug(orgA);
		expect(Object.keys(agency.shown).sort()).toEqual([
			"address",
			"airportDeliveryFeeCents",
			"city",
			"district",
			"logo",
			"name",
			"openingHours",
			"phone",
			"slug",
		]);
	});

	it("leaves hidden agencies and unpublished vehicles out of the marketplace", async () => {
		const names = (await catalogue.vehicles(market, null)).map(
			(row) => row.make,
		);

		expect(names).toContain("Amount");
		expect(names).not.toContain("Hidden");
		expect(names).not.toContain("Other");
	});

	it("shows an agency page whatever its marketplace setting", async () => {
		const rows = await catalogue.vehicles(
			{ agencyIds: [orgB], marketplace: false },
			null,
		);

		expect(rows.map((row) => row.make)).toEqual(["Other"]);
	});

	it("has no page for an agency that did not turn it on", async () => {
		await db.organization.update({
			where: { id: orgB },
			data: { publicPageEnabled: false },
		});

		expect(await rejectionOf(catalogue.agencyBySlug(orgB))).toBeInstanceOf(
			NotFoundException,
		);
	});

	it("never reaches another agency's vehicle through this one", async () => {
		expect(
			await rejectionOf(catalogue.vehicle(onlyA, vehicles.Other ?? "", null)),
		).toBeInstanceOf(NotFoundException);
		expect(await rejectionOf(send("Other"))).toBeInstanceOf(NotFoundException);
		expect(await runInTenant(orgB, () => db.rentalContract.count())).toBe(0);
	});
});

describe("a request", () => {
	it("is a pending online booking priced like at the counter", async () => {
		const { trackingCode } = await send("Amount", {
			withDriver: true,
			pickupPlace: "AIRPORT",
			flightNumber: "HC301",
		});
		const [contract] = await contractsOf("Amount");

		expect(contract?.status).toBe("DRAFT");
		expect(contract?.channel).toBe("ONLINE");
		expect(contract?.organizationId).toBe(orgA);
		expect(contract?.trackingCode).toBe(trackingCode);
		expect(contract?.totalAmount.toNumber()).toBe(125_000);
		expect(contract?.depositAmount.toNumber()).toBe(100_000);
	});

	it("needs a flight number for the airport", async () => {
		const failure = await rejectionOf(send("Race", { pickupPlace: "AIRPORT" }));

		expect((failure as { ruleCode?: string }).ruleCode).toBe("VOL_MANQUANT");
	});

	it("keeps a deposit and airport fee in francs apart from a rate in euros", async () => {
		await addVehicle(orgA, "Euro");
		await runInTenant(orgA, () =>
			db.vehicle.update({
				where: { id: vehicles.Euro },
				data: { dailyRate: 100, currency: "EUR" },
			}),
		);
		const { vehicle } = await catalogue.vehicle(
			onlyA,
			vehicles.Euro ?? "",
			null,
		);

		expect(vehicle.currency).toBe("EUR");
		expect(vehicle.depositCurrency).toBe("XOF");
		expect(
			await statusOf(
				send("Euro", { pickupPlace: "AIRPORT", flightNumber: "HC301" }),
			),
		).toBe(400);
		expect(await contractsOf("Euro")).toHaveLength(0);
	});

	it("lets only one of two simultaneous requests through", async () => {
		const outcomes = await Promise.allSettled([send("Race"), send("Race")]);

		expect(
			outcomes.filter((outcome) => outcome.status === "fulfilled"),
		).toHaveLength(1);
		const [refused] = outcomes.flatMap((outcome) =>
			outcome.status === "rejected" ? [outcome.reason] : [],
		);
		expect(refused.ruleCode).toBe("VEHICULE_INDISPONIBLE");
		expect(await contractsOf("Race")).toHaveLength(1);
	});

	it("blocks the same vehicle at the counter", async () => {
		await send("Counter");
		const contact = await runInTenant(orgA, () =>
			db.contact.create({
				data: { firstName: "Comptoir" },
				select: { id: true },
			}),
		);
		const failure = await rejectionOf(
			runInTenant(orgA, () =>
				runAsRole("owner", () =>
					contracts.create({
						vehicleId: vehicles.Counter ?? "",
						contactId: contact.id,
						ownerId: managerA,
						startDate: day(11),
						endDate: day(12),
						pricePerDayCents: 3_000_000,
						depositAmountCents: 0,
						currency: "XOF",
					}),
				),
			),
		);

		expect((failure as { ruleCode?: string }).ruleCode).toBe(
			"VEHICULE_INDISPONIBLE",
		);
	});

	it("reuses the client found by phone without changing the record", async () => {
		const phone = nextPhone();
		const known = await runInTenant(orgA, () =>
			db.contact.create({
				data: {
					firstName: "Original",
					phone,
					phoneNormalized: `+221${phone}`,
				},
				select: { id: true },
			}),
		);

		await send("Known", { phone, firstName: "Usurpateur" });

		const [contract] = await contractsOf("Known");
		expect(contract?.contactId).toBe(known.id);
		const after = await runInTenant(orgA, () =>
			db.contact.findUnique({ where: { id: known.id } }),
		);
		expect(after?.firstName).toBe("Original");
	});

	it("refuses a client with three absences, without saying why", async () => {
		const phone = nextPhone();
		await runInTenant(orgA, () =>
			db.contact.create({
				data: {
					firstName: "Absent",
					phone,
					phoneNormalized: `+221${phone}`,
					noShowCount: 3,
				},
			}),
		);

		const failure = (await rejectionOf(
			send("Phone", { phone }),
		)) as HttpException;

		expect(failure.getStatus()).toBe(403);
		expect(failure.message).not.toContain("absence");
		expect(await contractsOf("Phone")).toHaveLength(0);
	});

	it("ignores a submission that fills the hidden field", async () => {
		await send("Phone", { company: "robot" });

		expect(await contractsOf("Phone")).toHaveLength(0);
	});
});

describe("limits", () => {
	const past = { from: day(10), to: day(10) };

	it("stops the sixth request from one address in an hour", async () => {
		const address = `${suffix}-one-address`;
		for (let attempt = 0; attempt < 5; attempt += 1) {
			await rejectionOf(send("Limit", past, address));
		}

		expect(await statusOf(send("Limit", past, address))).toBe(429);
	});

	it("stops the fourth request from one phone in an hour", async () => {
		const phone = nextPhone();
		for (let attempt = 0; attempt < 3; attempt += 1) {
			await rejectionOf(send("Limit", { ...past, phone }));
		}

		expect(await statusOf(send("Limit", { ...past, phone }))).toBe(429);
	});

	it("stops a new request once the agency has 20 waiting online", async () => {
		const crowded = new Proxy(db, {
			get(target, property, receiver) {
				if (property === "rentalContract") {
					return new Proxy(target.rentalContract, {
						get(model, key) {
							if (key === "count") return async () => 20;
							const value = Reflect.get(model, key);
							return typeof value === "function" ? value.bind(model) : value;
						},
					});
				}
				const value = Reflect.get(target, property, receiver);
				return typeof value === "function" ? value.bind(target) : value;
			},
		});
		const busy = new PublicCatalogueService(crowded, conversion, notifications);

		expect(
			await statusOf(
				busy.request(
					onlyA,
					orgA,
					input("Limit", { from: day(30), to: day(31), phone: nextPhone() }),
					nextAddress(),
				),
			),
		).toBe(429);
	});

	it("believes a client address only when the web server signed it", () => {
		const headers = new Headers({ [CLIENT_IP_HEADER]: "1.1.1.1" });
		setClientIp(headers, "203.0.113.7", "secret");

		expect(
			verifiedClientIp(
				headers.get(CLIENT_IP_HEADER),
				headers.get(CLIENT_IP_SIGNATURE_HEADER),
				"secret",
			),
		).toBe("203.0.113.7");
		expect(verifiedClientIp("1.1.1.1", "forged", "secret")).toBeNull();

		setClientIp(headers, null, "secret");
		expect(headers.get(CLIENT_IP_HEADER)).toBeNull();
	});

	it("sends no e-mail when none is configured", async () => {
		delete process.env.RESEND_API_KEY;

		expect(
			await notifications.bookingRequested({
				agencyId: orgA,
				vehicle: "Test",
				from: day(1),
				to: day(2),
			}),
		).toBe(false);
	});
});
