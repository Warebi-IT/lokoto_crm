import { dayInAppZone } from "@crm/ui/lib/format";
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
import { addDays, WEEK_DAYS } from "./date-utils";
import { PlanningView } from "./planning-view";

export const metadata: Metadata = {
	title: t.planning.planning,
};

export default function PlanningPage() {
	return (
		<PageShell className="min-h-0">
			<PageShellHeader>
				<PageShellHeading>
					<PageShellTitle>{t.planning.planning}</PageShellTitle>
					<PageShellDescription>
						{t.planning.departsEtRetoursDeLaFlotte}
					</PageShellDescription>
				</PageShellHeading>
			</PageShellHeader>

			<PageShellContent className="min-h-0">
				<Suspense fallback={<PageShellLoading />}>
					<Planning />
				</Suspense>
			</PageShellContent>
		</PageShell>
	);
}

async function Planning() {
	await requireSession();

	const startDate = dayInAppZone();
	const endDate = addDays(startDate, WEEK_DAYS);

	const trpc = getServerTrpc();
	const queryClient = getServerQueryClient();
	await queryClient.prefetchQuery(
		trpc.rentalContracts.planning.queryOptions({ startDate, endDate }),
	);

	return (
		<HydrateClient>
			<PlanningView initialStart={startDate} />
		</HydrateClient>
	);
}
