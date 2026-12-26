import { describe, expect, it } from "bun:test";
import { forwardedClientAddress } from "../src/client-ip";

const headers = (values: Record<string, string>) => new Headers(values);

describe("the visitor's address", () => {
	it("ignores a forged x-real-ip outside Vercel", () => {
		expect(
			forwardedClientAddress(
				headers({
					"x-real-ip": "1.1.1.1",
					"x-forwarded-for": "9.9.9.9, 41.82.0.7",
				}),
				{},
			),
		).toBe("41.82.0.7");
	});

	it("trusts x-real-ip on Vercel", () => {
		expect(
			forwardedClientAddress(headers({ "x-real-ip": "41.82.0.7" }), {
				VERCEL: "1",
			}),
		).toBe("41.82.0.7");
	});

	it("reads only the header the operator named", () => {
		const forged = headers({
			"x-real-ip": "1.1.1.1",
			"x-forwarded-for": "2.2.2.2",
			"cf-connecting-ip": "41.82.0.7",
		});
		expect(
			forwardedClientAddress(forged, { CLIENT_IP_HEADER: "CF-Connecting-IP" }),
		).toBe("41.82.0.7");
		expect(
			forwardedClientAddress(headers({ "x-real-ip": "1.1.1.1" }), {
				CLIENT_IP_HEADER: "cf-connecting-ip",
			}),
		).toBeNull();
	});
});
