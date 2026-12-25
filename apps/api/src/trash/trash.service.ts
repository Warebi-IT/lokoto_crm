import { AuditAction, type Db, type Prisma } from "@crm/db";
import { withDeleted } from "@crm/db/soft-delete";
import { Injectable, NotFoundException } from "@nestjs/common";
import { recordAudit } from "../audit/audit-log";
import { contractLabel } from "../crm/record-removal";
import { InjectDatabase } from "../database/database.constants";
import { assertAllowed } from "../permissions/actor";
import { paginate } from "../trpc/list-input";
import type { TrashListInput, TrashRestoreInput } from "./trash.contracts";

const DELETED = { deletedAt: { not: null } } as const;

const RESTORE_PERMISSION = {
	vehicle: "vehicle.write",
	contact: "client.delete",
	rentalContract: "contract.delete",
} as const;

export type TrashRow = {
	id: string;
	label: string;
	detail: string | null;
	deletedAt: string;
};

@Injectable()
export class TrashService {
	constructor(@InjectDatabase() private readonly db: Db) {}

	async list(
		input: TrashListInput,
	): Promise<{ rows: TrashRow[]; total: number }> {
		assertAllowed("audit.view");
		const page = {
			...paginate(input),
			orderBy: { deletedAt: "desc" as const },
		};

		if (input.kind === "vehicle") {
			const [rows, total] = await this.db.$transaction([
				this.db.vehicle.findMany({
					where: DELETED,
					select: {
						id: true,
						plateNumber: true,
						make: true,
						model: true,
						deletedAt: true,
					},
					...page,
				}),
				this.db.vehicle.count({ where: DELETED }),
			]);
			return {
				rows: rows.map((row) => ({
					id: row.id,
					label: row.plateNumber,
					detail: `${row.make} ${row.model}`,
					deletedAt: stamp(row.deletedAt),
				})),
				total,
			};
		}

		if (input.kind === "contact") {
			const [rows, total] = await this.db.$transaction([
				this.db.contact.findMany({
					where: DELETED,
					select: {
						id: true,
						firstName: true,
						lastName: true,
						phone: true,
						deletedAt: true,
					},
					...page,
				}),
				this.db.contact.count({ where: DELETED }),
			]);
			return {
				rows: rows.map((row) => ({
					id: row.id,
					label: [row.firstName, row.lastName].filter(Boolean).join(" "),
					detail: row.phone,
					deletedAt: stamp(row.deletedAt),
				})),
				total,
			};
		}

		const [rows, total] = await withDeleted(() =>
			this.db.$transaction([
				this.db.rentalContract.findMany({
					where: DELETED,
					select: {
						id: true,
						startDate: true,
						endDate: true,
						deletedAt: true,
						vehicle: { select: { plateNumber: true } },
						contact: { select: { firstName: true, lastName: true } },
					},
					...page,
				}),
				this.db.rentalContract.count({ where: DELETED }),
			]),
		);
		return {
			rows: rows.map((row) => ({
				id: row.id,
				label: contractLabel(row),
				detail: `${row.startDate.toISOString().slice(0, 10)} → ${row.endDate.toISOString().slice(0, 10)}`,
				deletedAt: stamp(row.deletedAt),
			})),
			total,
		};
	}

	async restore(input: TrashRestoreInput): Promise<{ id: string }> {
		assertAllowed(RESTORE_PERMISSION[input.kind]);

		return await this.db.$transaction(async (tx) => {
			const where = { id: input.id, ...DELETED };
			const label = await this.restoreRow(tx, input.kind, where);

			if (label === null) {
				throw new NotFoundException("Cette fiche n’est pas dans la corbeille.");
			}

			await recordAudit(tx, {
				action: AuditAction.RECORD_RESTORED,
				entityType: input.kind,
				entityId: input.id,
				entityLabel: label,
			});

			return { id: input.id };
		});
	}

	private async restoreRow(
		tx: Prisma.TransactionClient,
		kind: TrashRestoreInput["kind"],
		where: { id: string; deletedAt: { not: null } },
	): Promise<string | null> {
		if (kind === "vehicle") {
			const { count } = await tx.vehicle.updateMany({
				where,
				data: { deletedAt: null },
			});
			if (count !== 1) return null;
			const row = await tx.vehicle.findUniqueOrThrow({
				where: { id: where.id },
				select: { plateNumber: true },
			});
			return row.plateNumber;
		}
		if (kind === "contact") {
			const { count } = await tx.contact.updateMany({
				where,
				data: { deletedAt: null },
			});
			if (count !== 1) return null;
			const row = await tx.contact.findUniqueOrThrow({
				where: { id: where.id },
				select: { firstName: true, lastName: true },
			});
			return [row.firstName, row.lastName].filter(Boolean).join(" ");
		}
		const { count } = await tx.rentalContract.updateMany({
			where,
			data: { deletedAt: null },
		});
		if (count !== 1) return null;
		const row = await tx.rentalContract.findUniqueOrThrow({
			where: { id: where.id },
			select: {
				vehicle: { select: { plateNumber: true } },
				contact: { select: { firstName: true, lastName: true } },
			},
		});
		return contractLabel(row);
	}
}

function stamp(value: Date | null): string {
	return (value ?? new Date(0)).toISOString();
}
