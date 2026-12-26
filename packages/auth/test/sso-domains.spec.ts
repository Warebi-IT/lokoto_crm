import { describe, expect, it } from "bun:test";
import {
	emailDomain,
	emailMatchesSsoDomains,
	isPublicEmailDomain,
} from "../src/sso-domains";

describe("SSO domains", () => {
	it("reads the domain of an address", () => {
		expect(emailDomain("Awa@Agence.SN")).toBe("agence.sn");
		expect(emailDomain("pas-une-adresse")).toBeNull();
	});

	it("treats the big mailboxes as public", () => {
		expect(isPublicEmailDomain("gmail.com")).toBe(true);
		expect(isPublicEmailDomain("agence.sn")).toBe(false);
	});

	it("only lets an address in when its domain is the provider's", () => {
		expect(
			emailMatchesSsoDomains("awa@agence.sn", "agence.sn, filiale.sn"),
		).toBe(true);
		expect(emailMatchesSsoDomains("victime@gmail.com", "agence.sn")).toBe(
			false,
		);
		expect(emailMatchesSsoDomains("awa@sous.agence.sn", "agence.sn")).toBe(
			false,
		);
	});
});
