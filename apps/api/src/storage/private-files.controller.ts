import { auth } from "@crm/auth";
import { requireTenant } from "@crm/db/tenant";
import {
	Controller,
	Get,
	NotFoundException,
	Param,
	Res,
	StreamableFile,
} from "@nestjs/common";
import { Session, type UserSession } from "@thallesp/nestjs-better-auth";
import type { Response } from "express";
import { ContactsService } from "../contacts/contacts.service";
import { IncidentsService } from "../incidents/incidents.service";
import { InvoicesService } from "../invoices/invoices.service";
import { ContractDocumentService } from "../rental-contracts/contract-document.service";
import { detectFileType, inlineFileName } from "./file-type";
import {
	inspectionPhotoPath,
	isInspectionPhotoName,
	type OpenedFile,
} from "./private-files";
import { readPrivate } from "./private-storage";

type CrmSession = UserSession<typeof auth>;

export function privateFileResponse(
	file: OpenedFile,
	response: Pick<Response, "setHeader">,
): StreamableFile {
	const detected = detectFileType(file.bytes);
	const type = detected ?? "application/octet-stream";
	const name = inlineFileName(file.fileName, type);

	response.setHeader("Cache-Control", "private, no-store");
	response.setHeader("X-Content-Type-Options", "nosniff");

	return new StreamableFile(file.bytes, {
		type,
		length: file.bytes.length,
		disposition: `${detected ? "inline" : "attachment"}; filename="${name}"`,
	});
}

@Controller("api/files")
export class PrivateFilesController {
	constructor(
		private readonly contacts: ContactsService,
		private readonly incidents: IncidentsService,
		private readonly contracts: ContractDocumentService,
		private readonly invoices: InvoicesService,
	) {}

	@Get("contact-documents/:id")
	async contactDocument(
		@Param("id") id: string,
		@Session() _session: CrmSession,
		@Res({ passthrough: true }) response: Response,
	): Promise<StreamableFile> {
		return privateFileResponse(await this.contacts.openDocument(id), response);
	}

	@Get("incident-documents/:id")
	async incidentDocument(
		@Param("id") id: string,
		@Session() _session: CrmSession,
		@Res({ passthrough: true }) response: Response,
	): Promise<StreamableFile> {
		return privateFileResponse(await this.incidents.openDocument(id), response);
	}

	@Get("contracts/:id")
	async contract(
		@Param("id") id: string,
		@Session() _session: CrmSession,
		@Res({ passthrough: true }) response: Response,
	): Promise<StreamableFile> {
		return privateFileResponse(await this.contracts.file(id), response);
	}

	@Get("invoices/:id")
	async invoice(
		@Param("id") id: string,
		@Session() _session: CrmSession,
		@Res({ passthrough: true }) response: Response,
	): Promise<StreamableFile> {
		return privateFileResponse(await this.invoices.file(id), response);
	}

	@Get("inspection-photos/:organizationId/:name")
	async inspectionPhoto(
		@Param("organizationId") organizationId: string,
		@Param("name") name: string,
		@Session() _session: CrmSession,
		@Res({ passthrough: true }) response: Response,
	): Promise<StreamableFile> {
		if (organizationId !== requireTenant() || !isInspectionPhotoName(name)) {
			throw new NotFoundException("Photo introuvable.");
		}

		const stored = await readPrivate(inspectionPhotoPath(organizationId, name));
		if (!stored) throw new NotFoundException("Photo introuvable.");

		return privateFileResponse(
			{ bytes: stored.bytes, fileName: name },
			response,
		);
	}
}
