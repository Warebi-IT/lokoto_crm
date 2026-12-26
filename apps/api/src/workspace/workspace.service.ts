import {
	activeOrganizationOf,
	assignableRoles,
	canChangeRole,
	canRenameWorkspace,
	isWorkspaceRole,
	OWNER_ONLY_MESSAGE,
	removalRefusal,
	roleChangeRefusal,
	type WorkspaceRole,
} from "@crm/auth";
import {
	AuditAction,
	type Db,
	OrganizationVerificationStatus,
	type Prisma,
} from "@crm/db";
import { readAgentPricing } from "@crm/db/agent-usage";
import { blobEnabled } from "@crm/db/blob";
import { requireTenant } from "@crm/db/tenant";
import { isOnboarded, markOnboarded, workspaceSlug } from "@crm/db/workspace";
import {
	BadRequestException,
	ConflictException,
	ForbiddenException,
	Injectable,
	Logger,
	NotFoundException,
	ServiceUnavailableException,
} from "@nestjs/common";
import { AgentTriggerService } from "../agent/agent-trigger.service";
import { bridge } from "../agent/bridge";
import { changedFields, recordAudit } from "../audit/audit-log";
import { normalizeDomain } from "../crm/domain";
import { blankToNull, decimalFromCents, toCents } from "../crm/values";
import { InjectDatabase } from "../database/database.constants";
import { assertAllowed } from "../permissions/actor";
import { detectFileType } from "../storage/file-type";
import {
	countsByKey,
	FACET_ALL,
	type ListResult,
	paginate,
	resolveOrderBy,
} from "../trpc/list-input";
import type {
	MemberListInput,
	SetMemberAgentInput,
	SetMemberRoleInput,
	UpdateAgencyProfileInput,
	UpdateWorkspaceInput,
} from "./workspace.contracts";

export interface Workspace {
	id: string;
	slug: string;
	name: string;
	website: string | null;
	city: string | null;
	district: string | null;
	address: string | null;
	phone: string | null;
	marketplaceVisible: boolean;
	publicPageEnabled: boolean;
	openingHours: string | null;
	airportDeliveryFeeCents: number;
	addressDeliveryFeeCents: number;
	vatRate: number;
	ninea: string | null;
	rccm: string | null;
	logo: string | null;
	fileStorage: boolean;
	onboarded: boolean;
	viewerRole: WorkspaceRole | null;
	verificationStatus: OrganizationVerificationStatus;
	verificationReason: string | null;
	verificationMissing: VerificationField[];
	canRename: boolean;
	canChangeRoles: boolean;
	agentEnabled: boolean;
	researchAgent: boolean;
}

export type VerificationField = "phone" | "address" | "registration";

export type FirstSteps = {
	vehicle: boolean;
	informations: boolean;
	member: boolean;
	miseEnLigne: boolean;
};

export const REVIEW_NEEDED_MESSAGE =
	"Ce changement remet votre page publique hors ligne le temps d’une nouvelle vérification par Lokoto.";

export const NOT_VERIFIED_MESSAGE =
	"La page publique et la marketplace s’activent une fois l’entreprise vérifiée par Lokoto.";

function verificationMissing(row: {
	phone: string | null;
	address: string | null;
	ninea: string | null;
	rccm: string | null;
}): VerificationField[] {
	const missing: VerificationField[] = [];
	if (!row.phone?.trim()) missing.push("phone");
	if (!row.address?.trim()) missing.push("address");
	if (!row.ninea?.trim() && !row.rccm?.trim()) missing.push("registration");
	return missing;
}

function sameText(a: string | null | undefined, b: string | null | undefined) {
	return (a ?? "").trim() === (b ?? "").trim();
}

export type Membership =
	| { joined: false }
	| { joined: true; slug: string; onboarded: boolean; canRename: boolean };

export interface WorkspaceMember {
	id: string;
	userId: string;
	name: string;
	email: string;
	image: string | null;
	role: WorkspaceRole;
	agentEnabled: boolean;
	joinedAt: string;
	isViewer: boolean;
	assignableRoles: WorkspaceRole[];
	removable: boolean;
}

