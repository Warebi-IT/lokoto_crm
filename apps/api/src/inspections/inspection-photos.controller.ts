import { randomUUID } from "node:crypto";
import { auth } from "@crm/auth";
import { blobEnabled } from "@crm/db/blob";
import { requireTenant } from "@crm/db/tenant";
import {
	BadRequestException,
	Controller,
	Post,
	UploadedFiles,
	UseInterceptors,
} from "@nestjs/common";
import { FilesInterceptor } from "@nestjs/platform-express";
import { Session, type UserSession } from "@thallesp/nestjs-better-auth";
import { detectFileType } from "../storage/file-type";
import {
	inspectionPhotoFileUrl,
	inspectionPhotoPath,
} from "../storage/private-files";
import { privateStorageEnabled, putPrivate } from "../storage/private-storage";

const PHOTO_TYPES = ["image/jpeg", "image/png"];

type UploadedPhoto = { buffer: Buffer; mimetype: string };

type CrmSession = UserSession<typeof auth>;

function photoType(file: UploadedPhoto): "image/jpeg" | "image/png" {
	const detected = detectFileType(file.buffer);
	if (detected === "image/jpeg" || detected === "image/png") return detected;
	throw new BadRequestException(
		"Une des photos n’est pas une vraie image JPEG ou PNG. Reprenez la photo.",
	);
}

@Controller("api/inspections")
export class InspectionPhotosController {
	@Post("photos")
	@UseInterceptors(
		FilesInterceptor("files", 12, {
			limits: { fileSize: 5 * 1024 * 1024 },
			fileFilter: (_request, file, callback) => {
				callback(null, PHOTO_TYPES.includes(file.mimetype));
			},
		}),
	)
	async upload(
		@UploadedFiles() files: UploadedPhoto[] | undefined,
		@Session() _session: CrmSession,
	) {
		const privateStore = privateStorageEnabled();
		if (!privateStore && !blobEnabled()) {
			return { stored: false as const, urls: [] as string[] };
		}
		if (!files || files.length === 0) {
			throw new BadRequestException(
				"Joignez des photos JPEG ou PNG de 5 Mo au plus.",
			);
		}

		const typed = files.map((file) => ({ file, type: photoType(file) }));
		const organizationId = requireTenant();
		const urls: string[] = [];

		for (const { file, type } of typed) {
			const name = `${randomUUID()}.${type === "image/png" ? "png" : "jpg"}`;

			if (privateStore) {
				await putPrivate(
					inspectionPhotoPath(organizationId, name),
					file.buffer,
					type,
				);
				urls.push(inspectionPhotoFileUrl(organizationId, name));
				continue;
			}

			const { put } = await import("@vercel/blob");
			const day = new Date().toISOString().slice(0, 10);
			const blob = await put(`inspections/${day}/${name}`, file.buffer, {
				access: "public",
				contentType: type,
				addRandomSuffix: true,
			});
			urls.push(blob.url);
		}

		return { stored: true as const, urls };
	}
}
