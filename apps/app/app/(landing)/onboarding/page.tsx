import { DEFAULT_WORKSPACE_NAME } from "@crm/auth";
import type { Metadata } from "next";
import { AuthHeading, AuthShell } from "@/components/auth-shell";
import { t } from "@/lib/i18n";
import { requireSession } from "@/lib/session";
import { OnboardingForm } from "./onboarding-form";

export const metadata: Metadata = {
	title: t.auth.configuration,
};

export const instant = false;

export default async function OnboardingPage() {
	await requireSession();

	return (
		<AuthShell>
			<AuthHeading
				title={t.auth.presentezNousVotreAgence}
				description={t.auth.deuxInformationsUneSeuleFoisLe}
			/>

			<OnboardingForm placeholder={DEFAULT_WORKSPACE_NAME} />
		</AuthShell>
	);
}
