import { mailboxGrantsNeeded } from "@crm/auth";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthHeading, AuthShell } from "@/components/auth-shell";
import { t } from "@/lib/i18n";
import { requireSession, signInAccounts } from "@/lib/session";
import { GrantAccess } from "./grant-access";

export const metadata: Metadata = {
	title: t.auth.autoriserLAcces,
};

export const instant = false;

const DESCRIPTION: Record<string, string> = {
	google: t.auth.lApplicationLitVotreGmailEt,
	microsoft: t.auth.lApplicationLitVosEMails,
};

const BOTH = t.auth.lApplicationLitVosEMails2;

export default async function GrantAccessPage() {
	const { user } = await requireSession();

	const providers = mailboxGrantsNeeded(await signInAccounts(user.id));

	if (providers.length === 0) {
		redirect("/");
	}

	const only = providers.length === 1 ? providers[0] : undefined;

	return (
		<AuthShell>
			<AuthHeading
				title={t.auth.encoreUneEtape}
				description={(only ? DESCRIPTION[only] : undefined) ?? BOTH}
			/>

			<GrantAccess providers={providers} />

			<p className="text-center text-muted-foreground text-sm/5">
				{t.auth.seulesLesConversationsAvecDesClients}
			</p>
		</AuthShell>
	);
}
