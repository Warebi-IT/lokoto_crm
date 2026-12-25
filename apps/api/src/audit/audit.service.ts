import type { Db, Prisma } from "@crm/db";
import { Injectable } from "@nestjs/common";
import { InjectDatabase } from "../database/database.constants";
import { assertAllowed } from "../permissions/actor";
import { paginate } from "../trpc/list-input";
import type { AuditListInput } from "./audit.contracts";

const DAY_MS = 24 * 60 * 60 * 1000;

@Injectable()
export class AuditService {
	constructor(@InjectDatabase() private readonly db: Db) {}

	async list(input: AuditListInput) {
		assertAllowed("audit.view");

		const createdAt: Prisma.DateTimeFilter = {};
		if (input.from) createdAt.gte = new Date(`${input.from}T00:00:00Z`);
		if (input.to)
			createdAt.lt = new Date(
				new Date(`${input.to}T00:00:00Z`).getTime() + DAY_MS,
			);

		const where: Prisma.AuditLogWhereInput = {
			...(input.action ? { action: input.action } : {}),
			...(input.entityType ? { entityType: input.entityType } : {}),
			...(input.entityId ? { entityId: input.entityId } : {}),
			...(input.from || input.to ? { createdAt } : {}),
		};

		const [rows, total] = await this.db.$transaction([
			this.db.auditLog.findMany({
				where,
				orderBy: [{ createdAt: "desc" }, { id: "desc" }],
				...paginate(input),
			}),
			this.db.auditLog.count({ where }),
		]);

		return {
			rows: rows.map((row) => ({
				id: row.id,
				action: row.action,
				entityType: row.entityType,
				entityId: row.entityId,
				entityLabel: row.entityLabel,
				actorName: row.actorName,
				before: row.before as Record<string, unknown> | null,
				after: row.after as Record<string, unknown> | null,
				createdAt: row.createdAt.toISOString(),
			})),
			total,
		};
	}
}
