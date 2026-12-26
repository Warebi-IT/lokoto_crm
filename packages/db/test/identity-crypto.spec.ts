import { afterEach, describe, expect, it } from "bun:test";
import {
	currentIdentitySecret,
	decryptIdentity,
	encryptIdentity,
} from "../src/identity-crypto";

const SAVED = {
	key: process.env.IDENTITY_ENCRYPTION_KEY,
	auth: process.env.BETTER_AUTH_SECRET,
};

afterEach(() => {
	process.env.IDENTITY_ENCRYPTION_KEY = SAVED.key;
	process.env.BETTER_AUTH_SECRET = SAVED.auth;
	if (SAVED.key === undefined) delete process.env.IDENTITY_ENCRYPTION_KEY;
	if (SAVED.auth === undefined) delete process.env.BETTER_AUTH_SECRET;
});

describe("identity number key", () => {
	it("uses the session secret when no dedicated key is set", () => {
		delete process.env.IDENTITY_ENCRYPTION_KEY;
		process.env.BETTER_AUTH_SECRET = "secret-de-session-assez-long-pour-test";
		expect(currentIdentitySecret()).toBe(
			"secret-de-session-assez-long-pour-test",
		);
	});

	it("prefers the dedicated key and still reads numbers sealed before it", () => {
		process.env.BETTER_AUTH_SECRET = "secret-de-session-assez-long-pour-test";
		delete process.env.IDENTITY_ENCRYPTION_KEY;
		const before = encryptIdentity("1234567890123");

		process.env.IDENTITY_ENCRYPTION_KEY = "cle-dediee-aux-pieces-identite-1234";
		const after = encryptIdentity("SN-998877");

		expect(decryptIdentity(before)).toBe("1234567890123");
		expect(decryptIdentity(after)).toBe("SN-998877");
		expect(
			decryptIdentity(after, "secret-de-session-assez-long-pour-test"),
		).toBeNull();
	});
});
