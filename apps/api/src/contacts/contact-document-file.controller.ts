import { auth } from "@crm/auth";
import {
	Controller,
	ForbiddenException,
	Get,
	Param,
	Query,
	Res,
	StreamableFile,
} from "@nestjs/common";
import { Session, type UserSession } from "@thallesp/nestjs-better-auth";
import type { Response } from "express";
import { ContactsService } from "./contacts.service";
import { verifyDocumentLink } from "./document-links";

type CrmSession = UserSession<typeof auth>;

@Controller("api/contact-documents")
export class ContactDocumentFileController {
	constructor(private readonly contacts: ContactsService) {}

	@Get(":id/file")
	async file(
		@Param("id") documentId: string,
		@Query("expires") expires: string | undefined,
		@Query("signature") signature: string | undefined,
		@Session() session: CrmSession,
		@Res({ passthrough: true }) response: Response,
	): Promise<StreamableFile> {
		const valid = verifyDocumentLink(
			documentId,
			session.user.id,
			expires,
			signature,
			process.env.BETTER_AUTH_SECRET ?? "",
		);

		if (!valid) {
			throw new ForbiddenException(
				"Ce lien a expiré. Rouvrez le document depuis la fiche du client.",
			);
		}

		const file = await this.contacts.openDocument(documentId);

		response.setHeader("Cache-Control", "private, no-store");
		response.setHeader("X-Content-Type-Options", "nosniff");

		return new StreamableFile(file.body, {
			type: file.contentType,
			disposition: `inline; filename="${file.fileName}"`,
		});
	}
}
