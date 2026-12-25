import { BadRequestException } from "@nestjs/common";
import { detectFileType, type PrivateFileType } from "./file-type";

export const DISGUISED_FILE_MESSAGE =
	"Ce fichier n’est ni une image JPEG, PNG ou WebP, ni un PDF. Choisissez un autre fichier.";

export function acceptedFileType(bytes: Uint8Array): PrivateFileType {
	const type = detectFileType(bytes);
	if (!type) throw new BadRequestException(DISGUISED_FILE_MESSAGE);
	return type;
}

export function contactDocumentFileUrl(id: string): string {
	return `/api/files/contact-documents/${encodeURIComponent(id)}`;
}

export function incidentDocumentFileUrl(id: string): string {
	return `/api/files/incident-documents/${encodeURIComponent(id)}`;
}

export function contractFileUrl(id: string): string {
	return `/api/files/contracts/${encodeURIComponent(id)}`;
}

export function invoiceFileUrl(id: string): string {
	return `/api/files/invoices/${encodeURIComponent(id)}`;
}

export interface OpenedFile {
	bytes: Buffer;
	fileName: string | null;
}
