import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { db } from "@crm/db";
import { auth } from "../src/auth";
import { DISABLED_AUTH_PATHS } from "../src/guards";

const realSignUp = process.env.SIGN_UP_OPEN;

beforeEach(async () => {
	await db.rateLimit.deleteMany({ where: { key: { contains: "sign-in" } } });
});

afterEach(() => {
	if (realSignUp === undefined) delete process.env.SIGN_UP_OPEN;
	else process.env.SIGN_UP_OPEN = realSignUp;
});

const origin = auth.options.trustedOrigins?.[0] ?? "http://localhost:3000";

function call(path: string, body?: unknown, method = body ? "POST" : "GET") {
	return auth.handler(
		new Request(`${auth.options.baseURL}/api/auth${path}`, {
			method,
			headers: { "content-type": "application/json", origin },
			body: body === undefined ? undefined : JSON.stringify(body),
		}),
	);
}

describe("native routes closed", () => {
	it("answers 404 for every organization route", async () => {
		for (const path of DISABLED_AUTH_PATHS.filter((entry) =>
			entry.startsWith("/organization/"),
		)) {
			const response = await call(path, {});
			expect({ path, status: response.status }).toEqual({ path, status: 404 });
		}
	});

	it("answers 404 for SSO management routes", async () => {
		for (const path of [
			"/sso/register",
			"/sso/update-provider",
			"/sso/delete-provider",
		]) {
			const response = await call(path, { providerId: "x" });
			expect({ path, status: response.status }).toEqual({ path, status: 404 });
		}
	});

	it("answers 404 for SAML routes that carry a parameter", async () => {
		const response = await call("/sso/saml2/sp/acs/some-provider", {});
		expect(response.status).toBe(404);
	});

	it("still serves the internal API to the server", () => {
		expect(typeof auth.api.registerSSOProvider).toBe("function");
		expect(typeof auth.api.getSession).toBe("function");
	});
});

describe("when sign-up is open", () => {
	it("refuses Microsoft", async () => {
		process.env.SIGN_UP_OPEN = "true";
		const response = await call("/sign-in/social", {
			provider: "microsoft",
			callbackURL: "/",
		});
		expect(response.status).toBe(403);
	});

	it("refuses SSO sign-in and callbacks", async () => {
		process.env.SIGN_UP_OPEN = "true";
		expect(
			(await call("/sign-in/sso", { providerId: "acme", callbackURL: "/" }))
				.status,
		).toBe(403);
		expect((await call("/sso/callback/acme")).status).toBe(403);
	});
});

describe("return address after sign-in", () => {
	it("refuses an external callback URL", async () => {
		const response = await call("/sign-in/social", {
			provider: "google",
			callbackURL: "https://evil.example/steal",
		});
		expect(response.status).toBe(400);
	});

	it("refuses a protocol-relative callback", async () => {
		const response = await call("/sign-in/social", {
			provider: "google",
			callbackURL: "//evil.example",
		});
		expect(response.status).toBe(400);
	});
});

describe("e-mail code without Resend", () => {
	it("does not offer the code", async () => {
		const key = process.env.RESEND_API_KEY;
		const from = process.env.NOTIFICATION_FROM_EMAIL;
		delete process.env.RESEND_API_KEY;
		delete process.env.NOTIFICATION_FROM_EMAIL;
		try {
			const response = await call("/email-otp/send-verification-otp", {
				email: "someone@example.test",
				type: "sign-in",
			});
			expect(response.status).toBe(404);
		} finally {
			if (key !== undefined) process.env.RESEND_API_KEY = key;
			if (from !== undefined) process.env.NOTIFICATION_FROM_EMAIL = from;
		}
	});
});