export interface AgentUsageSummary {
	pricing: { inputPerMillion: number; outputPerMillion: number };
	month: string;
	totalTokens: number;
	days: { day: string; tokens: number }[];
}

const MEMBER_SELECT = {
	id: true,
	role: true,
	agentEnabled: true,
	createdAt: true,
	userId: true,
	user: { select: { name: true, email: true, image: true } },
} as const;

type MemberRow = Prisma.MemberGetPayload<{ select: typeof MEMBER_SELECT }>;

const SORTABLE: Record<
	string,
	(dir: Prisma.SortOrder) => Prisma.MemberOrderByWithRelationInput
> = {
	name: (dir) => ({ user: { name: dir } }),
	email: (dir) => ({ user: { email: dir } }),
	role: (dir) => ({ role: dir }),
	joinedAt: (dir) => ({ createdAt: dir }),
};

function optionalText(value: string | null | undefined) {
	if (value === undefined) return undefined;
	return value === null ? null : blankToNull(value);
}

function toRole(value: string): WorkspaceRole {
	return isWorkspaceRole(value) ? value : "member";
}

@Injectable()
export class WorkspaceService {
	private readonly logger = new Logger(WorkspaceService.name);

	constructor(
		@InjectDatabase() private readonly db: Db,
		private readonly agent: AgentTriggerService,
	) {}

	async get(userId: string): Promise<Workspace> {
		const row = await this.readWorkspace();

		if (!row) {
			throw new ServiceUnavailableException(
				"Impossible de lire l’agence. Reconnectez-vous dans un instant.",
			);
		}

		const viewer = await this.viewerOf(userId);
		const role = viewer?.role ?? null;

		return {
			id: row.id,
			slug: row.slug,
			name: row.name,
			website: row.website,
			city: row.city,
			district: row.district,
			address: row.address,
			phone: row.phone,
			marketplaceVisible: row.marketplaceVisible,
			publicPageEnabled: row.publicPageEnabled,
			openingHours: row.openingHours,
			airportDeliveryFeeCents: toCents(row.airportDeliveryFee) ?? 0,
			addressDeliveryFeeCents: toCents(row.addressDeliveryFee) ?? 0,
			vatRate: row.vatRate.toNumber(),
			ninea: row.ninea,
			rccm: row.rccm,
			logo: row.logo,
			fileStorage: blobEnabled(),
			onboarded: isOnboarded(row.metadata),
			viewerRole: role,
			verificationStatus: row.verificationStatus,
			verificationReason: row.verificationReason,
			verificationMissing: verificationMissing(row),
			canRename: canRenameWorkspace(role),
			canChangeRoles: canChangeRole(role),
			agentEnabled: viewer?.agentEnabled ?? false,
			researchAgent: bridge() !== null,
		};
	}

	async firstSteps(): Promise<FirstSteps> {
		assertAllowed("team.manage", "Les premiers pas sont réservés aux gérants.");
		const organizationId = requireTenant();

		const [row, vehicles, members, invitations] = await Promise.all([
			this.db.organization.findUniqueOrThrow({
				where: { id: organizationId },
				select: {
					phone: true,
					address: true,
					ninea: true,
					rccm: true,
					verificationStatus: true,
				},
			}),
			this.db.vehicle.count(),
			this.db.member.count({ where: { organizationId } }),
			this.db.invitation.count({
				where: { organizationId, status: { in: ["pending", "accepted"] } },
			}),
		]);

		return {
			vehicle: vehicles > 0,
			informations: verificationMissing(row).length === 0,
			member: members > 1 || invitations > 0,
			miseEnLigne: row.verificationStatus !== "NON_DEMANDEE",
		};
	}

	async membership(userId: string): Promise<Membership> {
		const organizationId = await activeOrganizationOf(userId);

		if (!organizationId) return { joined: false };

		const [row, member] = await Promise.all([
			this.db.organization.findUnique({
				where: { id: organizationId },
				select: { slug: true, metadata: true },
			}),
			this.db.member.findUnique({
				where: { organizationId_userId: { organizationId, userId } },
				select: { role: true },
			}),
		]);

		if (!row) return { joined: false };

		return {
			joined: true,
			slug: row.slug,
			onboarded: isOnboarded(row.metadata),
			canRename: canRenameWorkspace(member ? toRole(member.role) : null),
		};
	}

