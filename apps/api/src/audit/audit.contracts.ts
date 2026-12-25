import { AuditAction } from "@crm/db";
import { z } from "zod";

export const auditListInput = z
	.object({
		action: z.enum(AuditAction).optional(),
		entityType: z.string().max(40).optional(),
		entityId: z.string().max(64).optional(),
		from: z.iso.date().optional(),
		to: z.iso.date().optional(),
		page: z.number().int().min(1).default(1),
		pageSize: z.number().int().min(1).max(100).default(25),
	})
	.strict();

export type AuditListInput = z.infer<typeof auditListInput>;
