import { z } from "zod";

export const TRASH_KINDS = ["vehicle", "contact", "rentalContract"] as const;

export const trashListInput = z
	.object({
		kind: z.enum(TRASH_KINDS),
		page: z.number().int().min(1).default(1),
		pageSize: z.number().int().min(1).max(100).default(25),
	})
	.strict();

export const trashRestoreInput = z
	.object({ kind: z.enum(TRASH_KINDS), id: z.string().min(1).max(64) })
	.strict();

export type TrashListInput = z.infer<typeof trashListInput>;
export type TrashRestoreInput = z.infer<typeof trashRestoreInput>;
