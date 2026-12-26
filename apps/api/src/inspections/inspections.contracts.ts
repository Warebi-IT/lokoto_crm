import { FuelLevel, InspectionType } from "@crm/db";
import { z } from "zod";

export const PRIVATE_PHOTO_URL =
	/^\/api\/files\/inspection-photos\/([^/]+)\/[0-9a-f-]{36}\.(jpg|png)$/;

function isPublicBlobUrl(value: string): boolean {
	try {
		const url = new URL(value);
		return (
			url.protocol === "https:" &&
			url.hostname.endsWith(".blob.vercel-storage.com")
		);
	} catch {
		return false;
	}
}

const typeEnum = z.enum(
	Object.values(InspectionType) as [InspectionType, ...InspectionType[]],
);

const fuelLevelEnum = z.enum(
	Object.values(FuelLevel) as [FuelLevel, ...FuelLevel[]],
);

export const inspectionsByContractInput = z.object({
	rentalContractId: z.string(),
});

export const inspectionCreateInput = z.object({
	rentalContractId: z
		.string()
		.min(1, "An inspection belongs to a rental contract."),
	type: typeEnum,
	odometer: z.number().int().min(0),
	fuelLevel: fuelLevelEnum,
	damageNotes: z.string().trim().nullable().optional(),
	damageEstimateCents: z.number().int().min(0).nullable().optional(),
	inspectedAt: z.string().nullable().optional(),
	photoUrls: z
		.array(
			z
				.string()
				.refine(
					(value) => PRIVATE_PHOTO_URL.test(value) || isPublicBlobUrl(value),
					"Photo non reconnue.",
				),
		)
		.max(12)
		.default([]),
});

export type InspectionCreateInput = z.input<typeof inspectionCreateInput>;

export const inspectionIdInput = z.object({ id: z.string() });
