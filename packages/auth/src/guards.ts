import { MICROSOFT_PROVIDER_ID } from "./scopes";

const ORGANIZATION_PATHS = [
	"accept-invitation",
	"add-team-member",
	"cancel-invitation",
	"check-slug",
	"create",
	"create-role",
	"create-team",
	"delete",
	"delete-role",
	"get-active-member",
	"get-active-member-role",
	"get-full-organization",
	"get-invitation",
	"get-role",
	"has-permission",
	"invite-member",
	"leave",
	"list",
	"list-invitations",
	"list-members",
	"list-roles",
	"list-team-members",
	"list-teams",
	"list-user-invitations",
	"list-user-teams",
	"reject-invitation",
	"remove-member",
	"remove-team",
	"remove-team-member",
	"set-active",
	"set-active-team",
	"update",
	"update-member-role",
	"update-role",
	"update-team",
].map((path) => `/organization/${path}`);

const SSO_MANAGEMENT_PATHS = [
	"/sso/register",
	"/sso/update-provider",
	"/sso/delete-provider",
	"/sso/get-provider",
	"/sso/providers",
	"/sso/request-domain-verification",
	"/sso/verify-domain",
	"/sso/saml2/callback",
	"/sso/saml2/sp/acs",
	"/sso/saml2/sp/metadata",
	"/sso/saml2/sp/slo",
];

const EMAIL_OTP_UNUSED_PATHS = [
	"/email-otp/check-verification-otp",
	"/email-otp/verify-email",
	"/email-otp/request-password-reset",
	"/forget-password/email-otp",
	"/email-otp/reset-password",
	"/email-otp/request-email-change",
	"/email-otp/change-email",
];

export const DISABLED_AUTH_PATHS: readonly string[] = [
	...ORGANIZATION_PATHS,
	...SSO_MANAGEMENT_PATHS,
	...EMAIL_OTP_UNUSED_PATHS,
];

const CALLBACK_FIELDS = [
	"callbackURL",
	"errorCallbackURL",
	"newUserCallbackURL",
] as const;

export type AuthRequest = {
	path: string;
	body?: unknown;
	signUpOpen: boolean;
};

export type Refusal = { status: 400 | 403 | 404; message: string };

function field(body: unknown, key: string): unknown {
	return body && typeof body === "object"
		? (body as Record<string, unknown>)[key]
		: undefined;
}

function isUnder(path: string, prefix: string): boolean {
	return path === prefix || path.startsWith(`${prefix}/`);
}

export function refuseAuthRequest(
	request: AuthRequest,
	isSafeCallback: (value: unknown) => boolean,
): Refusal | null {
	const { path, body, signUpOpen } = request;

	if (isUnder(path, "/organization")) {
		return { status: 404, message: "Not Found" };
	}

	if (isUnder(path, "/sso/saml2")) {
		return { status: 404, message: "Not Found" };
	}

	if (signUpOpen) {
		if (path === "/sign-in/sso" || isUnder(path, "/sso")) {
			return {
				status: 403,
				message: "La connexion par fournisseur d’identité n’est pas proposée.",
			};
		}

		const provider = field(body, "provider");
		const microsoft =
			provider === MICROSOFT_PROVIDER_ID ||
			isUnder(path, `/callback/${MICROSOFT_PROVIDER_ID}`) ||
			isUnder(path, `/oauth2/callback/${MICROSOFT_PROVIDER_ID}`);

		if (microsoft) {
			return {
				status: 403,
				message: "La connexion avec Microsoft n’est pas proposée.",
			};
		}
	}

	for (const key of CALLBACK_FIELDS) {
		if (!isSafeCallback(field(body, key))) {
			return {
				status: 400,
				message: "Cette adresse de retour n’est pas autorisée.",
			};
		}
	}

	return null;
}
