import { sso } from "@better-auth/sso";
import { db } from "@crm/db";
import {
	type BetterAuthOptions,
	type BetterAuthPlugin,
	betterAuth,
} from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { emailOTP } from "better-auth/plugins/email-otp";
import { organization } from "better-auth/plugins/organization";
import { AUTH_COOKIE_PREFIX } from "./cookies";
import {
	clientIpOf,
	consumeCodeQuota,
	deliverSignInCode,
	EMAIL_CODE_ATTEMPTS,
	EMAIL_CODE_LENGTH,
	EMAIL_CODE_TTL_SECONDS,
	SEND_CODE_PATH,
	SIGN_IN_CODE_PATH,
} from "./email-code";
import { env } from "./env";
import { DISABLED_AUTH_PATHS, refuseAuthRequest } from "./guards";
import { mailConfigured } from "./mail";
import { resolveActiveOrganization } from "./organization";
import { GOOGLE_PROVIDER_ID, MICROSOFT_PROVIDER_ID } from "./scopes";
import {
	isSafeCallbackURL,
	mayCreateAccount,
	nameFromEmail,
	signUpOpen,
} from "./sign-up";
import { notifySignedIn } from "./signed-in";
import { emailMatchesSsoDomains } from "./sso-domains";
import { primaryWorkspaceDomain } from "./workspace";

const socialProviders: NonNullable<BetterAuthOptions["socialProviders"]> = {};

if (env.google) {
	socialProviders.google = {
		...env.google,

		accessType: "offline",

		...(primaryWorkspaceDomain() ? { hd: primaryWorkspaceDomain() } : {}),
	};
}

if (env.microsoft) {
	socialProviders.microsoft = {
		clientId: env.microsoft.clientId,
		clientSecret: env.microsoft.clientSecret,
		tenantId: env.microsoft.tenantId,

		prompt: "select_account",

		disableProfilePhoto: true,

		mapProfileToUser: (profile) => ({
			email: profile.email ?? profile.preferred_username ?? profile.upn,
		}),
	};
}

const AUTH_BASE_PATH = "/api/auth";

function authPath(request: Request): string {
	const pathname = new URL(request.url).pathname;
	const index = pathname.indexOf(AUTH_BASE_PATH);
	const path =
		index === -1 ? pathname : pathname.slice(index + AUTH_BASE_PATH.length);
	return path.replace(/\/+$/, "") || "/";
}

async function requestBody(request: Request): Promise<unknown> {
	if (request.method !== "POST") return undefined;
	try {
		return await request.clone().json();
	} catch {
		return undefined;
	}
}

function refuse(status: number, message: string) {
	return {
		response: new Response(JSON.stringify({ message }), {
			status,
			headers: { "content-type": "application/json" },
		}),
	};
}

async function refuseEmailCode(request: Request, path: string, body: unknown) {
	if (path !== SEND_CODE_PATH && path !== SIGN_IN_CODE_PATH) return null;

	if (!mailConfigured()) return refuse(404, "Not Found");

	if (path !== SEND_CODE_PATH) return null;

	const fields = (body ?? {}) as { email?: unknown; type?: unknown };

	if (fields.type !== "sign-in" || typeof fields.email !== "string") {
		return refuse(400, "Saisissez une adresse e-mail valide.");
	}

	if (!(await consumeCodeQuota(fields.email, clientIpOf(request)))) {
		return refuse(
			429,
			"Trop de codes demandés. Réessayez dans quelques minutes.",
		);
	}

	return null;
}

const requestGuard = {
	id: "lokoto-request-guard",
	async onRequest(request: Request) {
		const path = authPath(request);
		const body = await requestBody(request);
		const refusal = refuseAuthRequest(
			{ path, body, signUpOpen: signUpOpen() },
			(value) => isSafeCallbackURL(value, env.appUrls),
		);

		if (refusal) return refuse(refusal.status, refusal.message);

		return (await refuseEmailCode(request, path, body)) ?? undefined;
	},
} satisfies BetterAuthPlugin;

const SERVER_ONLY_PATHS: ReadonlySet<string> = new Set([
	"/sso/register",
	"/sso/update-provider",
	"/sso/delete-provider",
]);

