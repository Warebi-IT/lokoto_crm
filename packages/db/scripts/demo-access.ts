import "@crm/env/load";

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1"]);
const ROLES = { gerant: "owner", employe: "member" } as const;
const DEMO_SLUG = "demo";
const DEMO_NAME = "Dakar Auto Location (démo)";
const DEMO_MARKER = "lokoto-demo";

function fail(message: string): never {
	console.error(`\n  ${message}\n`);
	process.exit(1);
}

function hostOf(url: string | undefined): string | null {
	if (!url) return null;
	try {
		return new URL(url).hostname;
	} catch {
		return null;
	}
}

const [email, roleArg = "gerant"] = process.argv.slice(2);

if (!email || !email.includes("@")) {
	fail("Usage : bun run demo:access <email> [gerant|employe]");
}

if (!(roleArg in ROLES)) {
	fail(`Rôle inconnu « ${roleArg} ». Choisissez gerant ou employe.`);
}

if (process.env.NODE_ENV === "production") {
	fail("Refusé : NODE_ENV vaut production.");
}

const host = hostOf(process.env.BDD_URL);

if (!host || !LOCAL_HOSTS.has(host)) {
	fail(
		`Refusé : la base n’est pas locale (${host ?? "BDD_URL absent ou illisible"}). Ce script ne tourne que sur localhost ou 127.0.0.1.`,
	);
}

const { db } = await import("../src/client");

try {
	const agency = await db.organization.findUnique({
		where: { slug: DEMO_SLUG },
		select: { id: true, name: true, metadata: true },
	});

	if (
		!agency ||
		(agency.name !== DEMO_NAME && !agency.metadata?.includes(DEMO_MARKER))
	) {
		fail("L’agence de démo n’existe pas. Lancez d’abord bun run db:seed.");
	}

	const user = await db.user.findFirst({
		where: { email: { equals: email.trim(), mode: "insensitive" } },
		select: {
			id: true,
			email: true,
			accounts: { where: { providerId: "google" }, select: { id: true } },
			members: { select: { organizationId: true } },
		},
	});

	if (!user || user.accounts.length === 0) {
		fail(
			"Ce compte ne s’est jamais connecté avec Google sur cette base. Connectez-vous une fois, puis relancez la commande.",
		);
	}

	const elsewhere = user.members.some((m) => m.organizationId !== agency.id);

	if (elsewhere) {
		fail(
			"Ce compte appartient déjà à une autre agence. Lokoto ne gère qu’une agence par compte : utilisez un autre compte Google pour la démo.",
		);
	}

	const role = ROLES[roleArg as keyof typeof ROLES];

	await db.member.upsert({
		where: {
			organizationId_userId: { organizationId: agency.id, userId: user.id },
		},
		create: {
			id: crypto.randomUUID(),
			organizationId: agency.id,
			userId: user.id,
			role,
			createdAt: new Date(),
		},
		update: { role },
	});

	await db.session.updateMany({
		where: { userId: user.id },
		data: { activeOrganizationId: agency.id },
	});

	console.log(
		`\n  ${user.email} est ${roleArg === "gerant" ? "gérant" : "employé"} de « ${agency.name} ». Rechargez la page /${DEMO_SLUG}.\n`,
	);
} finally {
	await db.$disconnect();
}