	async update(
		userId: string,
		input: UpdateWorkspaceInput,
	): Promise<Workspace> {
		const role = await this.roleOf(userId);

		if (!canRenameWorkspace(role)) {
			throw new ForbiddenException("Seul un gérant peut modifier l’agence.");
		}

		const before = await this.db.organization.findUniqueOrThrow({
			where: { id: requireTenant() },
			select: {
				name: true,
				website: true,
				metadata: true,
				verificationStatus: true,
			},
		});

		const typed = input.website?.trim() ?? "";
		const website = typed ? normalizeDomain(typed) : null;

		if (typed && !website) {
			throw new BadRequestException(
				"Ce n’est pas un site web. Saisissez le domaine, par exemple agence.sn.",
			);
		}

		const review =
			before.verificationStatus === OrganizationVerificationStatus.VALIDEE &&
			!sameText(before.name, input.name);

		if (review && !input.acceptReview) {
			throw new ConflictException(REVIEW_NEEDED_MESSAGE);
		}

		await this.db.$transaction(async (tx) => {
			await tx.organization.update({
				where: { id: requireTenant() },
				data: {
					name: input.name,
					slug: workspaceSlug(input.slug ?? input.name),
					website,
					metadata: markOnboarded(before.metadata, new Date()),
					...(review ? this.reviewFields() : {}),
				},
			});

			if (review)
				await this.auditReview(tx, input.name, before.verificationStatus);
		});

		this.logger.log({ message: "Workspace updated", userId });

		if (website && website !== before.website) {
			await this.agent.workspaceChanged(
				website,
				before.website
					? "The company using this CRM changed its website"
					: "The company using this CRM said what its website is",
			);
		}

		return this.get(userId);
	}

	async requestVerification(userId: string): Promise<Workspace> {
		assertAllowed(
			"agency.manage",
			"Seul un gérant peut demander la vérification de l’entreprise.",
		);

		await this.db.$transaction(async (tx) => {
			const [row] = await tx.$queryRaw<
				{
					name: string;
					phone: string | null;
					address: string | null;
					ninea: string | null;
					rccm: string | null;
					verificationStatus: OrganizationVerificationStatus;
				}[]
			>`
				SELECT name, phone, address, ninea, rccm, "verificationStatus"
				FROM "organization" WHERE id = ${requireTenant()} FOR UPDATE
			`;

			if (!row) throw new NotFoundException("Agence introuvable.");

			if (row.verificationStatus === OrganizationVerificationStatus.SUSPENDUE) {
				throw new ForbiddenException(
					"Votre entreprise est suspendue : vous ne pouvez pas demander de vérification. Contactez Lokoto.",
				);
			}

			if (
				row.verificationStatus === OrganizationVerificationStatus.EN_ATTENTE
			) {
				throw new ConflictException(
					"Votre demande est déjà en cours d’examen.",
				);
			}

			if (row.verificationStatus === OrganizationVerificationStatus.VALIDEE) {
				throw new ConflictException("Votre entreprise est déjà vérifiée.");
			}

			if (verificationMissing(row).length > 0) {
				throw new BadRequestException(
					"Renseignez le téléphone, l’adresse, et le NINEA ou le RCCM avant de demander la vérification.",
				);
			}

			await tx.organization.update({
				where: { id: requireTenant() },
				data: {
					verificationStatus: OrganizationVerificationStatus.EN_ATTENTE,
					verificationReason: null,
				},
			});

			await recordAudit(tx, {
				action: AuditAction.VERIFICATION_STATUS_CHANGED,
				entityType: "agency",
				entityId: requireTenant(),
				entityLabel: row.name,
				before: { verificationStatus: row.verificationStatus },
				after: {
					verificationStatus: OrganizationVerificationStatus.EN_ATTENTE,
				},
			});
		});

		this.logger.log({ message: "Verification requested", userId });

		return this.get(userId);
	}

	private reviewFields() {
		return {
			verificationStatus: OrganizationVerificationStatus.EN_ATTENTE,
			verificationReason: null,
			publicPageEnabled: false,
			marketplaceVisible: false,
		};
	}

