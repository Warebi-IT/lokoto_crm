import { db } from "@crm/db";
import {
	CLIENT_IP_HEADER,
	CLIENT_IP_SIGNATURE_HEADER,
	verifiedClientIp,
} from "./client-ip";
import { mailConfigured, sendMail } from "./mail";
import { consumeQuota, hashedKey } from "./quota";
import { mayCreateAccount, normalizeEmailAddress } from "./sign-up";

export const EMAIL_CODE_LENGTH = 6;

export const EMAIL_CODE_TTL_SECONDS = 10 * 60;

export const EMAIL_CODE_ATTEMPTS = 5;

export const CODES_PER_ADDRESS = 3;

export const CODE_ADDRESS_WINDOW_MS = 15 * 60 * 1000;

export const CODES_PER_IP = 10;

export const CODE_IP_WINDOW_MS = 60 * 60 * 1000;

export const SEND_CODE_PATH = "/email-otp/send-verification-otp";

export const SIGN_IN_CODE_PATH = "/sign-in/email-otp";

export function clientIpOf(request: Request): string {
	return (
		verifiedClientIp(
			request.headers.get(CLIENT_IP_HEADER),
			request.headers.get(CLIENT_IP_SIGNATURE_HEADER),
			process.env.BETTER_AUTH_SECRET,
		) ?? "unknown"
	);
}

export async function consumeCodeQuota(
	email: string,
	ip: string,
): Promise<boolean> {
	const address = normalizeEmailAddress(email);

	const [byAddress, byIp] = await Promise.all([
		consumeQuota(
			hashedKey("email-code:address", address),
			CODE_ADDRESS_WINDOW_MS,
			CODES_PER_ADDRESS,
		),
		consumeQuota(
			hashedKey("email-code:ip", ip),
			CODE_IP_WINDOW_MS,
			CODES_PER_IP,
		),
	]);

	return byAddress && byIp;
}

async function mayReceiveCode(email: string): Promise<boolean> {
	const existing = await db.user.findFirst({
		where: { email: { equals: email, mode: "insensitive" } },
		select: { id: true },
	});

	return existing !== null || mayCreateAccount(email);
}

let deliveries: Promise<unknown> = Promise.resolve();

export function settleDeliveries(): Promise<unknown> {
	return deliveries;
}

export async function deliverSignInCode(data: {
	email: string;
	otp: string;
	type: string;
}): Promise<void> {
	if (data.type !== "sign-in" || !mailConfigured()) return;

	const delivery = deliver(normalizeEmailAddress(data.email), data.otp).catch(
		() => undefined,
	);
	deliveries = Promise.all([deliveries, delivery]);
}

async function deliver(email: string, otp: string): Promise<void> {
	if (!(await mayReceiveCode(email))) return;

	await sendMail({
		to: email,
		subject: `Votre code de connexion Lokoto : ${otp}`,
		text: `Votre code de connexion Lokoto est ${otp}.\n\nIl est valable 10 minutes et ne sert qu’une fois. Si vous n’avez rien demandé, ignorez ce message.`,
	});
}
