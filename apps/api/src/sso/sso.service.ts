import {
	auth,
	canConfigureSso,
	emailDomain,
	isGoogleConfigured,
	isMicrosoftConfigured,
	isPublicEmailDomain,
	isWorkspaceRole,
	mailConfigured,
	signUpOpen,
	splitSsoDomains,
	ssoCallbackBase,
	ssoCallbackURL,
	ssoProviderName,
	type WorkspaceRole,
} from "@crm/auth";
import type { Db, Prisma } from "@crm/db";
import { requireTenant } from "@crm/db/tenant";
import {
	BadRequestException,
	ForbiddenException,
	HttpException,
	Injectable,
	InternalServerErrorException,
	Logger,
} from "@nestjs/common";
import { APIError } from "better-auth/api";
import { InjectDatabase } from "../database/database.constants";
import { type ListResult, paginate, resolveOrderBy } from "../trpc/list-input";
import type {
	DeleteSsoProviderInput,
	RegisterSsoProviderInput,
	SsoProviderListInput,
} from "./sso.contracts";

export interface PublicSsoProvider {
	providerId: string;
	name: string;
}

export interface SignInOptions {
	emailCode: boolean;
	google: boolean;
	microsoft: boolean;
	providers: PublicSsoProvider[];
}

export interface SsoProvider {
	providerId: string;
	name: string;
	type: "oidc" | "saml";
	issuer: string;
	domains: string[];
	clientIdLastFour: string | null;
	callbackURL: string;
}

export interface SsoSettings {
	available: boolean;
	canConfigure: boolean;
	callbackBase: string;
}

const PROVIDER_SELECT = {
	providerId: true,
	issuer: true,
	domain: true,
	oidcConfig: true,
	samlConfig: true,
} satisfies Prisma.SsoProviderSelect;

type ProviderRow = Prisma.SsoProviderGetPayload<{
	select: typeof PROVIDER_SELECT;
}>;

const SORTABLE: Record<
	string,
	(dir: "asc" | "desc") => Prisma.SsoProviderOrderByWithRelationInput
> = {
	providerId: (dir) => ({ providerId: dir }),
	domain: (dir) => ({ domain: dir }),
	issuer: (dir) => ({ issuer: dir }),
};

const STATUS_BY_CODE: Record<string, number> = {
	BAD_REQUEST: 400,
	UNAUTHORIZED: 401,
	FORBIDDEN: 403,
	NOT_FOUND: 404,
	CONFLICT: 409,
	UNPROCESSABLE_ENTITY: 400,
};

function lastFour(clientId: unknown): string | null {
	return typeof clientId === "string" && clientId.length >= 4
		? clientId.slice(-4)
		: null;
}

function parseConfig(value: string | null): Record<string, unknown> | null {
	if (!value) return null;

	try {
		const parsed: unknown = JSON.parse(value);
		return parsed && typeof parsed === "object"
			? (parsed as Record<string, unknown>)
			: null;
	} catch {
		return null;
	}
}

function toProvider(row: ProviderRow): SsoProvider {
	const oidc = parseConfig(row.oidcConfig);

	return {
		providerId: row.providerId,
		name: ssoProviderName(row.providerId),
		type: row.samlConfig ? "saml" : "oidc",
		issuer: row.issuer,
		domains: splitSsoDomains(row.domain),
		clientIdLastFour: oidc ? lastFour(oidc.clientId) : null,
		callbackURL: ssoCallbackURL(row.providerId),
	};
}

@Injectable()
export class SsoService {
	private readonly logger = new Logger(SsoService.name);

	constructor(@InjectDatabase() private readonly db: Db) {}

	async signInOptions(): Promise<SignInOptions> {
		if (signUpOpen()) {
			return {
				emailCode: mailConfigured(),
				google: isGoogleConfigured(),
				microsoft: false,
				providers: [],
			};
		}

		const rows = await this.db.ssoProvider.findMany({
			select: { providerId: true },
			orderBy: { providerId: "asc" },
		});

		return {
			emailCode: mailConfigured(),
			google: isGoogleConfigured(),
			microsoft: isMicrosoftConfigured(),
			providers: rows.map((row) => ({
				providerId: row.providerId,
				name: ssoProviderName(row.providerId),
			})),
		};
	}

	async settings(userId: string): Promise<SsoSettings> {
		return {
			available: !signUpOpen(),
			canConfigure: canConfigureSso(await this.roleOf(userId)),
			callbackBase: ssoCallbackBase(),
		};
	}

	async list(input: SsoProviderListInput): Promise<ListResult<SsoProvider>> {
		const where = this.searchWhere(input.q);
		const { skip, take } = paginate(input);

		const [rows, total] = await Promise.all([
			this.db.ssoProvider.findMany({
				where,
				skip,
				take,
				select: PROVIDER_SELECT,
				orderBy: resolveOrderBy(input, SORTABLE, { providerId: "asc" }),
			}),
			this.db.ssoProvider.count({ where }),
		]);

		return { rows: rows.map(toProvider), total, facetCounts: {} };
	}

