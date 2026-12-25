import { describe, expect, it } from "bun:test";
import { pieceStates } from "../lib/contact-pieces";

describe("client file pieces", () => {
	it("asks only for the ID and the licence, the proof of address is optional", () => {
		expect(pieceStates({ verification: "UNVERIFIED", documents: [] })).toEqual({
			ID_CARD: "missing",
			DRIVERS_LICENSE: "missing",
			PROOF_OF_ADDRESS: "optional",
		});
	});

	it("never says missing for a verified client whose numbers are on file", () => {
		expect(
			pieceStates({
				verification: "VERIFIED",
				documents: [{ type: "ID_CARD" }],
				identityDocumentNumber: "••••4821",
				licenseNumber: "••••0212",
			}),
		).toEqual({
			ID_CARD: "received",
			DRIVERS_LICENSE: "numberOnly",
			PROOF_OF_ADDRESS: "optional",
		});
	});

	it("shows a received proof of address", () => {
		expect(
			pieceStates({
				verification: "UNVERIFIED",
				documents: [{ type: "PROOF_OF_ADDRESS" }],
			}).PROOF_OF_ADDRESS,
		).toBe("received");
	});
});
