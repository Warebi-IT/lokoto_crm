import { describe, expect, it } from "bun:test";
import { safeExternalHref } from "./safe-href";

describe("safeExternalHref", () => {
	it("keeps web addresses", () => {
		expect(safeExternalHref("https://agence.sn/a")).toBe("https://agence.sn/a");
		expect(safeExternalHref("http://agence.sn")).toBe("http://agence.sn/");
	});

	it("drops script and data addresses", () => {
		expect(safeExternalHref("javascript:alert(1)")).toBeNull();
		expect(safeExternalHref(" JavaScript:alert(1)")).toBeNull();
		expect(safeExternalHref("data:text/html,<b>x</b>")).toBeNull();
		expect(safeExternalHref("pas une adresse")).toBeNull();
		expect(safeExternalHref(null)).toBeNull();
	});
});
