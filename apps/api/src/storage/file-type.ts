export const PRIVATE_FILE_MAX_BYTES = 10 * 1024 * 1024;

export type PrivateFileType =
	| "image/jpeg"
	| "image/png"
	| "image/webp"
	| "application/pdf";

export const PRIVATE_FILE_TYPES: readonly PrivateFileType[] = [
	"image/jpeg",
	"image/png",
	"image/webp",
	"application/pdf",
];

const EXTENSIONS: Record<PrivateFileType, string> = {
	"image/jpeg": "jpg",
	"image/png": "png",
	"image/webp": "webp",
	"application/pdf": "pdf",
};

function startsWith(bytes: Uint8Array, signature: number[], offset = 0) {
	if (bytes.length < offset + signature.length) return false;
	return signature.every((value, index) => bytes[offset + index] === value);
}

export function detectFileType(bytes: Uint8Array): PrivateFileType | null {
	if (startsWith(bytes, [0xff, 0xd8, 0xff])) return "image/jpeg";
	if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) {
		return "image/png";
	}
	if (
		startsWith(bytes, [0x52, 0x49, 0x46, 0x46]) &&
		startsWith(bytes, [0x57, 0x45, 0x42, 0x50], 8)
	) {
		return "image/webp";
	}
	if (startsWith(bytes, [0x25, 0x50, 0x44, 0x46, 0x2d])) {
		return "application/pdf";
	}
	return null;
}

export function extensionFor(type: PrivateFileType): string {
	return EXTENSIONS[type];
}

export function inlineFileName(name: string | null | undefined, type: string) {
	const extension =
		EXTENSIONS[type as PrivateFileType] ?? type.split("/").at(-1) ?? "bin";
	const base = (name ?? "")
		.normalize("NFKD")
		.replace(/[^a-zA-Z0-9._-]+/g, "-")
		.replace(/^-+|-+$/g, "")
		.slice(0, 80);
	if (!base) return `document.${extension}`;
	return base.includes(".") ? base : `${base}.${extension}`;
}
