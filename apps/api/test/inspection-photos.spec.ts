import { describe, expect, it } from "bun:test";
import { inspectionCreateInput } from "../src/inspections/inspections.contracts";
import {
	inspectionPhotoFileUrl,
	isInspectionPhotoName,
} from "../src/storage/private-files";

const BASE = {
	rentalContractId: "c1",
	type: "CHECK_OUT",
	odometer: 1000,
	fuelLevel: "FULL",
};

const NAME = "3f2504e0-4f89-41d3-9a0c-0305e82c3301.jpg";

describe("inspection photo addresses", () => {
	it("accepts a private photo of the agency and a legacy public one", () => {
		const parsed = inspectionCreateInput.safeParse({
			...BASE,
			photoUrls: [
				inspectionPhotoFileUrl("agence-a", NAME),
				"https://abc.public.blob.vercel-storage.com/inspections/x.jpg",
			],
		});
		expect(parsed.success).toBe(true);
	});

	it("refuses any other address", () => {
		for (const url of [
			"javascript:alert(1)",
			"https://pirate.example.com/x.jpg",
			"/api/files/contact-documents/abc",
			"/api/files/inspection-photos/agence-a/../../x.jpg",
		]) {
			expect(
				inspectionCreateInput.safeParse({ ...BASE, photoUrls: [url] }).success,
			).toBe(false);
		}
	});

	it("only serves names the uploader could have made", () => {
		expect(isInspectionPhotoName(NAME)).toBe(true);
		expect(isInspectionPhotoName("../logo.png")).toBe(false);
		expect(isInspectionPhotoName("photo.svg")).toBe(false);
	});
});
