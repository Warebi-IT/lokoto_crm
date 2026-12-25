import { isMirrored } from "@crm/db/images";
import { safeFetch } from "@crm/db/safe-fetch";
import { ServiceUnavailableException } from "@nestjs/common";
import { PRIVATE_FILE_MAX_BYTES } from "./file-type";

export const PRIVATE_STORAGE_VARIABLE = "BLOB_PRIVATE_READ_WRITE_TOKEN";

export const PRIVATE_STORAGE_UNAVAILABLE =
	"Le stockage privé des documents n’est pas configuré sur ce serveur : aucun fichier n’a été envoyé. Renseignez BLOB_PRIVATE_READ_WRITE_TOKEN.";

export interface StoredFile {
	bytes: Buffer;
	contentType: string;
}

function privateToken(): string | null {
	return process.env[PRIVATE_STORAGE_VARIABLE]?.trim() || null;
}

export function privateStorageEnabled(): boolean {
	return privateToken() !== null;
}

function requirePrivateToken(): string {
	const token = privateToken();
	if (!token)
		throw new ServiceUnavailableException(PRIVATE_STORAGE_UNAVAILABLE);
	return token;
}

export async function putPrivate(
	pathname: string,
	bytes: Buffer,
	contentType: string,
	{ overwrite = false }: { overwrite?: boolean } = {},
): Promise<string> {
	const token = requirePrivateToken();
	const { put } = await import("@vercel/blob");
	const blob = await put(pathname, bytes, {
		access: "private",
		token,
		contentType,
		addRandomSuffix: false,
		allowOverwrite: overwrite,
	});
	return blob.pathname;
}

export async function readPrivate(
	pathname: string,
): Promise<StoredFile | null> {
	const token = requirePrivateToken();
	const { get } = await import("@vercel/blob");
	const found = await get(pathname, {
		access: "private",
		token,
		useCache: false,
	});
	if (found?.statusCode !== 200) return null;

	const bytes = Buffer.from(await new Response(found.stream).arrayBuffer());
	return { bytes, contentType: found.blob.contentType };
}

export async function deletePrivate(pathname: string): Promise<void> {
	const token = requirePrivateToken();
	const { del } = await import("@vercel/blob");
	await del(pathname, { token });
}

export async function readLegacyPublic(
	url: string | null | undefined,
): Promise<StoredFile | null> {
	if (!url || !isMirrored(url) || !url.startsWith("https://")) return null;

	const result = await safeFetch(url, { timeoutMs: 15_000 }).catch(() => null);
	if (!result?.response.ok) return null;

	const declared = Number(result.response.headers.get("content-length"));
	if (Number.isFinite(declared) && declared > PRIVATE_FILE_MAX_BYTES) {
		await result.response.body?.cancel();
		return null;
	}

	const bytes = Buffer.from(await result.response.arrayBuffer());
	if (bytes.length > PRIVATE_FILE_MAX_BYTES) return null;

	return {
		bytes,
		contentType:
			result.response.headers.get("content-type")?.split(";")[0]?.trim() ||
			"application/octet-stream",
	};
}
