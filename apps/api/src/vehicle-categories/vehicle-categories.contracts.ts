import { z } from "zod";
import { amountCents } from "../currency/currency.contracts";

const categoryFields = {
	name: z
		.string()
		.trim()
		.min(1, "Une catégorie a besoin d’un nom.")
		.max(60, "Le nom est limité à 60 caractères."),
	description: z.string().trim().max(500).nullable().optional(),
	dailyRateCents: amountCents.refine(
		(value) => value > 0,
		"Le tarif journalier doit être supérieur à zéro.",
	),
	depositAmountCents: amountCents,
	driverDailySupplementCents: amountCents.default(0),
	mileageIncludedPerDay: z.number().int().min(0).nullable().optional(),
};

export const vehicleCategoryCreateInput = z.object(categoryFields);

export type VehicleCategoryCreateInput = z.infer<
	typeof vehicleCategoryCreateInput
>;

export const vehicleCategoryUpdateArgs = z.object({
	id: z.string(),
	data: z.object(categoryFields).partial().extend({
		driverDailySupplementCents: amountCents.optional(),
	}),
});

export type VehicleCategoryUpdateInput = z.infer<
	typeof vehicleCategoryUpdateArgs
>["data"];
