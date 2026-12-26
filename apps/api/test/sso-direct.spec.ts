import { describe, expect, it } from "bun:test";
import { auth } from "@crm/auth";

const BODY = JSON.stringify({
	providerId: "pirate",
	issuer: "https://idp.example.com",
	domain: "gmail.com",
});

describe("Better Auth's own SSO and organization routes", () => {
	for (const path of ["register", "update-provider", "delete-provider"]) {
		it(`refuses a browser calling /sso/${path} directly`, async () => {
			const response = await auth.handler(
				new Request(`http://localhost:3001/api/auth/sso/${path}`, {
					method: "POST",
					headers: {
						"content-type": "application/json",
						origin: "http://localhost:3000",
					},
					body: BODY,
				}),
			);

			expect([403, 404]).toContain(response.status);
		});
	}

	for (const path of [
		"organization/remove-member",
		"organization/update-member-role",
		"organization/invite-member",
		"organization/delete",
	]) {
		it(`refuses a browser calling /${path} directly`, async () => {
			const response = await auth.handler(
				new Request(`http://localhost:3001/api/auth/${path}`, {
					method: "POST",
					headers: {
						"content-type": "application/json",
						origin: "http://localhost:3000",
					},
					body: JSON.stringify({ memberIdOrEmail: "x", organizationId: "x" }),
				}),
			);

			expect([403, 404]).toContain(response.status);
		});
	}

	it("still lets the API call them itself", async () => {
		const call = auth.api.registerSSOProvider({
			headers: new Headers(),
			body: {
				providerId: "pirate",
				issuer: "https://idp.example.com",
				domain: "agence.sn",
			},
		});

		const error = await call.then(
			() => null,
			(reason: { statusCode?: number }) => reason,
		);

		expect(error?.statusCode).toBe(401);
	});
});
