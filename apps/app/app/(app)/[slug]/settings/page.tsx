import { can } from "@crm/auth/permissions";
import type { Metadata } from "next";
import { Suspense } from "react";
import {
	PageShell,
	PageShellContent,
	PageShellDescription,
	PageShellHeader,
	PageShellHeading,
	PageShellLoading,
	PageShellTitle,
} from "@/components/page-shell";
import { t } from "@/lib/i18n";
import { requireSession } from "@/lib/session";
import { HydrateClient } from "@/lib/trpc/hydrate";
import { getServerQueryClient, getServerTrpc } from "@/lib/trpc/server";
import { AgencyProfileForm } from "./agency-profile-form";
import { AgentCost } from "./agent-cost";
import { VerificationCard } from "./verification-card";
import { WorkspaceForm } from "./workspace-form";

export const metadata: Metadata = {
	title: t.settings.general,
};

export default function GeneralSettingsPage() {
	return (
		<PageShell>
			<PageShellHeader>
				<PageShellHeading>
					<PageShellTitle>{t.settings.general}</PageShellTitle>
					<PageShellDescription>
						{t.settings.votreAgenceEtLeCoutDe}
					</PageShellDescription>
				</PageShellHeading>
			</PageShellHeader>

			<PageShellContent>
				<Suspense fallback={<PageShellLoading />}>
					<Settings />
				</Suspense>
			</PageShellContent>
		</PageShell>
	);
}

async function Settings() {
	await requireSession();

	const trpc = getServerTrpc();
	const queryClient = getServerQueryClient();

	const workspace = await queryClient.fetchQuery(
		trpc.workspace.get.queryOptions(),
	);
	const manager = can(workspace.viewerRole, "team.manage");
	if (manager) {
		await queryClient.prefetchQuery(trpc.workspace.agentUsage.queryOptions());
	}

	return (
		<HydrateClient>
			<div className="flex w-full max-w-160 flex-col gap-8">
				<WorkspaceForm />
				<VerificationCard />
				<AgencyProfileForm />
				{manager ? <AgentCost /> : null}
			</div>
		</HydrateClient>
	);
}
