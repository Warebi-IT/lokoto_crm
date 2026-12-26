import { afterAll, beforeEach, describe, expect, it } from "bun:test";
import { db } from "@crm/db";
import {
	activeOrganizationOf,
	resolveActiveOrganization,
} from "../src/organization";

const suffix = process.env.TEST_RUN_ID ?? "organization-spec";

const organizationId = `${suffix}-org`;
const userId = `${suffix}-user`;

const clear = async () => {
	await db.member.deleteMany({ where: { userId } });
	await db.organization.deleteMany({ where: { id: organizationId } });
	await db.user.deleteMany({ where: { id: userId } });
};

beforeEach(async () => {
	await clear();

	await db.user.create({
		data: {
			id: userId,
			name: "Newcomer",
			email: `newcomer.${suffix}@example.test`,
		},
	});
});

afterAll(clear);

describe("resolveActiveOrganization", () => {
	it("creates no organization for someone who has none", async () => {
		const before = await db.organization.count();

		expect(await resolveActiveOrganization(userId)).toBeUndefined();
		expect(await db.organization.count()).toBe(before);
		expect(await db.member.count({ where: { userId } })).toBe(0);
	});

	it("returns the organization the person belongs to", async () => {
		await db.organization.create({
			data: {
				id: organizationId,
				name: "Spec agency",
				slug: organizationId,
				createdAt: new Date(),
			},
		});
		await db.member.create({
			data: {
				id: `${suffix}-member`,
				organizationId,
				userId,
				role: "member",
				createdAt: new Date(),
			},
		});

		expect(await resolveActiveOrganization(userId)).toBe(organizationId);
		expect(await activeOrganizationOf(userId)).toBe(organizationId);
	});
});
