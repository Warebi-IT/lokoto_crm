import { createHash, randomUUID } from "node:crypto";
import { db } from "@crm/db";

export const hashedKey = (scope: string, value: string) =>
	`${scope}:${createHash("sha256").update(value).digest("hex")}`;

export async function consumeQuota(
	key: string,
	windowMs: number,
	limit: number,
): Promise<boolean> {
	const now = BigInt(Date.now());
	const floor = now - BigInt(windowMs);
	const rows = await db.$queryRaw<{ count: number }[]>`
		INSERT INTO "rateLimit" ("id", "key", "count", "lastRequest")
		VALUES (${randomUUID()}, ${key}, 1, ${now})
		ON CONFLICT ("key") DO UPDATE SET
			"count" = CASE WHEN "rateLimit"."lastRequest" < ${floor} THEN 1 ELSE "rateLimit"."count" + 1 END,
			"lastRequest" = CASE WHEN "rateLimit"."lastRequest" < ${floor} THEN ${now} ELSE "rateLimit"."lastRequest" END
		RETURNING "count"`;

	return (rows[0]?.count ?? 0) <= limit;
}
