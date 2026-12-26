import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { db } from "@crm/db";
import { runInTenant } from "@crm/db/tenant";
import { ForbiddenException } from "@nestjs/common";
import type { AgentTriggerService } from "../src/agent/agent-trigger.service";
import { runAsRole } from "../src/permissions/actor";
import { WorkspaceService } from "../src/workspace/workspace.service";
import { rejectionOf } from "./rejection";

const suffix = process.env.TEST_RUN_ID ?? "member-roles";
const org = `${suffix}-org`;
const owner = `${suffix}-owner`;
const manager = `${suffix}-manager`;
const employee = `${suffix}-employee`;
const users = [owner, manager, employee];

const workspace = new WorkspaceService(db, {} as AgentTriggerService);

const as = <T>(role: string, fn: () => Promise<T>) =>
	runInTenant(org, () => runAsRole(role, fn));

const memberId = (userId: string) => `${userId}-member`;

const clear = async () => {
	await db.member.deleteMany({ where: { userId: { in: users } } });
	await db.organization.deleteMany({ where: { id: org } });
	await db.user.deleteMany({ where: { id: { in: users } } });
};

async function resetRoles() {
	for (const [userId, role] of [
		[owner, "owner"],
		[manager, "admin"],
		[employee, "member"],
	] as const) {
		await db.member.update({ where: { id: memberId(userId) }, data: { role } });
	}
}

beforeAll(async () => {
	await clear();
	await db.organization.create({
		data: { id: org, name: org, slug: org, createdAt: new Date() },
	});
	for (const [userId, role] of [
		[owner, "owner"],
		[manager, "admin"],
		[employee, "member"],
	] as const) {
		await db.user.create({
			data: { id: userId, name: userId, email: `${userId}@example.test` },
		});
		await db.member.create({
			data: {
				id: memberId(userId),
				organizationId: org,
				userId,
				role,
				createdAt: new Date(),
			},
		});
	}
});

afterAll(clear);

describe("changing a role", () => {
	it("refuses a manager who names himself owner", async () => {
		await resetRoles();
		const error = await rejectionOf(
			as("admin", () =>
				workspace.setMemberRole(manager, {
					memberId: memberId(manager),
					role: "owner",
				}),
			),
		);
		expect(error).toBeInstanceOf(ForbiddenException);
		expect(
			(await db.member.findUniqueOrThrow({ where: { id: memberId(manager) } }))
				.role,
		).toBe("admin");
	});

	it("refuses a manager who demotes the owner", async () => {
		await resetRoles();
		const error = await rejectionOf(
			as("admin", () =>
				workspace.setMemberRole(manager, {
					memberId: memberId(owner),
					role: "member",
				}),
			),
		);
		expect(error).toBeInstanceOf(ForbiddenException);
	});

	it("lets a manager switch an employee to manager", async () => {
		await resetRoles();
		const changed = await as("admin", () =>
			workspace.setMemberRole(manager, {
				memberId: memberId(employee),
				role: "admin",
			}),
		);
		expect(changed.role).toBe("admin");
	});

	it("refuses an employee", async () => {
		await resetRoles();
		const error = await rejectionOf(
			as("member", () =>
				workspace.setMemberRole(employee, {
					memberId: memberId(employee),
					role: "admin",
				}),
			),
		);
		expect(error).toBeInstanceOf(ForbiddenException);
	});

	it("lets the owner name another owner", async () => {
		await resetRoles();
		const changed = await as("owner", () =>
			workspace.setMemberRole(owner, {
				memberId: memberId(manager),
				role: "owner",
			}),
		);
		expect(changed.role).toBe("owner");
	});

	it("keeps the last owner", async () => {
		await resetRoles();
		const error = await rejectionOf(
			as("owner", () =>
				workspace.setMemberRole(owner, {
					memberId: memberId(owner),
					role: "admin",
				}),
			),
		);
		expect(error).toBeInstanceOf(ForbiddenException);
	});
});
