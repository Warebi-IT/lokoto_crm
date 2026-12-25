import { can } from "@crm/auth/permissions";
import type { Metadata } from "next";
import { Suspense } from "react";
import {
	PageShell,
	PageShellActions,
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
import { FinancePeriodLine } from "./finance-board";
import { FinanceView } from "./finance-view";
import { FinancePeriodBar } from "./vehicle-results";

export const metadata: Metadata = {
	title: t.finance.finance,
};

export default function FinancePage() {
	return (
		<PageShell>
			<Suspense
				fallback={
					<PageShellHeader>
						<PageShellHeading>
							<PageShellTitle>{t.finance.finance}</PageShellTitle>
						</PageShellHeading>
					</PageShellHeader>
				}
			>
				<Finance />
			</Suspense>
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
	const allowed = can(workspace.viewerRole, "revenue.view");

	return (
		<>
			<PageShellHeader>
				<PageShellHeading>
					<PageShellTitle>{t.finance.finance}</PageShellTitle>
					{allowed ? (
						<PageShellDescription>
							<FinancePeriodLine />
						</PageShellDescription>
					) : null}
				</PageShellHeading>
				{allowed ? (
					<PageShellActions>
						<FinancePeriodBar />
					</PageShellActions>
				) : null}
			</PageShellHeader>
			<PageShellContent>
				{allowed ? (
					<Suspense fallback={<PageShellLoading />}>
						<FinanceData />
					</Suspense>
				) : (
					<p className="text-muted-foreground">
						{t.finance.reservedToManagers}
					</p>
				)}
			</PageShellContent>
		</>
	);
}

async function FinanceData() {
	const trpc = getServerTrpc();
	const queryClient = getServerQueryClient();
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
