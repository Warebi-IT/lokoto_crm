import { randomBytes } from "node:crypto";
import {
	appUrl,
	consumeQuota,
	hashedKey,
	INVITATION_TTL_MS,
	mailConfigured,
	removalRefusal,
	sendMail,
	TEAM_MANAGER_MESSAGE,
} from "@crm/auth";
import { AuditAction, type Db, type Prisma } from "@crm/db";
import { requireTenant } from "@crm/db/tenant";
import {
	ConflictException,
	ForbiddenException,
	HttpException,
	HttpStatus,
	Injectable,
	Logger,
	NotFoundException,
} from "@nestjs/common";
import { recordAudit } from "../audit/audit-log";
import { InjectDatabase } from "../database/database.constants";
import { assertAllowed } from "../permissions/actor";
import type { InviteMemberInput } from "./team.contracts";
import {
	ALREADY_IN_TEAM_MESSAGE,
	INVITATION_CLOSED_MESSAGE,
	INVITATION_NOT_FOUND_MESSAGE,
	INVITATION_PENDING_MESSAGE,
	INVITATION_QUOTA_MESSAGE,
	invitationMail,
	LAST_OWNER_MESSAGE,
	SELF_REMOVAL_MESSAGE,
} from "./team-messages";

export const INVITATIONS_PER_DAY = 20;
const DAY_MS = 24 * 60 * 60 * 1000;

export type PendingInvitation = {
	id: string;
	email: string;
	role: string;
	expiresAt: string;
	expired: boolean;
	link: string;
};

export type SentInvitation = PendingInvitation & { emailSent: boolean };

export function invitationLink(id: string): string {
	return `${appUrl.replace(/\/$/, "")}/invitation/${encodeURIComponent(id)}`;
}

function newInvitationId(): string {
	return randomBytes(24).toString("base64url");
}

type InvitationRow = {
	id: string;
	email: string;
	role: string | null;
	status: string;
	expiresAt: Date;
};

function shown(row: InvitationRow, now = new Date()): PendingInvitation {
	return {
		id: row.id,
		email: row.email,
		role: row.role ?? "member",
		expiresAt: row.expiresAt.toISOString(),
		expired: row.expiresAt <= now,
		link: invitationLink(row.id),
	};
}

@Injectable()
export class TeamService {
	private readonly logger = new Logger(TeamService.name);

	constructor(@InjectDatabase() private readonly db: Db) {}

