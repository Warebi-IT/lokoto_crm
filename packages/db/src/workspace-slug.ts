export const DEFAULT_WORKSPACE_SLUG = "workspace";

export const MAX_SLUG = 48;

export const RESERVED_SLUGS: readonly string[] = [
	"_next",
	"a",
	"abonnement",
	"admin",
	"agent",
	"agents",
	"api",
	"app",
	"chat",
	"conditions",
	"confidentialite",
	"connexion",
	"contacts",
	"eve",
	"grant-access",
	"inscription",
	"invitation",
	"join",
	"lokoto",
	"market",
	"onboarding",
	"rental-contracts",
	"settings",
	"sign-in",
	"support",
	"vehicles",
	"www",
];

export function workspaceSlug(name: string): string {
	const base = name
		.normalize("NFKD")
		.replace(/\p{M}/gu, "")
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, "-")
		.slice(0, MAX_SLUG)
		.replace(/^-+|-+$/g, "");

	if (!base) return DEFAULT_WORKSPACE_SLUG;

	return RESERVED_SLUGS.includes(base) ? `${base}-crm` : base;
}
