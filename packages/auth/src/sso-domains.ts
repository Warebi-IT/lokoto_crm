export const PUBLIC_EMAIL_DOMAINS: ReadonlySet<string> = new Set([
	"gmail.com",
	"googlemail.com",
	"yahoo.com",
	"yahoo.fr",
	"ymail.com",
	"outlook.com",
	"outlook.fr",
	"hotmail.com",
	"hotmail.fr",
	"live.com",
	"live.fr",
	"msn.com",
	"icloud.com",
	"me.com",
	"mac.com",
	"aol.com",
	"proton.me",
	"protonmail.com",
	"gmx.com",
	"gmx.fr",
	"mail.com",
	"orange.fr",
	"orange.sn",
	"free.fr",
	"sfr.fr",
	"laposte.net",
	"wanadoo.fr",
	"yandex.com",
	"zoho.com",
]);

export function splitSsoDomains(value: string): string[] {
	return value
		.split(",")
		.map((part) =>
			part
				.trim()
				.replace(/^https?:\/\//i, "")
				.replace(/\/.*$/, "")
				.toLowerCase(),
		)
		.filter(Boolean);
}

export function emailDomain(email: string): string | null {
	const at = email.lastIndexOf("@");
	if (at < 0) return null;
	const domain = email
		.slice(at + 1)
		.trim()
		.toLowerCase();
	return domain || null;
}

export function isPublicEmailDomain(domain: string): boolean {
	return PUBLIC_EMAIL_DOMAINS.has(domain.toLowerCase());
}

export function emailMatchesSsoDomains(
	email: string,
	providerDomains: string,
): boolean {
	const domain = emailDomain(email);
	if (!domain) return false;
	return splitSsoDomains(providerDomains).includes(domain);
}