	private async auditReview(
		tx: Prisma.TransactionClient,
		name: string,
		before: OrganizationVerificationStatus,
	) {
		await recordAudit(tx, {
			action: AuditAction.VERIFICATION_STATUS_CHANGED,
			entityType: "agency",
			entityId: requireTenant(),
			entityLabel: name,
			before: { verificationStatus: before },
			after: {
				verificationStatus: OrganizationVerificationStatus.EN_ATTENTE,
				publicPageEnabled: false,
			},
		});
	}

	async updateProfile(
		userId: string,
		input: UpdateAgencyProfileInput,
	): Promise<Workspace> {
		assertAllowed("agency.manage", "Seul un gérant peut modifier l’agence.");

		const current = await this.db.organization.findUniqueOrThrow({
			where: { id: requireTenant() },
			select: {
				name: true,
				airportDeliveryFee: true,
				addressDeliveryFee: true,
				vatRate: true,
				ninea: true,
				rccm: true,
				publicPageEnabled: true,
				marketplaceVisible: true,
				verificationStatus: true,
			},
		});

		const verified =
			current.verificationStatus === OrganizationVerificationStatus.VALIDEE;
		const turningOn =
			(input.publicPageEnabled === true && !current.publicPageEnabled) ||
			(input.marketplaceVisible === true && !current.marketplaceVisible);

		if (turningOn && !verified) {
			throw new ForbiddenException(NOT_VERIFIED_MESSAGE);
		}

		const review =
			verified &&
			((input.ninea !== undefined && !sameText(current.ninea, input.ninea)) ||
				(input.rccm !== undefined && !sameText(current.rccm, input.rccm)));

		if (review && !input.acceptReview) {
			throw new ConflictException(REVIEW_NEEDED_MESSAGE);
		}
		const change = changedFields(current, {
			airportDeliveryFee:
				decimalFromCents(input.airportDeliveryFeeCents) ?? undefined,
			addressDeliveryFee:
				decimalFromCents(input.addressDeliveryFeeCents) ?? undefined,
			vatRate: input.vatRate,
		});

		await this.db.$transaction(async (tx) => {
			if (change) {
				await recordAudit(tx, {
					action: AuditAction.RATE_CHANGED,
					entityType: "agency",
					entityId: requireTenant(),
					entityLabel: current.name,
					before: change.before,
					after: change.after,
				});
			}

			await tx.organization.update({
				where: { id: requireTenant() },
				data: {
					city: optionalText(input.city),
					district: optionalText(input.district),
					address: optionalText(input.address),
					phone: optionalText(input.phone),
					marketplaceVisible: input.marketplaceVisible,
					publicPageEnabled: input.publicPageEnabled,
					openingHours: optionalText(input.openingHours),
					airportDeliveryFee:
						decimalFromCents(input.airportDeliveryFeeCents) ?? undefined,
					addressDeliveryFee:
						decimalFromCents(input.addressDeliveryFeeCents) ?? undefined,
					vatRate: input.vatRate,
					ninea: optionalText(input.ninea),
					rccm: optionalText(input.rccm),
					...(review ? this.reviewFields() : {}),
				},
			});

			if (review) {
				await this.auditReview(tx, current.name, current.verificationStatus);
			}
		});

		this.logger.log({ message: "Agency profile updated", userId });

		return this.get(userId);
	}

	async uploadLogo(userId: string, file: { buffer: Buffer; mimetype: string }) {
		if (!canRenameWorkspace(await this.roleOf(userId))) {
			throw new ForbiddenException("Seul un gérant peut modifier l’agence.");
		}
		if (!blobEnabled()) {
			return { stored: false as const, reason: "storage_unavailable" };
		}

		const detected = detectFileType(file.buffer);
		if (detected !== "image/png" && detected !== "image/jpeg") {
			throw new BadRequestException(
				"Ce fichier n’est pas une vraie image PNG ou JPG. Choisissez un autre fichier.",
			);
		}
		const extension = detected === "image/png" ? "png" : "jpg";
		const { put } = await import("@vercel/blob");
		const blob = await put(
			`agencies/${requireTenant()}/logo.${extension}`,
			file.buffer,
			{ access: "public", contentType: detected, addRandomSuffix: true },
		);

		await this.db.organization.update({
			where: { id: requireTenant() },
			data: { logo: blob.url },
		});

		return { stored: true as const, url: blob.url };
	}

