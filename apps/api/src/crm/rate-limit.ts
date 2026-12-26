import { randomUUID } from "node:crypto";
import type { Db } from "@crm/db";
import { HttpException, HttpStatus } from "@nestjs/common";
import { getRequestContext } from "../logging/request-context";

export const HEAVY_WORK_WINDOW_MS = 10 * 60 * 1000;

export const HEAVY_WORK_PER_USER = 30;

export const HEAVY_WORK_MESSAGE =
	"Trop de documents demandés en peu de temps. Réessayez dans quelques minutes.";

export async function consumeQuota(
	db: Db,
	key: string,
	limit: number,
	windowMs: number,
	message: string,
): Promise<void> {
	const now = BigInt(Date.now());
	const floor = now - BigInt(windowMs);
	const rows = await db.$queryRaw<{ count: number }[]>`
		INSERT INTO "rateLimit" ("id", "key", "count", "lastRequest")
		VALUES (${randomUUID()}, ${key}, 1, ${now})
		ON CONFLICT ("key") DO UPDATE SET
			"count" = CASE WHEN "rateLimit"."lastRequest" < ${floor} THEN 1 ELSE "rateLimit"."count" + 1 END,
			"lastRequest" = CASE WHEN "rateLimit"."lastRequest" < ${floor} THEN ${now} ELSE "rateLimit"."lastRequest" END
		RETURNING "count"`;

	if ((rows[0]?.count ?? 0) > limit) {
		throw new HttpException(message, HttpStatus.TOO_MANY_REQUESTS);
	}
}

export async function limitHeavyWork(db: Db): Promise<void> {
	const userId = getRequestContext()?.userId;
	if (!userId) return;

	await consumeQuota(
		db,
		`heavy:${userId}`,
		HEAVY_WORK_PER_USER,
		HEAVY_WORK_WINDOW_MS,
		HEAVY_WORK_MESSAGE,
	);
}
