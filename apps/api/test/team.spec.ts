import {
	afterAll,
	beforeAll,
	beforeEach,
	describe,
	expect,
	it,
} from "bun:test";
import {
	type MailMessage,
	mayCreateAccount,
	resolveRequestOrganization,
	setMailSender,
} from "@crm/auth";
import { db } from "@crm/db";
import { runInTenant, runUnscoped } from "@crm/db/tenant";
import {
	ConflictException,
	ForbiddenException,
	HttpException,
	NotFoundException,
} from "@nestjs/common";
import { TRPCError } from "@trpc/server";
import { firstValueFrom, of } from "rxjs";
import { TenantInterceptor } from "../src/logging/tenant.interceptor";
import { runAsRole } from "../src/permissions/actor";
import { InvitationService } from "../src/team/invitation.service";
import { inviteMemberInput } from "../src/team/team.contracts";
import { TeamService } from "../src/team/team.service";
import { AuthMiddleware } from "../src/trpc/middlewares/auth.middleware";
import { WorkspaceCreationService } from "../src/workspace/workspace-creation.service";
import { rejectionOf } from "./rejection";

const suffix = (process.env.TEST_RUN_ID ?? "team-spec").toLowerCase();
const orgA = `${suffix}-a`;
const orgB = `${suffix}-b`;
const ownerA = `${suffix}-owner-a`;
const managerA = `${suffix}-manager-a`;
const employeeA = `${suffix}-employee-a`;
const managerB = `${suffix}-manager-b`;
const guest = `${suffix}-guest`;
const other = `${suffix}-other`;
const users = [ownerA, managerA, employeeA, managerB, guest, other];
const email = (id: string) => `${id}@team.example.test`;

const team = new TeamService(db);
const invites = new InvitationService(db);
const creation = new WorkspaceCreationService(db);
const sent: MailMessage[] = [];

const viewer = (id: string, verified = true) => ({
	id,
	email: email(id),
	emailVerified: verified,
	name: id,
});

const as = <T>(organizationId: string, role: string, fn: () => Promise<T>) =>
	runInTenant(organizationId, () => runAsRole(role, fn));

const invite = (
	organizationId: string,
	role: string,
	actor: string,
	address: string,
	invited: "admin" | "member" = "member",
) =>
	as(organizationId, role, () =>
		team.invite(
			actor,
			inviteMemberInput.parse({ email: address, role: invited }),
		),
	);

const memberOf = (userId: string) =>
	db.member.findFirst({ where: { userId }, select: { id: true, role: true } });

const clearInvitations = () =>
	db.invitation.deleteMany({ where: { organizationId: { in: [orgA, orgB] } } });

const clearQuota = () =>
	db.rateLimit.deleteMany({ where: { key: { startsWith: "team-invite" } } });

const clear = async () => {
	await runUnscoped(async () => {
		await db.rentalContract.deleteMany({
			where: { organizationId: { in: [orgA, orgB] } },
		});
		await db.vehicle.deleteMany({
			where: { organizationId: { in: [orgA, orgB] } },
		});
		await db.contact.deleteMany({
			where: { organizationId: { in: [orgA, orgB] } },
		});
	});
	await clearInvitations();
	await db.member.deleteMany({ where: { userId: { in: users } } });
	await db.session.deleteMany({ where: { userId: { in: users } } });
	await db.organization.deleteMany({ where: { id: { in: [orgA, orgB] } } });
	await db.user.deleteMany({ where: { id: { in: users } } });
};