	async members(
		userId: string,
		input: MemberListInput,
	): Promise<ListResult<WorkspaceMember>> {
		const where = this.buildWhere(input);
		const { skip, take } = paginate(input);
		const viewerRole = await this.roleOf(userId);

		const [rows, total, roles] = await Promise.all([
			this.db.member.findMany({
				where,
				skip,
				take,
				select: MEMBER_SELECT,
				orderBy: resolveOrderBy(input, SORTABLE, { createdAt: "asc" }),
			}),
			this.db.member.count({ where }),
			this.db.member.groupBy({
				by: ["role"],
				where: this.searchWhere(input.q),
				_count: { _all: true },
			}),
		]);

		return {
			rows: rows.map((row) => this.toMember(row, userId, viewerRole)),
			total,
			facetCounts: { role: countsByKey(roles, "role") },
		};
	}

	async setMemberRole(
		userId: string,
		input: SetMemberRoleInput,
	): Promise<WorkspaceMember> {
		const organizationId = requireTenant();

		const updated = await this.db.$transaction(async (tx) => {
			const locked = await tx.$queryRaw<
				{ id: string; userId: string; role: string }[]
			>`
				SELECT id, "userId", role FROM "member"
				WHERE "organizationId" = ${organizationId}
					AND (id = ${input.memberId} OR "userId" = ${userId})
				ORDER BY id
				FOR UPDATE
			`;

			const actor = locked.find((row) => row.userId === userId);
			const target = locked.find((row) => row.id === input.memberId);

			const refusal = roleChangeRefusal(
				actor?.role,
				target?.role ?? "member",
				input.role,
			);

			if (!actor || (refusal && refusal !== OWNER_ONLY_MESSAGE)) {
				throw new ForbiddenException(
					"Seul un propriétaire ou un gérant peut changer le rôle d’un membre.",
				);
			}

			if (!target) {
				throw new NotFoundException(
					"Cette personne ne fait pas partie de l’agence.",
				);
			}

			if (refusal) throw new ForbiddenException(refusal);

			if (target.role === "owner" && input.role !== "owner") {
				await this.assertAnotherOwner(tx, organizationId);
			}

			const changed = await tx.member.update({
				where: { id: target.id },
				data: { role: input.role },
				select: MEMBER_SELECT,
			});

			if (target.role !== input.role) {
				await recordAudit(tx, {
					action: AuditAction.ROLE_CHANGED,
					entityType: "member",
					entityId: target.id,
					entityLabel: changed.user.name,
					before: { role: target.role },
					after: { role: input.role },
				});
			}

			return changed;
		});

		this.logger.log({
			message: "Workspace role changed",
			userId,
			memberId: updated.id,
			role: input.role,
		});

		return this.toMember(updated, userId);
	}

	private async assertAnotherOwner(
		tx: Prisma.TransactionClient,
		organizationId: string,
	): Promise<void> {
		const owners = await tx.$queryRaw<{ id: string }[]>`
			SELECT id FROM "member"
			WHERE "organizationId" = ${organizationId} AND role = 'owner'
			FOR UPDATE
		`;

		if (owners.length <= 1) {
			throw new ForbiddenException(
				"L’agence doit avoir un propriétaire. Désignez-en un autre d’abord.",
			);
		}
	}

	async setMemberAgent(
		userId: string,
		input: SetMemberAgentInput,
	): Promise<WorkspaceMember> {
		const role = await this.roleOf(userId);

		if (!canChangeRole(role)) {
			throw new ForbiddenException(
				"Seul un gérant peut activer ou désactiver l’agent de recherche.",
			);
		}

		const target = await this.db.member.findFirst({
			where: { id: input.memberId, organizationId: requireTenant() },
			select: { id: true },
		});

		if (!target) {
			throw new NotFoundException(
				"Cette personne ne fait pas partie de l’agence.",
			);
		}

		const updated = await this.db.member.update({
			where: { id: target.id },
			data: { agentEnabled: input.enabled },
			select: MEMBER_SELECT,
		});

		this.logger.log({
			message: "Research agent access changed",
			userId,
			memberId: updated.id,
			enabled: input.enabled,
		});

		return this.toMember(updated, userId);
	}