	async invite(
		userId: string,
		input: InviteMemberInput,
	): Promise<SentInvitation> {
		assertAllowed("team.manage", TEAM_MANAGER_MESSAGE);
		const organizationId = requireTenant();
		const email = input.email.trim().toLowerCase();

		const row = await this.db.$transaction(async (tx) => {
			await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`team-invite:${organizationId}:${email}`}))`;

			const member = await tx.member.findFirst({
				where: {
					organizationId,
					user: { email: { equals: email, mode: "insensitive" } },
				},
				select: { id: true },
			});
			if (member) throw new ConflictException(ALREADY_IN_TEAM_MESSAGE);

			const now = new Date();
			const pending = await tx.invitation.findMany({
				where: {
					organizationId,
					status: "pending",
					email: { equals: email, mode: "insensitive" },
				},
				select: { id: true, expiresAt: true },
			});

			if (pending.some((invitation) => invitation.expiresAt > now)) {
				throw new ConflictException(INVITATION_PENDING_MESSAGE);
			}

			await this.spendQuota(organizationId);

			if (pending.length > 0) {
				await tx.invitation.updateMany({
					where: { id: { in: pending.map((invitation) => invitation.id) } },
					data: { status: "canceled" },
				});
			}

			const created = await tx.invitation.create({
				data: {
					id: newInvitationId(),
					organizationId,
					email,
					role: input.role,
					status: "pending",
					expiresAt: new Date(now.getTime() + INVITATION_TTL_MS),
					inviterId: userId,
					createdAt: now,
				},
				select: {
					id: true,
					email: true,
					role: true,
					status: true,
					expiresAt: true,
				},
			});

			await recordAudit(tx, {
				action: AuditAction.INVITATION_SENT,
				entityType: "invitation",
				entityId: created.id,
				entityLabel: email,
				after: { email, role: input.role },
			});

			return created;
		});

		const emailSent = await this.mail(userId, organizationId, row);
		this.logger.log({
			message: "Invitation sent",
			userId,
			organizationId,
			emailSent,
		});

		return { ...shown(row), emailSent };
	}

	async invitations(): Promise<PendingInvitation[]> {
		assertAllowed("team.manage", TEAM_MANAGER_MESSAGE);
		const organizationId = requireTenant();

		const rows = await this.db.invitation.findMany({
			where: { organizationId, status: "pending" },
			orderBy: { createdAt: "desc" },
			select: {
				id: true,
				email: true,
				role: true,
				status: true,
				expiresAt: true,
			},
		});

		const now = new Date();
		return rows.map((row) => shown(row, now));
	}

	async resend(userId: string, id: string): Promise<SentInvitation> {
		assertAllowed("team.manage", TEAM_MANAGER_MESSAGE);
		const organizationId = requireTenant();

		const row = await this.db.$transaction(async (tx) => {
			const current = await this.lockPending(tx, organizationId, id);
			await this.spendQuota(organizationId);

			const updated = await tx.invitation.update({
				where: { id: current.id },
				data: { expiresAt: new Date(Date.now() + INVITATION_TTL_MS) },
				select: {
					id: true,
					email: true,
					role: true,
					status: true,
					expiresAt: true,
				},
			});

			await recordAudit(tx, {
				action: AuditAction.INVITATION_RESENT,
				entityType: "invitation",
				entityId: updated.id,
				entityLabel: updated.email,
				before: { expiresAt: current.expiresAt.toISOString() },
				after: { expiresAt: updated.expiresAt.toISOString() },
			});

			return updated;
		});

		const emailSent = await this.mail(userId, organizationId, row);
		return { ...shown(row), emailSent };
	}

	async cancel(id: string): Promise<{ id: string }> {
		assertAllowed("team.manage", TEAM_MANAGER_MESSAGE);
		const organizationId = requireTenant();

		await this.db.$transaction(async (tx) => {
			const current = await this.lockPending(tx, organizationId, id);

			await tx.invitation.update({
				where: { id: current.id },
				data: { status: "canceled" },
			});

			await recordAudit(tx, {
				action: AuditAction.INVITATION_CANCELLED,
				entityType: "invitation",
				entityId: current.id,
				entityLabel: current.email,
				before: { status: "pending" },
				after: { status: "canceled" },
			});
		});

		return { id };
	}

	async remove(userId: string, memberId: string): Promise<{ id: string }> {
		assertAllowed("team.manage", TEAM_MANAGER_MESSAGE);
		const organizationId = requireTenant();

		const removed = await this.db.$transaction(async (tx) => {
			const rows = await tx.$queryRaw<
				{ id: string; userId: string; role: string }[]
			>`
				SELECT id, "userId", role FROM "member"
				WHERE "organizationId" = ${organizationId}
				  AND (id = ${memberId} OR "userId" = ${userId})
				ORDER BY id
				FOR UPDATE
			`;

			const target = rows.find((row) => row.id === memberId);
			const actor = rows.find((row) => row.userId === userId);

			if (!target) {
				throw new NotFoundException("Ce membre n’existe pas.");
			}
			if (target.userId === userId) {
				throw new ForbiddenException(SELF_REMOVAL_MESSAGE);
			}

			const refusal = removalRefusal(actor?.role, target.role);
			if (refusal) throw new ForbiddenException(refusal);

			if (target.role === "owner") {
				const owners = await tx.$queryRaw<{ id: string }[]>`
					SELECT id FROM "member"
					WHERE "organizationId" = ${organizationId} AND role = 'owner'
					FOR UPDATE
				`;
				if (owners.length <= 1) {
					throw new ForbiddenException(LAST_OWNER_MESSAGE);
				}
			}

			const person = await tx.user.findUniqueOrThrow({
				where: { id: target.userId },
				select: { name: true, email: true },
			});

			await tx.member.delete({ where: { id: target.id } });

			await tx.invitation.updateMany({
				where: {
					organizationId,
					status: "pending",
					email: { equals: person.email, mode: "insensitive" },
				},
				data: { status: "canceled" },
			});

			await tx.session.deleteMany({ where: { userId: target.userId } });

			await recordAudit(tx, {
				action: AuditAction.MEMBER_REMOVED,
				entityType: "member",
				entityId: target.id,
				entityLabel: person.name,
				before: { role: target.role },
			});

			return target;
		});

		this.logger.log({
			message: "Member removed",
			userId,
			organizationId,
		});

		return { id: removed.id };
	}

	private async lockPending(
		tx: Prisma.TransactionClient,
		organizationId: string,
		id: string,
	): Promise<InvitationRow> {
		const [row] = await tx.$queryRaw<InvitationRow[]>`
			SELECT id, email, role, status, "expiresAt" FROM "invitation"
			WHERE id = ${id} AND "organizationId" = ${organizationId}
			FOR UPDATE
		`;

		if (!row) throw new NotFoundException(INVITATION_NOT_FOUND_MESSAGE);
		if (row.status !== "pending") {
			throw new ConflictException(INVITATION_CLOSED_MESSAGE);
		}

		return row;
	}

	private async spendQuota(organizationId: string): Promise<void> {
		const allowed = await consumeQuota(
			hashedKey("team-invite:org", organizationId),
			DAY_MS,
			INVITATIONS_PER_DAY,
		);

		if (!allowed) {
			throw new HttpException(
				INVITATION_QUOTA_MESSAGE,
				HttpStatus.TOO_MANY_REQUESTS,
			);
		}
	}

	private async mail(
		userId: string,
		organizationId: string,
		row: InvitationRow,
	): Promise<boolean> {
		if (!mailConfigured()) return false;

		const [inviter, organization] = await Promise.all([
			this.db.user.findUnique({
				where: { id: userId },
				select: { name: true },
			}),
			this.db.organization.findUnique({
				where: { id: organizationId },
				select: { name: true },
			}),
		]);

		const message = invitationMail({
			organization: organization?.name ?? "",
			inviter: inviter?.name ?? "Votre équipe",
			role: row.role ?? "member",
			link: invitationLink(row.id),
		});

		try {
			return await sendMail({ to: row.email, ...message });
		} catch {
			return false;
		}
	}
}
