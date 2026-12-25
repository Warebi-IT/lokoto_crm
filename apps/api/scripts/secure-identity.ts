import { db } from "@crm/db";
import {
	privatizeDocuments,
	sealIdentityNumbers,
} from "../src/contacts/identity-maintenance";

const current = process.env.BETTER_AUTH_SECRET?.trim();

if (!current) {
	process.stderr.write("BETTER_AUTH_SECRET manque : rien n’a été modifié.\n");
	process.exit(1);
}

const numbers = await sealIdentityNumbers(db, {
	current,
	previous: process.env.PREVIOUS_BETTER_AUTH_SECRET?.trim() || undefined,
});
process.stdout.write(
	`Numéros chiffrés : ${numbers.sealed}. Illisibles : ${numbers.unreadable}.\n`,
);

const files = await privatizeDocuments(db);
process.stdout.write(
	`Pièces passées en stockage privé : ${files.moved}. Échecs : ${files.failed}.\n`,
);

await db.$disconnect();
