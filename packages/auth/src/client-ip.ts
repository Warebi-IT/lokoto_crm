import { createHmac, timingSafeEqual } from "node:crypto";

export const CLIENT_IP_HEADER = "x-lokoto-client-ip";

export const CLIENT_IP_SIGNATURE_HEADER = "x-lokoto-client-signature";

const sign = (ip: string, secret: string) =>
	createHmac("sha256", secret).update(`client-ip:${ip}`).digest("hex");

export function setClientIp(
	headers: Headers,
	ip: string | null,
	secret: string | undefined,
): void {
	headers.delete(CLIENT_IP_HEADER);
	headers.delete(CLIENT_IP_SIGNATURE_HEADER);

	if (!ip || !secret) return;

	headers.set(CLIENT_IP_HEADER, ip);
	headers.set(CLIENT_IP_SIGNATURE_HEADER, sign(ip, secret));
}

export function verifiedClientIp(
	ip: unknown,
	signature: unknown,
	secret: string | undefined,
): string | null {
	if (typeof ip !== "string" || typeof signature !== "string" || !secret) {
		return null;
	}

	const expected = Buffer.from(sign(ip, secret));
	const received = Buffer.from(signature);

	return expected.length === received.length &&
		timingSafeEqual(expected, received)
		? ip
		: null;
}
