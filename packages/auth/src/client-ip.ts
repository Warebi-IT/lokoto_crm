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

export function forwardedClientAddress(
	headers: Headers,
	env: Record<string, string | undefined> = process.env,
): string | null {
	const configured = env.CLIENT_IP_HEADER?.trim().toLowerCase();

	if (configured) {
		return headers.get(configured)?.split(",").at(-1)?.trim() || null;
	}

	if (env.VERCEL) {
		const real = headers.get("x-real-ip")?.trim();
		if (real) return real;
	}

	return headers.get("x-forwarded-for")?.split(",").at(-1)?.trim() || null;
}
