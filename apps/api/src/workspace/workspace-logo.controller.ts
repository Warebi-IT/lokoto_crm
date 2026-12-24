import { auth } from "@crm/auth";
import {
	BadRequestException,
	Controller,
	Post,
	UploadedFile,
	UseInterceptors,
} from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import { Session, type UserSession } from "@thallesp/nestjs-better-auth";
import { WorkspaceService } from "./workspace.service";

type CrmSession = UserSession<typeof auth>;

@Controller("api/workspace")
export class WorkspaceLogoController {
	constructor(private readonly workspace: WorkspaceService) {}

	@Post("logo")
	@UseInterceptors(
		FileInterceptor("file", {
			limits: { fileSize: 1024 * 1024 },
			fileFilter: (_request, file, callback) => {
				callback(null, ["image/jpeg", "image/png"].includes(file.mimetype));
			},
		}),
	)
	async upload(
		@UploadedFile() file: { buffer: Buffer; mimetype: string } | undefined,
		@Session() session: CrmSession,
	) {
		if (!file) {
			throw new BadRequestException(
				"Choisissez une image PNG ou JPG de 1 Mo au maximum.",
			);
		}

		return this.workspace.uploadLogo(session.user.id, file);
	}
}
