import { db } from "@crm/db";
import { WORKSPACE_ID } from "@crm/db/workspace";
import { can } from "./permissions";

export { WORKSPACE_ID };

export const DEFAULT_WORKSPACE_NAME = "CRM";

export const WORKSPACE_ROLES = ["owner", "admin", "member"] as const;

export type WorkspaceRole = (typeof WORKSPACE_ROLES)[number];

export function isWorkspaceRole(value: string): value is WorkspaceRole {
	return (WORKSPACE_ROLES as readonly string[]).includes(value);
}

export function isWorkspaceAdmin(role: WorkspaceRole | null): boolean {
	return role === "owner" || role === "admin";
}

export function canRenameWorkspace(role: WorkspaceRole | null): boolean {
	return can(role, "agency.manage");
}

export function canChangeRole(role: WorkspaceRole | null): boolean {
	return can(role, "team.manage");
}

export function canManageCurrency(role: WorkspaceRole | null): boolean {
	return can(role, "agency.manage");
}

export async function memberRoleOf(
	userId: string,
	organizationId: string,
): Promise<string | null> {
	const member = await db.member.findUnique({
		where: { organizationId_userId: { organizationId, userId } },
		select: { role: true },
	});

	return member?.role ?? null;
}

export async function activeOrganizationOf(
	userId: string,
): Promise<string | undefined> {
	const member = await db.member.findFirst({
		where: { userId },
		orderBy: [{ createdAt: "asc" }, { id: "asc" }],
		select: { organizationId: true },
	});

	return member?.organizationId;
}

export async function resolveRequestMembership(
	userId: string,
	activeOrganizationId: string | null | undefined,
): Promise<{ organizationId: string; role: string | null } | undefined> {
	if (activeOrganizationId) {
		const member = await db.member.findUnique({
			where: {
				organizationId_userId: { organizationId: activeOrganizationId, userId },
			},
			select: { organizationId: true, role: true },
		});

		if (member) return member;
	}

	const organizationId = await activeOrganizationOf(userId);
	if (!organizationId) return undefined;

	return { organizationId, role: await memberRoleOf(userId, organizationId) };
}

export async function resolveRequestOrganization(
	userId: string,
	activeOrganizationId: string | null | undefined,
): Promise<string | undefined> {
	if (activeOrganizationId) {
		const member = await db.member.findUnique({
			where: {
				organizationId_userId: { organizationId: activeOrganizationId, userId },
			},
			select: { organizationId: true },
		});

		if (member) return member.organizationId;
	}

	return activeOrganizationOf(userId);
}

export async function resolveActiveOrganization(
	userId: string,
): Promise<string | undefined> {
	try {
		return await activeOrganizationOf(userId);
	} catch (error) {
		console.error(
			`[auth] could not resolve the organization of user ${userId}; the next sign-in will retry`,
			error,
		);
		return undefined;
	}
}

export const OWNER_ONLY_MESSAGE =
	"Seul un propriétaire peut nommer, rétrograder ou retirer un propriétaire.";

export const TEAM_MANAGER_MESSAGE =
	"Seul un propriétaire ou un gérant peut gérer l’équipe.";

export function roleChangeRefusal(
	actor: string | null | undefined,
	target: string,
	next: string,
): string | null {
	if (
		!isWorkspaceAdmin(
			isWorkspaceRole(actor ?? "") ? (actor as WorkspaceRole) : null,
		)
	) {
		return TEAM_MANAGER_MESSAGE;
	}

	if (actor !== "owner" && (target === "owner" || next === "owner")) {
		return OWNER_ONLY_MESSAGE;
	}

	return null;
}

export function removalRefusal(
	actor: string | null | undefined,
	target: string,
): string | null {
	return roleChangeRefusal(
		actor,
		target,
		target === "owner" ? "member" : target,
	);
}

export function assignableRoles(
	actor: string | null | undefined,
	target: string,
): WorkspaceRole[] {
	return WORKSPACE_ROLES.filter(
		(role) =>
			role === target || roleChangeRefusal(actor, target, role) === null,
	);
}
