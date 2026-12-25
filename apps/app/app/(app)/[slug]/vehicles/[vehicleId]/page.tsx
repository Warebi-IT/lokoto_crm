import { unstable_rethrow } from "next/navigation";
import { Suspense } from "react";
import { VehiclePage } from "@/components/crm/vehicle-page/vehicle-page";
import { PageShell, PageShellLoading } from "@/components/page-shell";
import { requireSession } from "@/lib/session";
import { HydrateClient } from "@/lib/trpc/hydrate";
import { getServerQueryClient, getServerTrpc } from "@/lib/trpc/server";

export default function VehicleRoute({
	params,
}: PageProps<"/[slug]/vehicles/[vehicleId]">) {
	return (
		<PageShell>
			<Suspense fallback={<PageShellLoading />}>
				<Vehicle params={params} />
			</Suspense>
		</PageShell>
	);
}

async function Vehicle({
	params,
}: Pick<PageProps<"/[slug]/vehicles/[vehicleId]">, "params">) {
	const [{ vehicleId }] = await Promise.all([params, requireSession()]);
	await getServerQueryClient()
		.fetchQuery(getServerTrpc().vehicles.byId.queryOptions({ id: vehicleId }))
		.catch((error: unknown) => {
			unstable_rethrow(error);
			return null;
		});

	return (
		<HydrateClient>
			<VehiclePage vehicleId={vehicleId} />
		</HydrateClient>
	);
}
