import "@crm/env/load";
import { db } from "@crm/db";
import { isWorkspaceEmail } from "./workspace";

export { LEGAL_TEXTS_READY, TERMS_VERSION } from "./legal";

import { LEGAL_TEXTS_READY } from "./legal";

export const INVITATION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

type SignUpEnv = { SIGN_UP_OPEN?: string; NODE_ENV?: string };

export function signUpOpen(
	env: SignUpEnv = process.env,
	legalReady: boolean = LEGAL_TEXTS_READY,
): boolean {
	if (env.SIGN_UP_OPEN !== "true") return false;

	return env.NODE_ENV !== "production" || legalReady;
}

export function normalizeEmailAddress(email: string | null | undefined) {
	return (email ?? "").trim().toLowerCase();
}

export async function hasPendingInvitation(
	email: string | null | undefined,
	now: Date = new Date(),
): Promise<boolean> {
	const address = normalizeEmailAddress(email);
	if (!address) return false;

	const invitation = await db.invitation.findFirst({
		where: {
			email: { equals: address, mode: "insensitive" },
			status: "pending",
			expiresAt: { gt: now },
		},
		select: { id: true },
	});

	return invitation !== null;
}

export function mayCreateOrganization(email: string | null | undefined) {
	return signUpOpen() || isWorkspaceEmail(email);
}

export async function mayCreateAccount(
	email: string | null | undefined,
): Promise<boolean> {
	if (mayCreateOrganization(email)) return true;

	return hasPendingInvitation(email);
}

export { isSafeCallbackURL, safeReturnPath } from "./return-path";
