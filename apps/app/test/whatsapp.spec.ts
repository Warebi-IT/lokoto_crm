import { describe, expect, it } from "bun:test";
import { internationalPhone, telLink, whatsappLink } from "../lib/whatsapp";

describe("agency contact links on the public page", () => {
	it("turns a Senegalese mobile number into an international one", () => {
		expect(internationalPhone("77 123 45 67")).toBe("221771234567");
		expect(internationalPhone("+221 77 123 45 67")).toBe("221771234567");
		expect(internationalPhone("00221771234567")).toBe("221771234567");
		expect(whatsappLink("77 123 45 67")).toBe("https://wa.me/221771234567");
	});

	it("offers no WhatsApp link for a number it cannot read", () => {
		expect(whatsappLink("")).toBeNull();
		expect(whatsappLink(null)).toBeNull();
		expect(whatsappLink("12345")).toBeNull();
		expect(whatsappLink("0612345678")).toBeNull();
	});

	it("still offers a call link for a local number", () => {
		expect(telLink("77 123 45 67")).toBe("tel:+221771234567");
		expect(telLink("33 800 00 00")).toBe("tel:+221338000000");
		expect(telLink("")).toBeNull();
	});
});