	async agentUsage(userId: string): Promise<AgentUsageSummary> {
		const role = await this.roleOf(userId);

		if (!canChangeRole(role)) {
			throw new ForbiddenException(
				"Seul un gérant peut consulter le coût de l’agent de recherche.",
			);
		}

		const now = new Date();
		const start = new Date(
			Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1),
		);
		const end = new Date(
			Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1),
		);

		const [pricing, rows] = await Promise.all([
			readAgentPricing(this.db),
			this.db.$queryRaw<{ day: Date; tokens: bigint }[]>`
				SELECT date_trunc('day', "createdAt" AT TIME ZONE 'UTC') AS day,
					SUM("totalTokens") AS tokens
				FROM "agentUsage"
				WHERE "createdAt" >= ${start} AND "createdAt" < ${end}
					AND "userId" IN (
						SELECT "userId" FROM "member"
						WHERE "organizationId" = ${requireTenant()}
					)
				GROUP BY 1
			`,
		]);

		const byDay = new Map(
			rows.map((row) => [
				row.day.toISOString().slice(0, 10),
				Number(row.tokens),
			]),
		);
		const lastDay = Math.min(
			now.getUTCDate(),
			new Date(end.getTime() - 1).getUTCDate(),
		);
		const days = Array.from({ length: lastDay }, (_, index) => {
			const day = new Date(start.getTime() + index * 86_400_000)
				.toISOString()
				.slice(0, 10);
			return { day, tokens: byDay.get(day) ?? 0 };
		});

		return {
			pricing,
			month: start.toISOString().slice(0, 7),
			totalTokens: days.reduce((sum, entry) => sum + entry.tokens, 0),
			days,
		};
	}

	private toMember(
		row: MemberRow,
		userId: string,
		viewerRole: WorkspaceRole | null = null,
	): WorkspaceMember {
		const role = toRole(row.role);
		const isViewer = row.userId === userId;

		return {
			id: row.id,
			userId: row.userId,
			name: row.user.name,
			email: row.user.email,
			image: row.user.image,
			role,
			agentEnabled: row.agentEnabled,
			joinedAt: row.createdAt.toISOString(),
			isViewer,
			assignableRoles: assignableRoles(viewerRole, role),
			removable: !isViewer && removalRefusal(viewerRole, role) === null,
		};
	}

	private searchWhere(q: string): Prisma.MemberWhereInput {
		const term = q.trim();
		const where: Prisma.MemberWhereInput = { organizationId: requireTenant() };

		if (term) {
			where.user = {
				OR: [
					{ name: { contains: term, mode: "insensitive" } },
					{ email: { contains: term, mode: "insensitive" } },
				],
			};
		}

		return where;
	}

	private buildWhere(input: MemberListInput): Prisma.MemberWhereInput {
		const where = this.searchWhere(input.q);

		if (input.role !== FACET_ALL) {
			where.role = input.role;
		}

		return where;
	}

	private async readWorkspace() {
		return this.db.organization.findUnique({
			where: { id: requireTenant() },
			select: {
				id: true,
				slug: true,
				name: true,
				website: true,
				city: true,
				district: true,
				address: true,
				phone: true,
				marketplaceVisible: true,
				publicPageEnabled: true,
				openingHours: true,
				airportDeliveryFee: true,
				addressDeliveryFee: true,
				vatRate: true,
				ninea: true,
				rccm: true,
				logo: true,
				metadata: true,
				verificationStatus: true,
				verificationReason: true,
			},
		});
	}

	private async viewerOf(userId: string) {
		const member = await this.db.member.findUnique({
			where: {
				organizationId_userId: { organizationId: requireTenant(), userId },
			},
			select: { role: true, agentEnabled: true },
		});

		return member
			? { role: toRole(member.role), agentEnabled: member.agentEnabled }
			: null;
	}

	private async roleOf(userId: string): Promise<WorkspaceRole | null> {
		const member = await this.db.member.findUnique({
			where: {
				organizationId_userId: { organizationId: requireTenant(), userId },
			},
			select: { role: true },
		});

		return member ? toRole(member.role) : null;
	}
}
