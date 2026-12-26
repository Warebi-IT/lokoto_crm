import { describe, expect, it } from "bun:test";
import { refuseAuthRequest } from "../src/guards";
import {
	assignableRoles,
	OWNER_ONLY_MESSAGE,
	removalRefusal,
	roleChangeRefusal,
} from "../src/organization";
import { isSafeCallbackURL, safeReturnPath } from "../src/return-path";
import { nameFromEmail, signUpOpen } from "../src/sign-up";

describe("signUpOpen", () => {
	it("is closed unless the value is exactly true", () => {
		expect(signUpOpen({})).toBe(false);
		expect(signUpOpen({ SIGN_UP_OPEN: "1" })).toBe(false);
		expect(signUpOpen({ SIGN_UP_OPEN: "TRUE" })).toBe(false);
		expect(signUpOpen({ SIGN_UP_OPEN: "true" })).toBe(true);
	});

	it("stays closed in production until the legal texts are ready", () => {
		const env = { SIGN_UP_OPEN: "true", NODE_ENV: "production" };
		expect(signUpOpen(env, false)).toBe(false);
		expect(signUpOpen(env, true)).toBe(true);
	});
});

describe("safeReturnPath", () => {
	it("keeps an internal path", () => {
		expect(safeReturnPath("/invitation/abc?x=1")).toBe("/invitation/abc?x=1");
	});

	it("refuses anything that could leave the site", () => {
		for (const value of [
			"https://evil.example",
			"//evil.example",
			"/\\evil.example",
			"/javascript:alert(1)",
			"javascript:alert(1)",
			"evil.example",
			"/\tfoo",
			"",
			null,
		]) {
			expect(safeReturnPath(value)).toBe("/");
		}
	});
});

describe("isSafeCallbackURL", () => {
	const origins = ["http://localhost:3000"];

	it("accepts the app's own origin and internal paths", () => {
		expect(isSafeCallbackURL("http://localhost:3000/demo", origins)).toBe(true);
		expect(isSafeCallbackURL("/demo", origins)).toBe(true);
		expect(isSafeCallbackURL(undefined, origins)).toBe(true);
	});

	it("refuses another origin", () => {
		expect(isSafeCallbackURL("https://evil.example/", origins)).toBe(false);
		expect(isSafeCallbackURL("//evil.example", origins)).toBe(false);
	});
});

describe("refuseAuthRequest", () => {
	const safe = () => true;

	it("lets Microsoft and SSO through while sign-up is closed", () => {
		expect(
			refuseAuthRequest(
				{
					path: "/sign-in/social",
					body: { provider: "microsoft" },
					signUpOpen: false,
				},
				safe,
			),
		).toBeNull();
		expect(
			refuseAuthRequest({ path: "/sign-in/sso", signUpOpen: false }, safe),
		).toBeNull();
	});

	it("closes organization routes whatever the path parameters", () => {
		expect(
			refuseAuthRequest(
				{ path: "/organization/anything/else", signUpOpen: false },
				safe,
			)?.status,
		).toBe(404);
	});
});

describe("role rules", () => {
	it("lets an owner do anything", () => {
		expect(roleChangeRefusal("owner", "member", "owner")).toBeNull();
		expect(roleChangeRefusal("owner", "owner", "admin")).toBeNull();
	});

	it("stops a manager from naming or touching an owner", () => {
		expect(roleChangeRefusal("admin", "admin", "owner")).toBe(
			OWNER_ONLY_MESSAGE,
		);
		expect(roleChangeRefusal("admin", "owner", "member")).toBe(
			OWNER_ONLY_MESSAGE,
		);
		expect(removalRefusal("admin", "owner")).toBe(OWNER_ONLY_MESSAGE);
		expect(roleChangeRefusal("admin", "member", "admin")).toBeNull();
	});

	it("stops an employee from changing roles", () => {
		expect(roleChangeRefusal("member", "member", "admin")).not.toBeNull();
	});

	it("offers only the allowed choices", () => {
		expect(assignableRoles("admin", "member")).toEqual(["admin", "member"]);
		expect(assignableRoles("admin", "owner")).toEqual(["owner"]);
		expect(assignableRoles("owner", "member")).toEqual([
			"owner",
			"admin",
			"member",
		]);
	});
});

describe("nameFromEmail", () => {
	it("turns the address into a readable name when sign-in gave none", () => {
		expect(nameFromEmail("gerante.nouvelle@agence.sn")).toBe(
			"Gerante Nouvelle",
		);
		expect(nameFromEmail("Awa_Diop+lokoto@exemple.sn")).toBe("Awa Diop");
		expect(nameFromEmail("221770000000@exemple.sn")).toBe("221770000000");
	});
});
