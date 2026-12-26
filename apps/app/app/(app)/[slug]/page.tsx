import { can } from "@crm/auth/permissions";
import { dayInAppZone } from "@crm/ui/lib/format";
import { unstable_rethrow } from "next/navigation";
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
import { HomeHeading, NewBookingButton } from "./home-board";
import { HomeBody } from "./home-body";
import { homeQueries } from "./home-queries";

export default function OverviewPage() {
	return (
		<PageShell>
			<Suspense fallback={<HomeHeaderFallback />}>
				<Home />
			</Suspense>
		</PageShell>
	);
}

function HomeHeaderFallback() {
	return (
		<>
			<PageShellHeader>
				<PageShellHeading>
					<PageShellTitle>{t.home.bonjour("")}</PageShellTitle>
					<PageShellDescription>&nbsp;</PageShellDescription>
				</PageShellHeading>
			</PageShellHeader>
			<PageShellLoading />
		</>
	);
}

async function Home() {
	const { user } = await requireSession();
	const queryClient = getServerQueryClient();
	const trpc = getServerTrpc();
	const inputs = homeQueries(dayInAppZone());
	const settle = (promise: Promise<unknown>) =>
		promise.catch((error: unknown) => {
			unstable_rethrow(error);
			return null;
		});

	const workspace = await queryClient
		.fetchQuery(trpc.workspace.get.queryOptions())
		.catch((error: unknown) => {
			unstable_rethrow(error);
			return null;
		});

	await Promise.all([
		can(workspace?.viewerRole ?? null, "team.manage")
			? settle(queryClient.fetchQuery(trpc.workspace.firstSteps.queryOptions()))
			: null,
		settle(
			queryClient.fetchQuery(
				trpc.rentalContracts.list.queryOptions(inputs.pending),
			),
		),
		settle(
			queryClient.fetchQuery(
				trpc.rentalContracts.list.queryOptions(inputs.late),
			),
		),
		settle(
			queryClient.fetchQuery(
				trpc.rentalContracts.list.queryOptions(inputs.nextDeparture),
			),
		),
		settle(
			queryClient.fetchQuery(
				trpc.rentalContracts.list.queryOptions(inputs.nextReturn),
			),
		),
		settle(
			queryClient.fetchQuery(
				trpc.rentalContracts.planning.queryOptions(inputs.day),
			),
		),
		settle(queryClient.fetchQuery(trpc.vehicles.expiring.queryOptions())),
		settle(queryClient.fetchQuery(trpc.vehicles.presence.queryOptions())),
	]);

	const firstName = user.name.split(" ")[0] ?? "";

	return (
		<HydrateClient>
			<PageShellHeader>
				<PageShellHeading>
					<HomeHeading firstName={firstName} />
				</PageShellHeading>
				<PageShellActions className="hidden md:flex">
					<NewBookingButton variant="ink" />
				</PageShellActions>
			</PageShellHeader>
			<PageShellContent>
				<HomeBody />
			</PageShellContent>
		</HydrateClient>
	);
}
