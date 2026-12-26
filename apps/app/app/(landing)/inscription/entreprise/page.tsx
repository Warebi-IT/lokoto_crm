import { mayCreateOrganization } from "@crm/auth";
import type { Metadata } from "next";
import { redirect, unstable_rethrow } from "next/navigation";
import { AuthHeading, AuthShell } from "@/components/auth-shell";
import { t } from "@/lib/i18n";
import { CREATE_COMPANY_PATH, JOIN_PATH } from "@/lib/onboarding";
import { getSession } from "@/lib/session";
import { getServerQueryClient, getServerTrpc } from "@/lib/trpc/server";
import { CompanyForm } from "./company-form";

export const metadata: Metadata = {
	title: t.inscription.entrepriseForm.titre,
};

export const instant = false;

async function joined(): Promise<boolean> {
	try {
		const membership = await getServerQueryClient().fetchQuery(
			getServerTrpc().workspace.membership.queryOptions(),
		);
		return membership.joined;
	} catch (error) {
		unstable_rethrow(error);
		return false;
	}
}

export default async function CompanyPage() {
	const session = await getSession().catch((error: unknown) => {
		unstable_rethrow(error);
		return null;
	});

	if (!session) {
		redirect(`/sign-in?next=${encodeURIComponent(CREATE_COMPANY_PATH)}`);
	}

	if (await joined()) redirect("/");

	if (!mayCreateOrganization(session.user.email)) redirect(JOIN_PATH);

	return (
		<AuthShell>
			<AuthHeading
				title={t.inscription.entrepriseForm.titre}
				description={t.inscription.entrepriseForm.aide}
			/>
			<CompanyForm />
		</AuthShell>
	);
}
