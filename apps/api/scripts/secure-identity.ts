import { db } from "@crm/db";
import { currentIdentitySecret } from "@crm/db/identity-crypto";
import { sealIdentityNumbers } from "../src/contacts/identity-maintenance";

const current = currentIdentitySecret();

if (!current) {
	process.stderr.write(
		"IDENTITY_ENCRYPTION_KEY et BETTER_AUTH_SECRET manquent : rien n’a été modifié.\n",
	);
	process.exit(1);
}

const numbers = await sealIdentityNumbers(db, {
	current,
	previous:
		process.env.PREVIOUS_IDENTITY_ENCRYPTION_KEY?.trim() ||
		process.env.PREVIOUS_BETTER_AUTH_SECRET?.trim() ||
		(process.env.IDENTITY_ENCRYPTION_KEY?.trim()
			? process.env.BETTER_AUTH_SECRET?.trim()
			: undefined) ||
		undefined,
});
process.stdout.write(
	`Numéros chiffrés : ${numbers.sealed}. Illisibles : ${numbers.unreadable}.\n`,
);

await db.$disconnect();