const resetMembers = async () => {
	await db.member.deleteMany({ where: { userId: { in: users } } });
	for (const [userId, organizationId, role] of [
		[ownerA, orgA, "owner"],
		[managerA, orgA, "admin"],
		[employeeA, orgA, "member"],
		[managerB, orgB, "admin"],
	] as const) {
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
};

beforeAll(async () => {
	await clear();
	setMailSender(async (message) => {
		sent.push(message);
		return true;
	});
	for (const id of [orgA, orgB]) {
		await db.organization.create({
			data: { id, name: `Agence ${id}`, slug: id, createdAt: new Date() },
		});
	}
	for (const id of users) {
		await db.user.create({
			data: { id, name: id, email: email(id), emailVerified: true },
		});
	}
});

beforeEach(async () => {
	sent.length = 0;
	await clearInvitations();
	await clearQuota();
	await resetMembers();
});

afterAll(async () => {
	setMailSender(null);
	await clearQuota();
	await clear();
});

describe("inviting", () => {
	it("sends one invitation, valid 7 days, by e-mail", async () => {
		const invitation = await invite(orgA, "admin", managerA, email(guest));

		expect(invitation.emailSent).toBe(true);
		expect(invitation.link).toContain(`/invitation/${invitation.id}`);
		expect(invitation.id.length).toBeGreaterThanOrEqual(32);
		const days =
			(new Date(invitation.expiresAt).getTime() - Date.now()) / 86_400_000;
		expect(days).toBeGreaterThan(6.9);
		expect(days).toBeLessThanOrEqual(7);
		expect(sent).toHaveLength(1);
		expect(sent[0]?.to).toBe(email(guest));
		expect(sent[0]?.text).toContain(invitation.link);
		expect(
			await runUnscoped(() =>
				db.auditLog.count({
					where: {
						organizationId: orgA,
						action: "INVITATION_SENT",
						entityId: invitation.id,
					},
				}),
			),
		).toBe(1);
	});

	it("keeps one active invitation per address", async () => {
		await invite(orgA, "admin", managerA, email(guest));

		expect(
			await rejectionOf(
				invite(orgA, "admin", managerA, email(guest).toUpperCase()),
			),
		).toBeInstanceOf(ConflictException);
	});

	it("refuses to invite someone already in the team", async () => {
		expect(
			await rejectionOf(invite(orgA, "admin", managerA, email(employeeA))),
		).toBeInstanceOf(ConflictException);
	});

	it("never invites an owner", () => {
		expect(() =>
			inviteMemberInput.parse({ email: email(guest), role: "owner" }),
		).toThrow();
	});

	it("does not let an employee invite", async () => {
		expect(
			await rejectionOf(invite(orgA, "member", employeeA, email(guest))),
		).toBeInstanceOf(ForbiddenException);
	});

	it("stops at 20 invitations a day for a company", async () => {
		for (let index = 0; index < 20; index++) {
			await invite(orgA, "admin", managerA, `quota-${index}-${email(guest)}`);
		}

		const error = await rejectionOf(
			invite(orgA, "admin", managerA, `quota-last-${email(guest)}`),
		);
		expect((error as HttpException).getStatus()).toBe(429);
	});

	it("resends by extending the expiry, and cancels", async () => {
		const first = await invite(orgA, "admin", managerA, email(guest));
		await db.invitation.update({
			where: { id: first.id },
			data: { expiresAt: new Date(Date.now() - 1000) },
		});

		const listed = await as(orgA, "admin", () => team.invitations());
		expect(listed.map((row) => [row.id, row.expired])).toEqual([
			[first.id, true],
		]);

		const again = await as(orgA, "admin", () =>
			team.resend(managerA, first.id),
		);
		expect(again.expired).toBe(false);
		expect(sent).toHaveLength(2);

		await as(orgA, "admin", () => team.cancel(first.id));
		expect(await as(orgA, "admin", () => team.invitations())).toEqual([]);
		expect(
			await rejectionOf(as(orgA, "admin", () => team.cancel(first.id))),
		).toBeInstanceOf(ConflictException);
	});
});

describe("another company's invitations", () => {
	it("cannot be seen, resent or cancelled", async () => {
		const mine = await invite(orgA, "admin", managerA, email(guest));

		expect(await as(orgB, "admin", () => team.invitations())).toEqual([]);
		expect(
			await rejectionOf(
				as(orgB, "admin", () => team.resend(managerB, mine.id)),
			),
		).toBeInstanceOf(NotFoundException);
		expect(
			await rejectionOf(as(orgB, "admin", () => team.cancel(mine.id))),
		).toBeInstanceOf(NotFoundException);
		expect(
			(await db.invitation.findUniqueOrThrow({ where: { id: mine.id } }))
				.status,
		).toBe("pending");
	});
});

describe("accepting an invitation", () => {
	it("lets an invited address in while sign-up is closed, but not create a company", async () => {
		const previous = {
			open: process.env.SIGN_UP_OPEN,
			allowed: process.env.ALLOWED_SIGN_IN,
		};
		process.env.SIGN_UP_OPEN = "false";
		process.env.ALLOWED_SIGN_IN = "pilot.example";

		try {
			expect(await mayCreateAccount(email(guest))).toBe(false);
			const invitation = await invite(orgA, "admin", managerA, email(guest));
			expect(await mayCreateAccount(email(guest).toUpperCase())).toBe(true);

			expect(
				await rejectionOf(
					creation.create(
						{ id: guest, email: email(guest) },
						{
							name: "Invitée Auto",
							city: "Dakar",
							phone: "77 123 45 67",
							termsAccepted: true,
						},
						`${suffix}-ip`,
					),
				),
			).toBeInstanceOf(ForbiddenException);

			const before = await invites.view(invitation.id, null);
			expect(before).toEqual({
				state: "valid",
				organizationName: `Agence ${orgA}`,
				role: "member",
				signedInEmail: null,
			});

			const { slug } = await invites.accept(viewer(guest), invitation.id);
			expect(slug).toBe(orgA);
			expect((await memberOf(guest))?.role).toBe("member");
			expect((await invites.view(invitation.id, viewer(guest))).state).toBe(
				"used",
			);
		} finally {
			process.env.SIGN_UP_OPEN = previous.open;
			process.env.ALLOWED_SIGN_IN = previous.allowed;
			if (previous.open === undefined) delete process.env.SIGN_UP_OPEN;
			if (previous.allowed === undefined) delete process.env.ALLOWED_SIGN_IN;
		}
	});

	it("refuses another address, an unverified one, an expired, cancelled or used invitation", async () => {
		const invitation = await invite(orgA, "admin", managerA, email(guest));

		expect((await invites.view(invitation.id, viewer(other))).state).toBe(
			"wrongEmail",
		);
		expect(
			await rejectionOf(invites.accept(viewer(other), invitation.id)),
		).toBeInstanceOf(ForbiddenException);
		expect(
			await rejectionOf(invites.accept(viewer(guest, false), invitation.id)),
		).toBeInstanceOf(ForbiddenException);

		await db.invitation.update({
			where: { id: invitation.id },
			data: { expiresAt: new Date(Date.now() - 1000) },
		});
		expect((await invites.view(invitation.id, null)).state).toBe("expired");
		expect(
			await rejectionOf(invites.accept(viewer(guest), invitation.id)),
		).toBeInstanceOf(ConflictException);

		await db.invitation.update({
			where: { id: invitation.id },
			data: {
				expiresAt: new Date(Date.now() + 86_400_000),
				status: "canceled",
			},
		});
		expect((await invites.view(invitation.id, null)).state).toBe("cancelled");
		expect(
			await rejectionOf(invites.accept(viewer(guest), invitation.id)),
		).toBeInstanceOf(ConflictException);

		await db.invitation.update({
			where: { id: invitation.id },
			data: { status: "accepted" },
		});
		expect(
			await rejectionOf(invites.accept(viewer(guest), invitation.id)),
		).toBeInstanceOf(ConflictException);
		expect(await memberOf(guest)).toBeNull();
		expect((await invites.view("does-not-exist", null)).state).toBe("missing");
	});

	it("gives one membership to two simultaneous acceptances", async () => {
		const invitation = await invite(orgA, "admin", managerA, email(guest));

		const results = await Promise.allSettled([
			invites.accept(viewer(guest), invitation.id),
			invites.accept(viewer(guest), invitation.id),
		]);

		expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
		expect(await db.member.count({ where: { userId: guest } })).toBe(1);
	});

	it("refuses someone who already belongs to a company", async () => {
		const invitation = await invite(orgB, "admin", managerB, email(employeeA));

		expect((await invites.view(invitation.id, viewer(employeeA))).state).toBe(
			"alreadyMember",
		);
		expect(
			await rejectionOf(invites.accept(viewer(employeeA), invitation.id)),
		).toBeInstanceOf(ConflictException);
		expect(await db.member.count({ where: { userId: employeeA } })).toBe(1);
	});

	it("lists a person's pending invitations", async () => {
		const invitation = await invite(
			orgA,
			"admin",
			managerA,
			email(guest),
			"admin",
		);

		expect(await invites.mine(viewer(guest))).toEqual([
			{ id: invitation.id, organizationName: `Agence ${orgA}`, role: "admin" },
		]);
		expect(await invites.mine(viewer(guest, false))).toEqual([]);
	});
});

describe("removing access", () => {
	it("refuses a manager who removes an owner, and the last owner", async () => {
		expect(
			await rejectionOf(
				as(orgA, "admin", () => team.remove(managerA, `${ownerA}-member`)),
			),
		).toBeInstanceOf(ForbiddenException);
		expect(
			await rejectionOf(
				as(orgA, "owner", () => team.remove(ownerA, `${ownerA}-member`)),
			),
		).toBeInstanceOf(ForbiddenException);
		expect(
			await rejectionOf(
				as(orgA, "member", () => team.remove(employeeA, `${managerA}-member`)),
			),
		).toBeInstanceOf(ForbiddenException);
		expect((await memberOf(ownerA))?.role).toBe("owner");
	});

	it("never removes someone from another company", async () => {
		expect(
			await rejectionOf(
				as(orgB, "admin", () => team.remove(managerB, `${employeeA}-member`)),
			),
		).toBeInstanceOf(NotFoundException);
		expect(await memberOf(employeeA)).not.toBeNull();
	});

	it("cuts access at the next request and keeps the person's contracts", async () => {
		const contractId = await runInTenant(orgA, async () => {
			const vehicle = await db.vehicle.create({
				data: {
					type: "CAR",
					make: "Team",
					model: "Car",
					plateNumber: `TM-${suffix}`.slice(0, 20),
				},
			});
			const contact = await db.contact.create({
				data: { firstName: "Client", email: `client.${email(guest)}` },
			});
			const contract = await db.rentalContract.create({
				data: {
					vehicleId: vehicle.id,
					contactId: contact.id,
					ownerId: employeeA,
					startDate: new Date(),
					endDate: new Date(Date.now() + 86_400_000),
					pricePerDay: 20_000,
					totalAmount: 20_000,
					depositAmount: 100_000,
				},
			});
			return contract.id;
		});
		await db.session.create({
			data: {
				id: `${employeeA}-session`,
				token: `${employeeA}-token`,
				userId: employeeA,
				expiresAt: new Date(Date.now() + 86_400_000),
				activeOrganizationId: orgA,
				createdAt: new Date(),
				updatedAt: new Date(),
			},
		});
		const pending = await invite(orgB, "admin", managerB, email(employeeA));
		await db.invitation.create({
			data: {
				id: `${suffix}-pending-a`,
				organizationId: orgA,
				email: email(employeeA),
				role: "admin",
				status: "pending",
				expiresAt: new Date(Date.now() + 86_400_000),
				inviterId: managerA,
				createdAt: new Date(),
			},
		});

		await as(orgA, "admin", () => team.remove(managerA, `${employeeA}-member`));

		expect(await memberOf(employeeA)).toBeNull();
		expect(await resolveRequestOrganization(employeeA, orgA)).toBeFalsy();
		expect(await db.session.count({ where: { userId: employeeA } })).toBe(0);
		expect(
			(
				await db.invitation.findUniqueOrThrow({
					where: { id: `${suffix}-pending-a` },
				})
			).status,
		).toBe("canceled");
		expect(
			(await db.invitation.findUniqueOrThrow({ where: { id: pending.id } }))
				.status,
		).toBe("pending");

		const error = await rejectionOf(
			new AuthMiddleware().use({
				ctx: {
					session: {
						user: { id: employeeA },
						session: { activeOrganizationId: orgA },
					},
				},
				next: async () => ({ ok: true }),
			} as never),
		);
		expect(error).toBeInstanceOf(TRPCError);

		const fileRequest = {
			getType: () => "http",
			switchToHttp: () => ({
				getRequest: () => ({
					session: {
						user: { id: employeeA },
						session: { activeOrganizationId: orgA },
					},
				}),
			}),
		};
		const fileError = await rejectionOf(
			firstValueFrom(
				new TenantInterceptor().intercept(fileRequest as never, {
					handle: () => of("file"),
				}),
			),
		);
		expect(fileError).toBeInstanceOf(ForbiddenException);

		const kept = await runInTenant(orgA, () =>
			db.rentalContract.findUniqueOrThrow({ where: { id: contractId } }),
		);
		expect(kept.ownerId).toBe(employeeA);
		expect(
			await runUnscoped(() =>
				db.auditLog.count({
					where: { organizationId: orgA, action: "MEMBER_REMOVED" },
				}),
			),
		).toBeGreaterThanOrEqual(1);
	});
});
