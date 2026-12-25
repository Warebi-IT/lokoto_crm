import { BLOB_HOST_SUFFIX } from "@crm/db/images";

const MAX_BYTES = 10 * 1024 * 1024;

export async function readStoredDocument(url: string): Promise<Buffer | null> {
	const { get } = await import("@vercel/blob");

	const found = await get(url, { access: "private" }).catch(() => null);
	if (found?.statusCode === 200) {
		return Buffer.from(await new Response(found.stream).arrayBuffer());
	}

	let host: string;
	try {
		const parsed = new URL(url);
		if (parsed.protocol !== "https:") return null;
		host = parsed.hostname;
	} catch {
		return null;
	}
	if (!host.endsWith(BLOB_HOST_SUFFIX)) return null;

	const response = await fetch(url, { redirect: "error" }).catch(() => null);
	if (!response?.ok) return null;

	const body = Buffer.from(await response.arrayBuffer());
	return body.length <= MAX_BYTES ? body : null;
}
