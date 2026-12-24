import { describe, expect, it } from "bun:test";
import { AUTH_COOKIE_PREFIX } from "@crm/auth/cookies";
import { NextRequest } from "next/server";
import { proxy } from "../proxy";

const visit = (path: string, signedIn = false) =>
	proxy(
		new NextRequest(`http://localhost:3000${path}`, {
			headers: signedIn
				? { cookie: `${AUTH_COOKIE_PREFIX}.session_token=abc.def` }
				: {},
		}),
	);

describe("the public agency pages", () => {
	it("opens them to a visitor and to a signed-in employee alike", async () => {
		for (const path of ["/a/dakar", "/a/dakar/demande?vehicule=1"]) {
			for (const signedIn of [false, true]) {
				const response = await visit(path, signedIn);

				expect(response.headers.get("location")).toBeNull();
			}
		}
	});

	it("still sends a visitor to sign in everywhere else", async () => {
		for (const path of ["/vehicles", "/agence", "/abc/vehicles"]) {
			const response = await visit(path);

			expect(response.headers.get("location")).toContain("/sign-in");
		}
	});
});
