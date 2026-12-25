import { randomUUID } from "node:crypto";
import { blobEnabled } from "@crm/db/blob";
import {
	BadRequestException,
	Controller,
	Post,
	UploadedFiles,
	UseInterceptors,
} from "@nestjs/common";
import { FilesInterceptor } from "@nestjs/platform-express";

const PHOTO_TYPES = ["image/jpeg", "image/png"];

type UploadedPhoto = { buffer: Buffer; mimetype: string };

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
	async upload(@UploadedFiles() files: UploadedPhoto[] | undefined) {
		if (!blobEnabled()) {
			return { stored: false as const, urls: [] as string[] };
		}
		if (!files || files.length === 0) {
			throw new BadRequestException(
				"Joignez des photos JPEG ou PNG de 5 Mo au plus.",
			);
		}

		const { put } = await import("@vercel/blob");
		const day = new Date().toISOString().slice(0, 10);
		const urls: string[] = [];

		for (const file of files) {
			const extension = file.mimetype === "image/png" ? "png" : "jpg";
			const blob = await put(
				`inspections/${day}/${randomUUID()}.${extension}`,
				file.buffer,
				{
					access: "public",
					contentType: file.mimetype,
					addRandomSuffix: true,
				},
			);
			urls.push(blob.url);
		}

		return { stored: true as const, urls };
	}
}
