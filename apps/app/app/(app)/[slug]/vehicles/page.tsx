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
import { CreateVehicleSheet } from "./create-vehicle-sheet";
import { FleetTabs } from "./fleet-tabs";
import { vehiclesSearchParams } from "./vehicles-search-params";
import { FleetSummary, VehiclesTable } from "./vehicles-table";

export const metadata: Metadata = {
	title: t.vehicles.vehicules3,
};

export default function VehiclesPage({
	searchParams,
}: PageProps<"/[slug]/vehicles">) {
	return (
		<PageShell className="min-h-0">
			<PageShellHeader>
				<PageShellHeading>
					<PageShellTitle>{t.fleet.flotte}</PageShellTitle>
					<PageShellDescription>
						<Suspense fallback={null}>
							<Summary searchParams={searchParams} />
						</Suspense>
					</PageShellDescription>
				</PageShellHeading>
				<PageShellActions>
					<Suspense fallback={null}>
						<HydrateClient>
							<CreateVehicleSheet />
						</HydrateClient>
					</Suspense>
				</PageShellActions>
			</PageShellHeader>

			<PageShellContent className="min-h-0">
				<Suspense fallback={null}>
					<FleetTabs active="vehicles" />
				</Suspense>
				<Suspense fallback={<PageShellLoading />}>
					<Vehicles searchParams={searchParams} />
				</Suspense>
			</PageShellContent>
		</PageShell>
	);
}

async function Vehicles({
	searchParams,
}: Pick<PageProps<"/[slug]/vehicles">, "searchParams">) {
	const [, values] = await Promise.all([
		requireSession(),
		vehiclesSearchParams.load(searchParams),
	]);

	const trpc = getServerTrpc();
	const queryClient = getServerQueryClient();
	await Promise.all([
		queryClient.prefetchQuery(
			trpc.vehicles.list.queryOptions(vehiclesSearchParams.toInput(values)),
		),
		queryClient.prefetchQuery(trpc.users.list.queryOptions()),
		queryClient.prefetchQuery(trpc.vehicles.expiring.queryOptions()),
		queryClient.prefetchQuery(trpc.vehicles.presence.queryOptions()),
	]);

	return (
		<HydrateClient>
			<VehiclesTable />
		</HydrateClient>
	);
}

async function Summary({
	searchParams,
}: Pick<PageProps<"/[slug]/vehicles">, "searchParams">) {
	const [, values] = await Promise.all([
		requireSession(),
		vehiclesSearchParams.load(searchParams),
	]);
	await getServerQueryClient().prefetchQuery(
		getServerTrpc().vehicles.list.queryOptions(
			vehiclesSearchParams.toInput(values),
		),
	);
	return (
		<HydrateClient>
			<FleetSummary />
		</HydrateClient>
	);
}
