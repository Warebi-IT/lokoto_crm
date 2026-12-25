import { createHmac, hkdfSync, timingSafeEqual } from "node:crypto";

export const DOCUMENT_LINK_TTL_MS = 5 * 60 * 1000;

function signingKey(secret: string): Buffer {
	return Buffer.from(
		hkdfSync("sha256", secret, "", "lokoto-document-links", 32),
	);
}

function signature(
	documentId: string,
	userId: string,
	expires: number,
	secret: string,
): string {
	return createHmac("sha256", signingKey(secret))
		.update(`${documentId}.${userId}.${expires}`)
		.digest("base64url");
}

export function documentLink(
	documentId: string,
	userId: string,
	secret: string,
	now: number = Date.now(),
): { url: string; expiresAt: string } {
	const expires = now + DOCUMENT_LINK_TTL_MS;
	const query = new URLSearchParams({
		expires: String(expires),
		signature: signature(documentId, userId, expires, secret),
	});

	return {
		url: `/api/contact-documents/${encodeURIComponent(documentId)}/file?${query.toString()}`,
		expiresAt: new Date(expires).toISOString(),
	};
}

export function verifyDocumentLink(
	documentId: string,
	userId: string,
	expires: string | undefined,
	given: string | undefined,
	secret: string,
	now: number = Date.now(),
): boolean {
	const until = Number(expires);
	if (!given || !Number.isSafeInteger(until) || until < now) return false;
	if (until > now + DOCUMENT_LINK_TTL_MS) return false;

	const expected = Buffer.from(signature(documentId, userId, until, secret));
	const received = Buffer.from(given);

	return (
		expected.length === received.length && timingSafeEqual(expected, received)
	);
}