	async register(
		userId: string,
		headers: Headers,
		input: RegisterSsoProviderInput,
	): Promise<SsoProvider> {
		await this.requireConfigurer(userId);

		const domains = splitSsoDomains(input.domain);

		if (domains.length === 0) {
			throw new BadRequestException(
				"Indiquez le domaine e-mail de connexion de votre équipe, par exemple agence.sn.",
			);
		}

		await this.assertDomainsAllowed(userId, domains);

		await this.call(() =>
			auth.api.registerSSOProvider({
				headers,
				body: {
					providerId: input.providerId,
					issuer: input.issuer,
					domain: domains.join(","),
					organizationId: requireTenant(),
					oidcConfig: {
						clientId: input.clientId,
						clientSecret: input.clientSecret,
						pkce: true,
					},
				},
			}),
		);

		this.logger.log({
			message: "SSO provider registered",
			userId,
			providerId: input.providerId,
			issuer: input.issuer,
		});

		const row = await this.db.ssoProvider.findUniqueOrThrow({
			where: { providerId: input.providerId },
			select: PROVIDER_SELECT,
		});

		return toProvider(row);
	}

	async remove(
		userId: string,
		headers: Headers,
		input: DeleteSsoProviderInput,
	): Promise<{ providerId: string }> {
		await this.requireConfigurer(userId);

		await this.call(() =>
			auth.api.deleteSSOProvider({
				headers,
				body: { providerId: input.providerId },
			}),
		);

		this.logger.log({
			message: "SSO provider removed",
			userId,
			providerId: input.providerId,
		});

		return { providerId: input.providerId };
	}

	private searchWhere(q: string): Prisma.SsoProviderWhereInput {
		const term = q.trim();
		const where: Prisma.SsoProviderWhereInput = {
			organizationId: requireTenant(),
		};

		if (term) {
			where.OR = [
				{ providerId: { contains: term, mode: "insensitive" } },
				{ domain: { contains: term, mode: "insensitive" } },
				{ issuer: { contains: term, mode: "insensitive" } },
			];
		}

		return where;
	}

	private async call<T>(run: () => Promise<T>): Promise<T> {
		try {
			return await run();
		} catch (error) {
			if (error instanceof APIError) {
				const status =
					STATUS_BY_CODE[error.body?.code ?? ""] ?? error.statusCode;

				throw new HttpException(
					error.body?.message ?? "The identity provider could not be saved.",
					typeof status === "number" ? status : 400,
				);
			}

			this.logger.error(
				{ message: "SSO provider call failed" },
				error instanceof Error ? error.stack : String(error),
			);

			throw new InternalServerErrorException(
				"Impossible de joindre le fournisseur d’identité.",
			);
		}
	}

	private async assertDomainsAllowed(
		userId: string,
		domains: string[],
	): Promise<void> {
		const publicDomain = domains.find(isPublicEmailDomain);

		if (publicDomain) {
			throw new BadRequestException(
				`Le domaine ${publicDomain} est une messagerie publique : indiquez le domaine propre à votre agence.`,
			);
		}

		const user = await this.db.user.findUnique({
			where: { id: userId },
			select: { email: true },
		});
		const ownDomain = user ? emailDomain(user.email) : null;
		const foreign = domains.find((domain) => domain !== ownDomain);

		if (foreign) {
			throw new BadRequestException(
				`Le domaine ${foreign} ne correspond pas à votre adresse e-mail. Seul le domaine de votre propre adresse peut être déclaré.`,
			);
		}

		const taken = await this.db.ssoProvider.findMany({
			where: {
				NOT: { organizationId: requireTenant() },
				OR: domains.map((domain) => ({
					domain: { contains: domain, mode: "insensitive" as const },
				})),
			},
			select: { domain: true },
		});

		const claimed = domains.find((domain) =>
			taken.some((row) => splitSsoDomains(row.domain).includes(domain)),
		);

		if (claimed) {
			throw new BadRequestException(
				`Le domaine ${claimed} est déjà utilisé par une autre agence.`,
			);
		}
	}

	private async requireConfigurer(userId: string): Promise<void> {
		if (signUpOpen()) {
			throw new ForbiddenException(
				"La connexion par fournisseur d’identité n’est pas proposée.",
			);
		}

		if (!canConfigureSso(await this.roleOf(userId))) {
			throw new ForbiddenException(
				"Seul un gérant peut modifier les moyens de connexion.",
			);
		}
	}

	private async roleOf(userId: string): Promise<WorkspaceRole | null> {
		const member = await this.db.member.findUnique({
			where: {
				organizationId_userId: { organizationId: requireTenant(), userId },
			},
			select: { role: true },
		});

		if (!member) return null;

		return isWorkspaceRole(member.role) ? member.role : "member";
	}
}
