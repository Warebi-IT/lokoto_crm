import { createHash } from "node:crypto";
import type { Db } from "@crm/db";
import { consumeQuota } from "../crm/rate-limit";

export const BOOKING_WINDOW_MS = 60 * 60 * 1000;

export const BOOKINGS_PER_ADDRESS = 5;

export const BOOKINGS_PER_PHONE = 3;

export const PENDING_ONLINE_REQUESTS_PER_AGENCY = 20;

export const TOO_MANY_PENDING_MESSAGE =
	"L’agence a déjà beaucoup de demandes en attente. Appelez-la directement pour réserver.";

const hashed = (value: string) =>
	createHash("sha256").update(value).digest("hex");

export async function consumeBookingQuota(
	db: Db,
	scope: "ip" | "phone",
	value: string,
): Promise<void> {
	await consumeQuota(
		db,
		`booking:${scope}:${hashed(value)}`,
		scope === "ip" ? BOOKINGS_PER_ADDRESS : BOOKINGS_PER_PHONE,
		BOOKING_WINDOW_MS,
		"Trop de demandes envoyées. Réessayez dans une heure ou appelez l’agence.",
	);
}
