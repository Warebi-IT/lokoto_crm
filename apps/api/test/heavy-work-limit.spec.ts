import { afterAll, describe, expect, it } from "bun:test";
import { db } from "@crm/db";
import type { HttpException } from "@nestjs/common";
import { HEAVY_WORK_PER_USER, limitHeavyWork } from "../src/crm/rate-limit";
import { runInRequestContext } from "../src/logging/request-context";
import { rejectionOf } from "./rejection";

const userId = `${process.env.TEST_RUN_ID ?? "heavy"}-${Date.now()}`;

const asUser = <T>(fn: () => Promise<T>) =>
	runInRequestContext(
		{ requestId: "r", method: "POST", path: "/trpc", userId },
		fn,
	);

afterAll(async () => {
	await db.rateLimit.deleteMany({ where: { key: `heavy:${userId}` } });
});

describe("heavy work per user", () => {
	it(`lets ${HEAVY_WORK_PER_USER} documents through, then answers 429`, async () => {
		for (let index = 0; index < HEAVY_WORK_PER_USER; index += 1) {
			await asUser(() => limitHeavyWork(db));
		}

		const failure = (await rejectionOf(
			asUser(() => limitHeavyWork(db)),
		)) as HttpException;

		expect(failure.getStatus()).toBe(429);
	});
});
