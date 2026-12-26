import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { db } from "@crm/db";
import { handleOAuthUserInfo } from "better-auth/oauth2";
import { auth } from "../src/auth";
import {
	CALENDAR_SCOPE,
	GMAIL_SCOPE,
	hasSyncScopes,
	IDENTITY_SCOPES,
} from "../src/scopes";

const suffix = process.env.TEST_RUN_ID ?? "sign-in-scopes-spec";
const userId = `${suffix}-user`;
const email = `gmail.${suffix}@example.test`;
const accountId = `${suffix}-google`;

const GRANTED = [...IDENTITY_SCOPES, GMAIL_SCOPE, CALENDAR_SCOPE].join(",");

async function clear() {
	await db.session.deleteMany({ where: { userId } });
	await db.account.deleteMany({ where: { userId } });
	await db.user.deleteMany({ where: { id: userId } });
}

beforeAll(async () => {
	await clear();
	await db.user.create({
		data: { id: userId, name: "Awa", email, emailVerified: true },
	});
	await db.account.create({
		data: {
			id: `${suffix}-account`,
			userId,
			providerId: "google",
			accountId,
			scope: GRANTED,
			accessToken: "granted-access",
			refreshToken: "granted-refresh",
		},
	});
});

afterAll(clear);

describe("Google sign-in", () => {
	it("asks Google for identity only", () => {
		const google = auth.options.socialProviders?.google;
		if (!google) return;

		expect(google.scope ?? []).not.toContain(GMAIL_SCOPE);
		expect(google.scope ?? []).not.toContain(CALENDAR_SCOPE);
	});

	it("builds an authorization URL without Gmail or Calendar", async () => {
		if (!auth.options.socialProviders?.google) return;
		await db.rateLimit.deleteMany({ where: { key: { contains: "sign-in" } } });

		const response = await auth.handler(
			new Request(`${auth.options.baseURL}/api/auth/sign-in/social`, {
				method: "POST",
				headers: {
					"content-type": "application/json",
					origin: auth.options.trustedOrigins?.[0] ?? "",
				},
				body: JSON.stringify({ provider: "google", callbackURL: "/" }),
			}),
		);

		expect(response.status).toBe(200);
		const { url } = (await response.json()) as { url: string };
		const scope = new URL(url).searchParams.get("scope") ?? "";

		expect(scope).not.toContain("gmail");
		expect(scope).not.toContain("calendar");
		expect([...new Set(scope.split(" "))].sort()).toEqual(
			[...IDENTITY_SCOPES].sort(),
		);
	});

	it("keeps a Gmail grant when the person signs in again", async () => {
		const context = await auth.$context;

		const result = await handleOAuthUserInfo(
			{ context, headers: new Headers() } as never,
			{
				userInfo: {
					id: accountId,
					email,
					emailVerified: true,
					name: "Awa",
				},
				account: {
					providerId: "google",
					accountId,
					accessToken: "identity-access",
					refreshToken: "identity-refresh",
					scope: IDENTITY_SCOPES.join(","),
				},
			} as never,
		);

		expect(result.error).toBeFalsy();

		const account = await db.account.findUniqueOrThrow({
			where: { id: `${suffix}-account` },
			select: { scope: true, accessToken: true, refreshToken: true },
		});

		expect(account.scope).toBe(GRANTED);
		expect(account.accessToken).toBe("granted-access");
		expect(account.refreshToken).toBe("granted-refresh");
		expect(hasSyncScopes("google", account.scope)).toBe(true);
	});
});
