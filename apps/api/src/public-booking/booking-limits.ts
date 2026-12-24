import { createHash, randomUUID } from "node:crypto";
import type { Db } from "@crm/db";
import { HttpException, HttpStatus } from "@nestjs/common";

export const BOOKING_WINDOW_MS = 60 * 60 * 1000;

export const BOOKINGS_PER_ADDRESS = 5;

export const BOOKINGS_PER_PHONE = 3;

const hashed = (value: string) =>
	createHash("sha256").update(value).digest("hex");

export async function consumeBookingQuota(
	db: Db,
	scope: "ip" | "phone",
	value: string,
): Promise<void> {
	const key = `booking:${scope}:${hashed(value)}`;
	const now = BigInt(Date.now());
	const floor = now - BigInt(BOOKING_WINDOW_MS);
	const rows = await db.$queryRaw<{ count: number }[]>`
		INSERT INTO "rateLimit" ("id", "key", "count", "lastRequest")
		VALUES (${randomUUID()}, ${key}, 1, ${now})
		ON CONFLICT ("key") DO UPDATE SET
			"count" = CASE WHEN "rateLimit"."lastRequest" < ${floor} THEN 1 ELSE "rateLimit"."count" + 1 END,
			"lastRequest" = CASE WHEN "rateLimit"."lastRequest" < ${floor} THEN ${now} ELSE "rateLimit"."lastRequest" END
		RETURNING "count"`;
	const limit = scope === "ip" ? BOOKINGS_PER_ADDRESS : BOOKINGS_PER_PHONE;

	if ((rows[0]?.count ?? 0) > limit) {
		throw new HttpException(
			"Trop de demandes envoyées. Réessayez dans une heure ou appelez l’agence.",
			HttpStatus.TOO_MANY_REQUESTS,
		);
	}
}
