import { type AuditAction, Prisma } from "@crm/db";
import { currentActor } from "../permissions/actor";

export const AUDIT_FORBIDDEN_KEYS: ReadonlySet<string> = new Set([
	"identityDocumentNumber",
	"licenseNumber",
	"password",
	"signatureData",
	"url",
	"documentUrl",
	"contractDocumentUrl",
	"token",
	"secret",
]);

type Writer = Pick<Prisma.TransactionClient, "auditLog">;

export type AuditEntry = {
	action: AuditAction;
	entityType:
		| "vehicle"
		| "contact"
		| "rentalContract"
		| "category"
		| "invoice"
		| "agency"
		| "member"
		| "invitation";
	entityId: string;
	entityLabel?: string | null;
	before?: Record<string, unknown> | null;
	after?: Record<string, unknown> | null;
};

export function auditValue(value: unknown): unknown {
	if (value === null || value === undefined) return null;
	if (value instanceof Date) return value.toISOString();
	if (Prisma.Decimal.isDecimal(value)) return value.toString();
	if (Array.isArray(value)) return value.map(auditValue);
	if (typeof value === "object")
		return auditFields(value as Record<string, unknown>);
	return value;
}

export function auditFields(
	fields: Record<string, unknown> | null | undefined,
): Record<string, unknown> | null {
	if (!fields) return null;
	const kept: Record<string, unknown> = {};
	for (const [key, value] of Object.entries(fields)) {
		if (AUDIT_FORBIDDEN_KEYS.has(key) || value === undefined) continue;
		kept[key] = auditValue(value);
	}
	return kept;
}

export function changedFields(
	before: Record<string, unknown>,
	after: Record<string, unknown>,
): { before: Record<string, unknown>; after: Record<string, unknown> } | null {
	const was: Record<string, unknown> = {};
	const now: Record<string, unknown> = {};
	for (const key of Object.keys(after)) {
		const left = auditValue(before[key]);
		const right = auditValue(after[key]);
		if (
			after[key] === undefined ||
			JSON.stringify(left) === JSON.stringify(right)
		)
			continue;
		was[key] = left;
		now[key] = right;
	}
	return Object.keys(now).length > 0 ? { before: was, after: now } : null;
}

export async function recordAudit(
	db: Writer,
	entry: AuditEntry,
): Promise<void> {
	const actor = currentActor();
	const before = auditFields(entry.before);
	const after = auditFields(entry.after);
	await db.auditLog.create({
		data: {
			actorUserId: actor.userId,
			actorName: actor.name,
			action: entry.action,
			entityType: entry.entityType,
			entityId: entry.entityId,
			entityLabel: entry.entityLabel ?? null,
			before: (before as Prisma.InputJsonObject | null) ?? Prisma.DbNull,
			after: (after as Prisma.InputJsonObject | null) ?? Prisma.DbNull,
		},
	});
}
