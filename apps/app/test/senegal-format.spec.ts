import { describe, expect, it } from "bun:test";
import { dayInAppZone, formatMoney, parseAmount } from "@crm/ui/lib/format";

const plain = (value: string) => value.replace(/\s/g, " ");

describe("Senegal formats", () => {
	it("shows CFA francs with spaces and no decimals", () => {
		expect(plain(formatMoney(12_500_000, "XOF"))).toBe("125 000 FCFA");
	});

	it("reads an amount typed the way it is shown", () => {
		expect(parseAmount("125 000")).toBe(125_000);
		expect(parseAmount("125\u00a0000")).toBe(125_000);
		expect(parseAmount("0,30")).toBe(0.3);
		expect(Number.isNaN(parseAmount(""))).toBe(true);
		expect(Number.isNaN(parseAmount("12abc"))).toBe(true);
	});

	it("takes the day from Dakar, whatever the machine zone", () => {
		expect(dayInAppZone(new Date("2026-12-31T23:30:00.000Z"))).toBe(
			"2026-12-31",
		);
	});
});
