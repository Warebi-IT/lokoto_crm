import { afterAll, afterEach, beforeAll, describe, expect, it } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { db } from "@crm/db";
import { runInTenant, runUnscoped } from "@crm/db/tenant";
import {
	ConflictException,
	ForbiddenException,
	HttpException,
	NotFoundException,
} from "@nestjs/common";
import type { AgentTriggerService } from "../src/agent/agent-trigger.service";
import { ConversionService } from "../src/currency/conversion.service";
import { NotificationService } from "../src/notifications/notification.service";
import { runAsRole } from "../src/permissions/actor";
import { PublicCatalogueService } from "../src/public-booking/public-catalogue.service";
import {
	agencyForVerification,
	decideVerification,
} from "../src/workspace/agency-verification";
import { memberListInput } from "../src/workspace/workspace.contracts";
import { WorkspaceService } from "../src/workspace/workspace.service";
import { WorkspaceCreationService } from "../src/workspace/workspace-creation.service";
import { rejectionOf } from "./rejection";

const suffix = process.env.TEST_RUN_ID ?? "workspace-creation";
const allowed = `${suffix}-allowed`;
const twin = `${suffix}-twin`;
const invitee = `${suffix}-invitee`;
const stranger = `${suffix}-stranger`;
const neighbour = `${suffix}-neighbour`;
const users = [allowed, twin, invitee, stranger, neighbour];
const email = (id: string) => `${id}@example.test`;
const neighbourOrg = `${suffix}-neighbour-org`;
const inviterOrg = `${suffix}-inviter-org`;

const creation = new WorkspaceCreationService(db);
const workspace = new WorkspaceService(db, {} as AgentTriggerService);
const catalogue = new PublicCatalogueService(
	db,
	new ConversionService(db),
	new NotificationService(db),
);

const savedEnv = {
	ALLOWED_SIGN_IN: process.env.ALLOWED_SIGN_IN,
	SIGN_UP_OPEN: process.env.SIGN_UP_OPEN,
};

let ipSerial = 0;
const nextIp = () => `${suffix}-198.51.100.${++ipSerial}-${Math.random()}`;

const input = (name: string) => ({
	name,
	city: "Dakar",
	phone: "77 123 45 67",
	termsAccepted: true as const,
});

const userOf = (id: string) => ({ id, email: email(id), name: id });

const orgsOf = async (ids: string[]) =>
	(
		await db.member.findMany({
			where: { userId: { in: ids } },
			select: { organizationId: true },
		})
	).map((row) => row.organizationId);

const clear = async () => {
	const orgs = [
		...new Set([...(await orgsOf(users)), neighbourOrg, inviterOrg]),
	];
	await runUnscoped(async () => {
		await db.rentalContract.deleteMany({
			where: { organizationId: { in: orgs } },
		});
		await db.vehicle.deleteMany({ where: { organizationId: { in: orgs } } });
		await db.contact.deleteMany({ where: { organizationId: { in: orgs } } });
	});
	await db.invitation.deleteMany({ where: { organizationId: { in: orgs } } });
	await db.member.deleteMany({ where: { organizationId: { in: orgs } } });
	await db.session.deleteMany({ where: { userId: { in: users } } });
	await db.organization.deleteMany({ where: { id: { in: orgs } } });
	await db.user.deleteMany({ where: { id: { in: users } } });
};

const ownOrganization = async (userId: string) => {
	const [id] = await orgsOf([userId]);
	if (!id) throw new Error(`${userId} has no organization`);
	return db.organization.findUniqueOrThrow({ where: { id } });
};

const asOwner = <T>(organizationId: string, fn: () => Promise<T>) =>
	runInTenant(organizationId, () => runAsRole("owner", fn));

const removeOwnOrganization = async (userId: string) => {
	const orgs = await orgsOf([userId]);
	await db.member.deleteMany({ where: { organizationId: { in: orgs } } });
	await db.organization.deleteMany({ where: { id: { in: orgs } } });
};

