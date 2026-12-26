import "@crm/env/load";
import { db } from "@crm/db";
import { isWorkspaceEmail } from "./workspace";

export { LEGAL_TEXTS_READY, TERMS_VERSION } from "./legal";

import { signUpOpen } from "./sign-up-open";

export { signUpOpen };

export const INVITATION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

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

export function nameFromEmail(email: string | null | undefined): string {
	const local = normalizeEmailAddress(email).split("@")[0] ?? "";
	const words = local
		.replace(/\+.*$/, "")
		.split(/[._-]+/)
		.filter((word) => /\p{L}/u.test(word));

	if (words.length === 0) return local || "Lokoto";

	return words
		.map((word) => word.charAt(0).toUpperCase() + word.slice(1))
		.join(" ");
}