export function isServerOnlyPath(path: string): boolean {
	return SERVER_ONLY_PATHS.has(path) || path.startsWith("/organization/");
}

const BUILT_IN_PROVIDERS: ReadonlySet<string> = new Set([
	GOOGLE_PROVIDER_ID,
	MICROSOFT_PROVIDER_ID,
	"credential",
]);

async function assertSsoEmailDomain(
	providerId: string,
	userId: string,
): Promise<void> {
	if (BUILT_IN_PROVIDERS.has(providerId)) return;

	const provider = await db.ssoProvider.findUnique({
		where: { providerId },
		select: { domain: true },
	});

	if (!provider) return;

	const user = await db.user.findUnique({
		where: { id: userId },
		select: { email: true },
	});

	if (!user || !emailMatchesSsoDomains(user.email, provider.domain)) {
		throw new APIError("FORBIDDEN", {
			message:
				"Cette adresse e-mail ne fait pas partie du domaine de ce fournisseur de connexion.",
		});
	}
}

export const auth = betterAuth({
	appName: "Lokoto",
	baseURL: env.authUrl,

	database: prismaAdapter(db, {
		provider: "postgresql",
	}),

	emailAndPassword: {
		enabled: false,
	},

	disabledPaths: [...DISABLED_AUTH_PATHS],

	socialProviders,

	account: {
		updateAccountOnSignIn: false,
		accountLinking: {
			enabled: true,
			trustedProviders: [GOOGLE_PROVIDER_ID],
		},
	},

	session: {
		expiresIn: 60 * 60 * 24 * 7,
		updateAge: 60 * 60 * 24,
		cookieCache: {
			enabled: true,
			maxAge: 5 * 60,
		},
	},

	rateLimit: {
		enabled: true,
		storage: "database",
	},

	advanced: {
		cookiePrefix: AUTH_COOKIE_PREFIX,

		useSecureCookies: env.secureCookies,
		...(env.cookieDomain && {
			crossSubDomainCookies: {
				enabled: true,
				domain: env.cookieDomain,
			},
		}),
	},

	trustedOrigins: [...env.trustedOrigins],
	hooks: {
		before: createAuthMiddleware(async (ctx) => {
			if (ctx.request && isServerOnlyPath(ctx.path)) {
				throw new APIError("FORBIDDEN", {
					message:
						"Les moyens de connexion se règlent dans les paramètres de l'agence.",
				});
			}
		}),
	},

	plugins: [
		requestGuard,

		organization({
			allowUserToCreateOrganization: false,
			disableOrganizationDeletion: true,
			creatorRole: "owner",

			schema: {
				organization: {
					additionalFields: {
						website: {
							type: "string",
							required: false,
						},
					},
				},
			},
		}),

		sso({
			organizationProvisioning: { disabled: true },
		}),

		emailOTP({
			otpLength: EMAIL_CODE_LENGTH,
			expiresIn: EMAIL_CODE_TTL_SECONDS,
			allowedAttempts: EMAIL_CODE_ATTEMPTS,
			storeOTP: "hashed",
			sendVerificationOTP: deliverSignInCode,
		}),
	],

	databaseHooks: {
		account: {
			create: {
				before: async (account) => {
					await assertSsoEmailDomain(account.providerId, account.userId);
					return { data: account };
				},
			},
		},

		user: {
			create: {
				before: async (user) => {
					if (!(await mayCreateAccount(user.email))) {
						throw new APIError("FORBIDDEN", {
							message:
								"Les inscriptions ne sont pas encore ouvertes. Connectez-vous avec l’adresse à laquelle votre entreprise vous a invité.",
						});
					}

					return {
						data: {
							...user,
							name: user.name?.trim() || nameFromEmail(user.email),
						},
					};
				},
			},
		},

		session: {
			create: {
				before: async (session) => {
					const workspaceId = await resolveActiveOrganization(session.userId);

					return {
						data: { ...session, activeOrganizationId: workspaceId ?? null },
					};
				},

				after: async (session) => {
					const user = await db.user.findUnique({
						where: { id: session.userId },
						select: { id: true, email: true },
					});

					if (user) await notifySignedIn(user);
				},
			},
		},
	},
});

export type Auth = typeof auth;
export type Session = typeof auth.$Infer.Session;
export type SessionUser = Session["user"];
