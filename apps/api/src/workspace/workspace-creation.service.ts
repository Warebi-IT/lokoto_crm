import { randomUUID } from "node:crypto";
import {
	consumeQuota,
	hashedKey,
	mayCreateOrganization,
	TERMS_VERSION,
} from "@crm/auth";
import { AuditAction, type Db, Prisma } from "@crm/db";
import { normalizePhone } from "@crm/db/phone";
import { runInTenant } from "@crm/db/tenant";
import { markOnboarded, workspaceSlug } from "@crm/db/workspace";
import {
	BadRequestException,
	ConflictException,
	ForbiddenException,
	HttpException,
	HttpStatus,
	Injectable,
	Logger,
} from "@nestjs/common";
import { recordAudit } from "../audit/audit-log";
import { blankToNull } from "../crm/values";
import { InjectDatabase } from "../database/database.constants";
import { runAsRole } from "../permissions/actor";
import type { CreateWorkspaceInput } from "./workspace.contracts";

export const CREATIONS_PER_IP = 5;

export const CREATION_WINDOW_MS = 60 * 60 * 1000;

export const ALREADY_MEMBER_MESSAGE =
	"Votre compte fait déjà partie d’une entreprise. Une personne ne peut appartenir qu’à une seule entreprise.";

const SLUG_ATTEMPTS = 20;

export type CreatedWorkspace = { id: string; slug: string };

function isUniqueViolation(error: unknown): boolean {
	return (
		error instanceof Prisma.PrismaClientKnownRequestError &&
		error.code === "P2002"
	);
}

@Injectable()
export class WorkspaceCreationService {
	private readonly logger = new Logger(WorkspaceCreationService.name);

	constructor(@InjectDatabase() private readonly db: Db) {}

	async create(
		user: { id: string; email: string; name?: string | null },
		input: CreateWorkspaceInput,
		ip: string,
	): Promise<CreatedWorkspace> {
		if (!mayCreateOrganization(user.email)) {
			throw new ForbiddenException(
				"Les inscriptions ne sont pas encore ouvertes. Vous pouvez rejoindre une entreprise qui vous invite.",
			);
		}

		const phone = normalizePhone(input.phone);
		if (!phone) {
			throw new BadRequestException(
				"Ce numéro de téléphone n’est pas valide. Exemple : 77 123 45 67.",
			);
		}

		if (
			!(await consumeQuota(
				hashedKey("workspace-create:ip", ip),
				CREATION_WINDOW_MS,
				CREATIONS_PER_IP,
			))
		) {
			throw new HttpException(
				"Trop d’entreprises créées depuis cette connexion. Réessayez dans une heure.",
				HttpStatus.TOO_MANY_REQUESTS,
			);
		}

		const base = workspaceSlug(input.name);

		for (let attempt = 0; attempt < SLUG_ATTEMPTS; attempt++) {
			try {
				const created = await this.insert(user, input, phone, base);
				this.logger.log({
					message: "Workspace created",
					userId: user.id,
					organizationId: created.id,
				});
				return created;
			} catch (error) {
				if (!isUniqueViolation(error)) throw error;
			}
		}

		throw new ConflictException(
			"Impossible de choisir une adresse pour cette entreprise. Réessayez avec un nom un peu différent.",
		);
	}

	private async insert(
		user: { id: string; email: string; name?: string | null },
		input: CreateWorkspaceInput,
		phone: string,
		base: string,
	): Promise<CreatedWorkspace> {
		return this.db.$transaction(async (tx) => {
			await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`workspace-create:${user.id}`}))`;

			const existing = await tx.member.findFirst({
				where: { userId: user.id },
				select: { id: true },
			});

			if (existing) throw new ConflictException(ALREADY_MEMBER_MESSAGE);

			const slug = await this.freeSlug(tx, base);
			const id = randomUUID();
			const now = new Date();

			await tx.organization.create({
				data: {
					id,
					name: input.name,
					slug,
					createdAt: now,
					metadata: markOnboarded(null, now),
					city: input.city,
					phone,
					ninea: blankToNull(input.ninea ?? ""),
					rccm: blankToNull(input.rccm ?? ""),
					termsAcceptedAt: now,
					termsVersion: TERMS_VERSION,
					termsAcceptedById: user.id,
				},
			});

			await tx.member.create({
				data: {
					id: randomUUID(),
					organizationId: id,
					userId: user.id,
					role: "owner",
					agentEnabled: false,
					createdAt: now,
				},
			});

			await tx.session.updateMany({
				where: { userId: user.id },
				data: { activeOrganizationId: id },
			});

			await runInTenant(id, () =>
				runAsRole(
					"owner",
					() =>
						recordAudit(tx, {
							action: AuditAction.ORGANIZATION_CREATED,
							entityType: "agency",
							entityId: id,
							entityLabel: input.name,
							after: { name: input.name, city: input.city, slug },
						}),
					{ userId: user.id, name: user.name ?? null },
				),
			);

			return { id, slug };
		});
	}

	private async freeSlug(
		tx: Prisma.TransactionClient,
		base: string,
	): Promise<string> {
		const taken = await tx.organization.findMany({
			where: { OR: [{ slug: base }, { slug: { startsWith: `${base}-` } }] },
			select: { slug: true },
		});
		const used = new Set(taken.map((row) => row.slug));

		if (!used.has(base)) return base;

		for (let suffix = 2; ; suffix++) {
			const candidate = `${base}-${suffix}`;
			if (!used.has(candidate)) return candidate;
		}
	}
}
