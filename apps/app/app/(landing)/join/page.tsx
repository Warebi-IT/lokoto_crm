import type { Metadata } from "next";
import { AuthHeading, AuthShell } from "@/components/auth-shell";
import { t } from "@/lib/i18n";
import { requireSession } from "@/lib/session";
import { JoinForm } from "./join-form";

export const metadata: Metadata = {
	title: t.auth.rejoindreUneEntreprise,
};

export const instant = false;

export default async function JoinPage() {
	await requireSession();

	return (
		<AuthShell>
			<AuthHeading
				title={t.auth.rejoignezVotreEntreprise}
				description={t.auth.saisissezLeCodeDeVotreEntreprise}
			/>

			<JoinForm />
		</AuthShell>
	);
}
