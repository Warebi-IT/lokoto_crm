import { z } from "zod";

export const INVITABLE_ROLES = ["admin", "member"] as const;

export const inviteMemberInput = z.object({
	email: z.string().trim().toLowerCase().email().max(254),
	role: z.enum(INVITABLE_ROLES).default("member"),
});

export const invitationIdInput = z.object({
	id: z.string().min(1).max(128),
});

export const removeMemberInput = z.object({
	memberId: z.string().min(1),
});

export type InviteMemberInput = z.infer<typeof inviteMemberInput>;