beforeAll(async () => {
	await clear();
	for (const id of users) {
		await db.user.create({
			data: { id, name: id, email: email(id), emailVerified: true },
		});
	}

	await db.organization.create({
		data: {
			id: inviterOrg,
			name: inviterOrg,
			slug: inviterOrg,
			createdAt: new Date(),
		},
	});
	await db.invitation.create({
		data: {
			id: `${suffix}-invitation`,
			organizationId: inviterOrg,
			email: email(invitee),
			role: "member",
			status: "pending",
			expiresAt: new Date(Date.now() + 86_400_000),
			inviterId: neighbour,
			createdAt: new Date(),
		},
	});

	await db.organization.create({
		data: {
			id: neighbourOrg,
			name: neighbourOrg,
			slug: neighbourOrg,
			createdAt: new Date(),
			publicPageEnabled: true,
			verificationStatus: "VALIDEE",
		},
	});
	await db.member.create({
		data: {
			id: `${neighbour}-member`,
			organizationId: neighbourOrg,
			userId: neighbour,
			role: "owner",
			createdAt: new Date(),
		},
	});
	await runInTenant(neighbourOrg, async () => {
		const vehicle = await db.vehicle.create({
			data: {
				type: "CAR",
				make: "Neighbour",
				model: "Car",
				plateNumber: `NB-${suffix}`.slice(0, 20),
			},
		});
		const contact = await db.contact.create({
			data: { firstName: "Neighbour", email: `client.${suffix}@example.test` },
		});
		const contract = await db.rentalContract.create({
			data: {
				vehicleId: vehicle.id,
				contactId: contact.id,
				ownerId: neighbour,
				startDate: new Date(),
				endDate: new Date(Date.now() + 86_400_000),
				pricePerDay: 20_000,
				totalAmount: 20_000,
				depositAmount: 100_000,
			},
		});
		await db.payment.create({
			data: {
				rentalContractId: contract.id,
				type: "RENTAL_FEE",
				amount: 20_000,
				method: "CASH",
				recordedById: neighbour,
			},
		});
	});
});

afterEach(() => {
	for (const [key, value] of Object.entries(savedEnv)) {
		if (value === undefined) delete process.env[key];
		else process.env[key] = value;
	}
});

afterAll(clear);

describe("who may create a company", () => {
	it("refuses an unknown address while sign-up is closed", async () => {
		process.env.SIGN_UP_OPEN = "false";
		process.env.ALLOWED_SIGN_IN = "pilot.example";

		const error = await rejectionOf(
			creation.create(userOf(stranger), input("Inconnu Auto"), nextIp()),
		);

		expect(error).toBeInstanceOf(ForbiddenException);
		expect(await orgsOf([stranger])).toEqual([]);
	});

	it("refuses an invited address that is not on the allow list", async () => {
		process.env.SIGN_UP_OPEN = "false";
		process.env.ALLOWED_SIGN_IN = "pilot.example";

		const error = await rejectionOf(
			creation.create(userOf(invitee), input("Invitée Auto"), nextIp()),
		);

		expect(error).toBeInstanceOf(ForbiddenException);
		expect(await orgsOf([invitee])).toEqual([]);
	});

	it("lets an address of the allow list create its company", async () => {
		process.env.SIGN_UP_OPEN = "false";
		process.env.ALLOWED_SIGN_IN = email(allowed);

		const created = await creation.create(
			userOf(allowed),
			input("Pilote Auto"),
			nextIp(),
		);
		const org = await ownOrganization(allowed);

		expect(created.id).toBe(org.id);
		expect(org.id).not.toBe("default");
		expect(org.slug).toBe("pilote-auto");
		expect(org.verificationStatus).toBe("NON_DEMANDEE");
		expect(org.termsAcceptedById).toBe(allowed);
		expect(Number(org.vatRate)).toBe(18);
		const owner = await db.member.findFirstOrThrow({
			where: { organizationId: org.id, userId: allowed },
		});
		expect(owner.role).toBe("owner");
		expect(owner.agentEnabled).toBe(false);
		expect(
			await runUnscoped(() =>
				db.auditLog.count({
					where: { organizationId: org.id, action: "ORGANIZATION_CREATED" },
				}),
			),
		).toBe(1);
		expect(
			await runUnscoped(() =>
				db.agentTask.count({ where: { organizationId: org.id } }),
			),
		).toBe(0);
	});

	it("refuses a second company to someone who already has one", async () => {
		process.env.ALLOWED_SIGN_IN = email(allowed);

		const error = await rejectionOf(
			creation.create(userOf(allowed), input("Deuxième Auto"), nextIp()),
		);

		expect(error).toBeInstanceOf(ConflictException);
		expect(await orgsOf([allowed])).toHaveLength(1);
	});

	it("lets anyone create a company once sign-up is open", async () => {
		process.env.SIGN_UP_OPEN = "true";
		process.env.ALLOWED_SIGN_IN = "";

		await creation.create(userOf(stranger), input("Ouvert Auto"), nextIp());

		expect(await orgsOf([stranger])).toHaveLength(1);
		await removeOwnOrganization(stranger);
	});
});

