import { randomUUID } from "node:crypto";
import { AuditAction, type Db } from "@crm/db";
import { runInTenant } from "@crm/db/tenant";
import {
	ConflictException,
	ForbiddenException,
	Injectable,
	Logger,
	NotFoundException,
} from "@nestjs/common";
import { recordAudit } from "../audit/audit-log";
import { InjectDatabase } from "../database/database.constants";
import { runAsRole } from "../permissions/actor";
import { ALREADY_MEMBER_MESSAGE } from "../workspace/workspace-creation.service";
import { INVITATION_NOT_FOUND_MESSAGE } from "./team-messages";

export type InvitationState =
	| "valid"
	| "expired"
	| "cancelled"
	| "used"
	| "missing"
	| "wrongEmail"
	| "unverified"
	| "alreadyMember";

export type InvitationView = {
	state: InvitationState;
	organizationName: string | null;
	role: string | null;
	signedInEmail: string | null;
};

export type InvitedTo = {
	id: string;
	organizationName: string;
	role: string;
};

type Viewer = {
	id: string;
	email: string;
	emailVerified: boolean;
	name?: string | null;
};

const STATE_MESSAGE: Record<Exclude<InvitationState, "valid">, string> = {
	expired: "Cette invitation a expiré. Demandez à votre gérant de la renvoyer.",
	cancelled: "Cette invitation a été annulée.",
	used: "Cette invitation a déjà été utilisée.",
	missing: INVITATION_NOT_FOUND_MESSAGE,
	wrongEmail:
		"Cette invitation a été envoyée à une autre adresse. Connectez-vous avec l’adresse invitée.",
	unverified:
		"Votre adresse e-mail n’est pas vérifiée. Connectez-vous avec Google ou avec un code reçu par e-mail.",
	alreadyMember: ALREADY_MEMBER_MESSAGE,
};

function sameAddress(a: string, b: string): boolean {
	return a.trim().toLowerCase() === b.trim().toLowerCase();
}

function stateOf(
	row: { status: string; expiresAt: Date },
	now: Date,
): InvitationState {
	if (row.status === "accepted") return "used";
	if (row.status !== "pending") return "cancelled";
	if (row.expiresAt <= now) return "expired";
	return "valid";
}

@Injectable()
export class InvitationService {
	private readonly logger = new Logger(InvitationService.name);

	constructor(@InjectDatabase() private readonly db: Db) {}

	async view(id: string, viewer: Viewer | null): Promise<InvitationView> {
		const row = await this.db.invitation.findUnique({
			where: { id },
			select: {
				email: true,
				role: true,
				status: true,
				expiresAt: true,
				organization: { select: { name: true } },
			},
		});

		if (!row) {
			return {
				state: "missing",
				organizationName: null,
				role: null,
				signedInEmail: viewer?.email ?? null,
			};
		}

		let state = stateOf(row, new Date());

		if (state === "valid" && viewer) {
			state = await this.viewerState(viewer, row.email);
		}

		return {
			state,
			organizationName: row.organization.name,
			role: row.role ?? "member",
			signedInEmail: viewer?.email ?? null,
		};
	}

	async mine(viewer: Viewer): Promise<InvitedTo[]> {
		if (!viewer.emailVerified) return [];

		const rows = await this.db.invitation.findMany({
			where: {
				status: "pending",
				expiresAt: { gt: new Date() },
				email: { equals: viewer.email.trim(), mode: "insensitive" },
			},
			orderBy: { createdAt: "desc" },
			select: {
				id: true,
				role: true,
				organization: { select: { name: true } },
			},
		});

		return rows.map((row) => ({
			id: row.id,
			organizationName: row.organization.name,
			role: row.role ?? "member",
		}));
	}

	async accept(viewer: Viewer, id: string): Promise<{ slug: string }> {
		const accepted = await this.db.$transaction(async (tx) => {
			await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`workspace-create:${viewer.id}`}))`;

			const [row] = await tx.$queryRaw<
				{
					id: string;
					organizationId: string;
					email: string;
					role: string | null;
					status: string;
					expiresAt: Date;
				}[]
			>`
				SELECT id, "organizationId", email, role, status, "expiresAt"
				FROM "invitation" WHERE id = ${id}
				FOR UPDATE
			`;

			if (!row) throw new NotFoundException(STATE_MESSAGE.missing);

			const state = stateOf(row, new Date());
			if (state !== "valid") throw new ConflictException(STATE_MESSAGE[state]);

			if (!viewer.emailVerified) {
				throw new ForbiddenException(STATE_MESSAGE.unverified);
			}
			if (!sameAddress(viewer.email, row.email)) {
				throw new ForbiddenException(STATE_MESSAGE.wrongEmail);
			}

			const existing = await tx.member.findFirst({
				where: { userId: viewer.id },
				select: { id: true },
			});
			if (existing) throw new ConflictException(ALREADY_MEMBER_MESSAGE);

			const role = row.role === "admin" ? "admin" : "member";
			const memberId = randomUUID();

			await tx.member.create({
				data: {
					id: memberId,
					organizationId: row.organizationId,
					userId: viewer.id,
					role,
					agentEnabled: false,
					createdAt: new Date(),
				},
			});

			await tx.invitation.update({
				where: { id: row.id },
				data: { status: "accepted" },
			});

			await tx.session.updateMany({
				where: { userId: viewer.id },
				data: { activeOrganizationId: row.organizationId },
			});

			await runInTenant(row.organizationId, () =>
				runAsRole(
					role,
					() =>
						recordAudit(tx, {
							action: AuditAction.INVITATION_ACCEPTED,
							entityType: "member",
							entityId: memberId,
							entityLabel: viewer.name ?? viewer.email,
							after: { role, invitationId: row.id },
						}),
					{ userId: viewer.id, name: viewer.name ?? viewer.email },
				),
			);

			return tx.organization.findUniqueOrThrow({
				where: { id: row.organizationId },
				select: { id: true, slug: true },
			});
		});

		this.logger.log({
			message: "Invitation accepted",
			userId: viewer.id,
			organizationId: accepted.id,
		});

		return { slug: accepted.slug };
	}

	private async viewerState(
		viewer: Viewer,
		invited: string,
	): Promise<InvitationState> {
		if (!viewer.emailVerified) return "unverified";
		if (!sameAddress(viewer.email, invited)) return "wrongEmail";

		const member = await this.db.member.findFirst({
			where: { userId: viewer.id },
			select: { id: true },
		});

		return member ? "alreadyMember" : "valid";
	}
}
