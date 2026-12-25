import { HandoverPlace } from "@crm/db";
import { z } from "zod";

const isoDay = z
	.string()
	.regex(/^\d{4}-\d{2}-\d{2}$/, "Cette date n’est pas valide.");

const time = z
	.string()
	.regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Cette heure n’est pas valide.");

const slug = z.string().trim().min(1).max(120);

const place = z.enum([HandoverPlace.AGENCY, HandoverPlace.AIRPORT]);

const name = z
	.string()
	.trim()
	.min(1, "Ce champ est obligatoire.")
	.max(80)
	.regex(/^[^<>\r\n]+$/, "Ce champ contient des caractères refusés.");

export const publicCatalogueInput = z.object({
	slug,
	from: isoDay.optional(),
	to: isoDay.optional(),
});

export type PublicCatalogueInput = z.infer<typeof publicCatalogueInput>;

export const publicVehicleInput = publicCatalogueInput.extend({
	vehicleId: z.string().min(1).max(40),
});

export type PublicVehicleInput = z.infer<typeof publicVehicleInput>;

export const publicRequestInput = z.object({
	slug,
	vehicleId: z.string().min(1).max(40),
	from: isoDay,
	to: isoDay,
	pickupTime: time.optional(),
	returnTime: time.optional(),
	pickupPlace: place.default(HandoverPlace.AGENCY),
	returnPlace: place.default(HandoverPlace.AGENCY),
	flightNumber: z.string().trim().max(20).optional(),
	firstName: name,
	lastName: name,
	phone: z
		.string()
		.trim()
		.max(20)
		.regex(/^\+?[0-9 ().-]{6,}$/, "Ce numéro de téléphone n’est pas valide."),
	email: z.email("Cette adresse e-mail n’est pas valide.").max(120).optional(),
	withDriver: z.boolean().default(false),
	consent: z.literal(true, {
		error: "Acceptez le traitement de vos données pour envoyer la demande.",
	}),
	note: z.string().trim().max(500).optional(),
	company: z.string().max(200).optional(),
});

export type PublicRequestInput = z.infer<typeof publicRequestInput>;