describe("creating a company", () => {
	it("gives one company to two simultaneous clicks", async () => {
		process.env.SIGN_UP_OPEN = "true";

		const results = await Promise.allSettled([
			creation.create(userOf(twin), input("Double Clic Auto"), nextIp()),
			creation.create(userOf(twin), input("Double Clic Auto"), nextIp()),
		]);

		expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
		expect(await orgsOf([twin])).toHaveLength(1);
		await removeOwnOrganization(twin);
	});

	it("gives two companies of the same name two addresses", async () => {
		process.env.SIGN_UP_OPEN = "true";

		await creation.create(userOf(twin), input("Même Nom Auto"), nextIp());
		await creation.create(userOf(stranger), input("Même Nom Auto"), nextIp());

		const first = await ownOrganization(twin);
		const second = await ownOrganization(stranger);
		expect(first.slug).toBe("meme-nom-auto");
		expect(second.slug).toBe("meme-nom-auto-2");
		await removeOwnOrganization(twin);
		await removeOwnOrganization(stranger);
	});

	it("never takes a reserved address", async () => {
		process.env.SIGN_UP_OPEN = "true";

		await creation.create(userOf(twin), input("Inscription"), nextIp());

		const slug = (await ownOrganization(twin)).slug;
		expect(slug).not.toBe("inscription");
		expect(slug.startsWith("inscription")).toBe(true);
		await removeOwnOrganization(twin);
	});

	it("stops a sixth creation from the same connection within the hour", async () => {
		process.env.SIGN_UP_OPEN = "true";
		await removeOwnOrganization(twin);
		const ip = nextIp();

		for (let round = 0; round < 5; round++) {
			await creation.create(userOf(twin), input(`Quota ${round}`), ip);
			await removeOwnOrganization(twin);
		}
		const error = await rejectionOf(
			creation.create(userOf(twin), input("Quota 6"), ip),
		);

		expect((error as HttpException).getStatus()).toBe(429);
	});
});

describe("a new company and its neighbour", () => {
	it("see nothing of each other", async () => {
		const mine = (await ownOrganization(allowed)).id;

		const counts = (organizationId: string) =>
			runInTenant(organizationId, async () => ({
				vehicles: await db.vehicle.count(),
				contacts: await db.contact.count(),
				contracts: await db.rentalContract.count(),
				payments: await db.payment.count(),
			}));

		expect(await counts(mine)).toEqual({
			vehicles: 0,
			contacts: 0,
			contracts: 0,
			payments: 0,
		});
		expect(await counts(neighbourOrg)).toEqual({
			vehicles: 1,
			contacts: 1,
			contracts: 1,
			payments: 1,
		});

		await runInTenant(mine, () =>
			db.vehicle.create({
				data: {
					type: "CAR",
					make: "Mine",
					model: "Car",
					plateNumber: `MN-${suffix}`.slice(0, 20),
				},
			}),
		);
		expect((await counts(neighbourOrg)).vehicles).toBe(1);

		const myMembers = await asOwner(mine, () =>
			workspace.members(allowed, memberListInput.parse({})),
		);
		const theirMembers = await runInTenant(neighbourOrg, () =>
			runAsRole("owner", () =>
				workspace.members(neighbour, memberListInput.parse({})),
			),
		);
		expect(myMembers.rows.map((m) => m.userId)).toEqual([allowed]);
		expect(theirMembers.rows.map((m) => m.userId)).toEqual([neighbour]);
	});
});

