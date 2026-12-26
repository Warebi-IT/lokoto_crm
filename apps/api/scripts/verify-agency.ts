import "@crm/env/load";

import { createInterface } from "node:readline/promises";
import { db } from "@crm/db";
import {
	agencyForVerification,
	DECISIONS,
	decideVerification,
	isDecision,
} from "../src/workspace/agency-verification";

function databaseHost(): string {
	try {
		return new URL(process.env.BDD_URL ?? "").host || "(inconnu)";
	} catch {
		return "(inconnu)";
	}
}

async function main() {
	const [slug, decision, ...rest] = process.argv.slice(2);
	const reason = rest.join(" ").trim() || null;

	if (!slug || !decision || !isDecision(decision)) {
		console.error(
			`Usage : bun run --filter=api agency:verify <adresse> <${DECISIONS.join("|")}> [motif]`,
		);
		process.exit(1);
	}

	if (decision === "REFUSEE" && !reason) {
		console.error("Un refus demande un motif : l'entreprise le lira.");
		process.exit(1);
	}

	const agency = await agencyForVerification(db, slug);

	if (!agency) {
		console.error(`Aucune entreprise à l'adresse « ${slug} ».`);
		process.exit(1);
	}

	console.log(`Base       : ${databaseHost()}`);
	console.log(`Entreprise : ${agency.name}`);
	console.log(`NINEA      : ${agency.ninea ?? "—"}`);
	console.log(`RCCM       : ${agency.rccm ?? "—"}`);
	console.log(`Statut     : ${agency.verificationStatus} → ${decision}`);
	if (reason) console.log(`Motif      : ${reason}`);

	const prompt = createInterface({
		input: process.stdin,
		output: process.stdout,
	});
	const answer = (await prompt.question("Confirmer ? Tapez « oui » : ")).trim();
	prompt.close();

	if (answer.toLowerCase() !== "oui") {
		console.log("Rien n'a été modifié.");
		return;
	}

	const next = await decideVerification(db, agency, decision, reason);
	console.log(`Statut enregistré : ${next}.`);
}

main()
	.catch((error) => {
		console.error(error instanceof Error ? error.message : error);
		process.exitCode = 1;
	})
	.finally(() => db.$disconnect());
