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
import { FinanceView } from "./finance-view";

export const metadata: Metadata = {
	title: t.finance.finance,
};

export default function FinancePage() {
	return (
		<PageShell>
			<PageShellHeader>
				<PageShellHeading>
					<PageShellTitle>{t.finance.finance}</PageShellTitle>
					<PageShellDescription>
						{t.finance.chiffreDAffairesChargesEtRentabilite}
					</PageShellDescription>
				</PageShellHeading>
			</PageShellHeader>

			<PageShellContent>
				<Suspense fallback={<PageShellLoading />}>
					<Finance />
				</Suspense>
			</PageShellContent>
		</PageShell>
	);
}

async function Finance() {
	await requireSession();

	const trpc = getServerTrpc();
	const queryClient = getServerQueryClient();
	const workspace = await queryClient.fetchQuery(
		trpc.workspace.get.queryOptions(),
	);

	if (!can(workspace.viewerRole, "revenue.view")) {
		return (
			<p className="text-muted-foreground text-sm">
				{t.finance.reservedToManagers}
			</p>
		);
	}

	await Promise.all([
		queryClient.prefetchQuery(trpc.profitability.summary.queryOptions({})),
		queryClient.prefetchQuery(trpc.profitability.topVehicles.queryOptions({})),
		queryClient.prefetchQuery(trpc.profitability.topClients.queryOptions({})),
		queryClient.prefetchQuery(trpc.profitability.bySegment.queryOptions({})),
	]);

	return (
		<HydrateClient>
			<FinanceView />
		</HydrateClient>
	);
}