describe("going online", () => {
	it("has no public page, catalogue or booking before verification", async () => {
		const org = await ownOrganization(allowed);
		await db.organization.update({
			where: { id: org.id },
			data: { publicPageEnabled: true, marketplaceVisible: true },
		});
		const vehicle = await runInTenant(org.id, () =>
			db.vehicle.findFirstOrThrow({ select: { id: true } }),
		);
		await runInTenant(org.id, () =>
			db.vehicle.update({
				where: { id: vehicle.id },
				data: { marketplacePublished: true },
			}),
		);
		const scope = { agencyIds: [org.id], marketplace: false };

		expect(await rejectionOf(catalogue.agencyBySlug(org.slug))).toBeInstanceOf(
			NotFoundException,
		);
		expect(await catalogue.vehicles(scope, null)).toEqual([]);
		expect(
			await catalogue.vehicles(
				{ agencyIds: [org.id], marketplace: true },
				null,
			),
		).toEqual([]);
		expect(
			await rejectionOf(catalogue.vehicle(scope, vehicle.id, null)),
		).toBeInstanceOf(NotFoundException);

		await db.organization.update({
			where: { id: org.id },
			data: { publicPageEnabled: false, marketplaceVisible: false },
		});
	});

	it("refuses to turn the page on before verification", async () => {
		const org = await ownOrganization(allowed);

		const error = await rejectionOf(
			asOwner(org.id, () =>
				workspace.updateProfile(allowed, { publicPageEnabled: true }),
			),
		);

		expect(error).toBeInstanceOf(ForbiddenException);
	});

	it("asks for the phone, the address and a registration number", async () => {
		const org = await ownOrganization(allowed);

		const refused = await rejectionOf(
			asOwner(org.id, () => workspace.requestVerification(allowed)),
		);
		expect(refused).toBeInstanceOf(HttpException);

		await db.organization.update({
			where: { id: org.id },
			data: { address: "Rue 10, Médina", ninea: "123456789" },
		});
		const asked = await asOwner(org.id, () =>
			workspace.requestVerification(allowed),
		);
		expect(asked.verificationStatus).toBe("EN_ATTENTE");
	});

	it("returns a refusal with its reason and lets the company ask again", async () => {
		const org = await ownOrganization(allowed);
		const agency = await agencyForVerification(db, org.slug);
		if (!agency) throw new Error("missing agency");

		expect(
			await rejectionOf(decideVerification(db, agency, "REFUSEE", null)),
		).toBeInstanceOf(Error);
		await decideVerification(db, agency, "REFUSEE", "NINEA illisible");

		const refused = await asOwner(org.id, () => workspace.get(allowed));
		expect(refused.verificationStatus).toBe("NON_DEMANDEE");
		expect(refused.verificationReason).toBe("NINEA illisible");

		const again = await asOwner(org.id, () =>
			workspace.requestVerification(allowed),
		);
		expect(again.verificationStatus).toBe("EN_ATTENTE");
		expect(again.verificationReason).toBeNull();
	});

	it("opens the page once Lokoto validates the company", async () => {
		const org = await ownOrganization(allowed);
		const agency = await agencyForVerification(db, org.slug);
		if (!agency) throw new Error("missing agency");
		await decideVerification(db, agency, "VALIDEE", null);

		await asOwner(org.id, () =>
			workspace.updateProfile(allowed, { publicPageEnabled: true }),
		);

		expect((await catalogue.agencyBySlug(org.slug)).id).toBe(org.id);
		expect(
			await runUnscoped(() =>
				db.auditLog.count({
					where: {
						organizationId: org.id,
						action: "VERIFICATION_STATUS_CHANGED",
					},
				}),
			),
		).toBeGreaterThanOrEqual(3);
	});

	it("asks before a rename takes a verified page offline", async () => {
		const org = await ownOrganization(allowed);

		const refused = await rejectionOf(
			asOwner(org.id, () =>
				workspace.update(allowed, { name: "Pilote Auto Plus" }),
			),
		);
		expect(refused).toBeInstanceOf(ConflictException);
		expect((await catalogue.agencyBySlug(org.slug)).id).toBe(org.id);

		await asOwner(org.id, () =>
			workspace.update(allowed, {
				name: "Pilote Auto Plus",
				acceptReview: true,
			}),
		);
		const after = await db.organization.findUniqueOrThrow({
			where: { id: org.id },
		});
		expect(after.verificationStatus).toBe("EN_ATTENTE");
		expect(after.publicPageEnabled).toBe(false);
		expect(await rejectionOf(catalogue.agencyBySlug(org.slug))).toBeInstanceOf(
			NotFoundException,
		);
	});

	it("takes a verified page offline when the NINEA changes", async () => {
		const org = await ownOrganization(allowed);
		const agency = await agencyForVerification(db, org.slug);
		if (!agency) throw new Error("missing agency");
		await decideVerification(db, agency, "VALIDEE", null);
		await asOwner(org.id, () =>
			workspace.updateProfile(allowed, { publicPageEnabled: true }),
		);

		expect(
			await rejectionOf(
				asOwner(org.id, () =>
					workspace.updateProfile(allowed, { ninea: "987654321" }),
				),
			),
		).toBeInstanceOf(ConflictException);

		await asOwner(org.id, () =>
			workspace.updateProfile(allowed, {
				ninea: "987654321",
				acceptReview: true,
			}),
		);
		const after = await db.organization.findUniqueOrThrow({
			where: { id: org.id },
		});
		expect(after.verificationStatus).toBe("EN_ATTENTE");
		expect(after.publicPageEnabled).toBe(false);
	});
});

