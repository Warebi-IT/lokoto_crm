import { WORKSPACE_ROLES } from "@crm/auth";
import { MAX_SLUG } from "@crm/db/workspace";
import { z } from "zod";
import { listInput } from "../trpc/list-input";

export const memberListInput = listInput.extend({
	role: z.string().default("all"),
});

export type MemberListInput = z.infer<typeof memberListInput>;

export const updateWorkspaceInput = z.object({
	name: z.string().trim().min(1).max(120),
	website: z.string().trim().max(255).optional(),
	acceptReview: z.boolean().optional(),
	slug: z
		.string()
		.trim()
		.min(1)
		.max(MAX_SLUG)
		.regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
		.refine((value) => value !== "a", "Cet identifiant est réservé.")
		.optional(),
});

const profileText = (max: number) =>
	z.string().trim().max(max).nullable().optional();

const deliveryFee = z
	.number()
	.int()
	.min(0)
	.multipleOf(100, "Les montants en francs CFA n’ont pas de décimales.");

export const updateAgencyProfileInput = z.object({
	city: profileText(80),
	district: profileText(80),
	address: profileText(255),
	phone: z
		.string()
		.trim()
		.max(20, "Le numéro de téléphone est limité à 20 caractères.")
		.regex(/^\+?[0-9 ().-]*$/, "Ce numéro de téléphone n’est pas valide.")
		.nullable()
		.optional(),
	marketplaceVisible: z.boolean().optional(),
	publicPageEnabled: z.boolean().optional(),
	openingHours: profileText(300),
	airportDeliveryFeeCents: deliveryFee.optional(),
	addressDeliveryFeeCents: deliveryFee.optional(),
	vatRate: z
		.number()
		.min(0, "Le taux de TVA ne peut pas être négatif.")
		.max(100, "Le taux de TVA ne dépasse pas 100 %.")
		.optional(),
	ninea: profileText(40),
	rccm: profileText(60),
	acceptReview: z.boolean().optional(),
});

export type UpdateAgencyProfileInput = z.infer<typeof updateAgencyProfileInput>;

export const setMemberRoleInput = z.object({
	memberId: z.string().min(1),
	role: z.enum(WORKSPACE_ROLES),
});

export type UpdateWorkspaceInput = z.infer<typeof updateWorkspaceInput>;
export type SetMemberRoleInput = z.infer<typeof setMemberRoleInput>;

export const setMemberAgentInput = z.object({
	memberId: z.string().min(1),
	enabled: z.boolean(),
});

export type SetMemberAgentInput = z.infer<typeof setMemberAgentInput>;

export const createWorkspaceInput = z.object({
	name: z
		.string()
		.trim()
		.min(2, "Le nom compte au moins 2 caractères.")
		.max(120, "Le nom compte au plus 120 caractères."),
	city: z
		.string()
		.trim()
		.min(1, "Indiquez la ville de l’entreprise.")
		.max(80, "La ville compte au plus 80 caractères."),
	phone: z
		.string()
		.trim()
		.min(1, "Indiquez le téléphone de l’entreprise.")
		.max(20, "Le numéro de téléphone est limité à 20 caractères.")
		.regex(/^\+?[0-9 ().-]*$/, "Ce numéro de téléphone n’est pas valide."),
	termsAccepted: z.literal(true, {
		error: "Acceptez les conditions d’utilisation pour continuer.",
	}),
	ninea: z.string().trim().max(40).optional(),
	rccm: z.string().trim().max(60).optional(),
});

export type CreateWorkspaceInput = z.infer<typeof createWorkspaceInput>;
