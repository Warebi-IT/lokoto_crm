import { LEGAL_TEXTS_READY } from "./legal";

type SignUpEnv = { SIGN_UP_OPEN?: string; NODE_ENV?: string };

export function signUpOpen(
	env: SignUpEnv = process.env,
	legalReady: boolean = LEGAL_TEXTS_READY,
): boolean {
	if (env.SIGN_UP_OPEN !== "true") return false;

	return env.NODE_ENV !== "production" || legalReady;
}