describe("a suspended company", () => {
	it("loses its public page at the next request and keeps its tool", async () => {
		const before = await catalogue.agencyBySlug(neighbourOrg);
		expect(before.id).toBe(neighbourOrg);

		const agency = await agencyForVerification(db, neighbourOrg);
		if (!agency) throw new Error("missing agency");
		await decideVerification(db, agency, "SUSPENDUE", "Contrôle en cours");

		expect(
			await rejectionOf(catalogue.agencyBySlug(neighbourOrg)),
		).toBeInstanceOf(NotFoundException);
		expect(
			await catalogue.vehicles(
				{ agencyIds: [neighbourOrg], marketplace: false },
				null,
			),
		).toEqual([]);

		const tool = await runInTenant(neighbourOrg, () =>
			runAsRole("owner", () => workspace.get(neighbour)),
		);
		expect(tool.verificationStatus).toBe("SUSPENDUE");
		expect(await runInTenant(neighbourOrg, () => db.vehicle.count())).toBe(1);

		const blocked = await rejectionOf(
			runInTenant(neighbourOrg, () =>
				runAsRole("owner", () => workspace.requestVerification(neighbour)),
			),
		);
		expect(blocked).toBeInstanceOf(ForbiddenException);
	});
});

describe("the migration", () => {
	it("keeps online a page that was already active", async () => {
		const sql = readFileSync(
			join(
				import.meta.dir,
				"../../../packages/db/prisma/migrations/20270101000000_lokoto_self_sign_up/migration.sql",
			),
			"utf8",
		);
		const update = sql
			.split(";")
			.map((statement) => statement.trim())
			.find((statement) => statement.startsWith("UPDATE"));
		if (!update) throw new Error("migration has no UPDATE");

		await db.organization.update({
			where: { id: inviterOrg },
			data: { publicPageEnabled: true, verificationStatus: "NON_DEMANDEE" },
		});
		await db.$executeRawUnsafe(update);

		const after = await db.organization.findUniqueOrThrow({
			where: { id: inviterOrg },
		});
		expect(after.verificationStatus).toBe("VALIDEE");
		expect((await catalogue.agencyBySlug(inviterOrg)).id).toBe(inviterOrg);
	});
});
