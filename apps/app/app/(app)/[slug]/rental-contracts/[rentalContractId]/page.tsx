import { unstable_rethrow } from "next/navigation";
import { Suspense } from "react";
import { RentalContractPage } from "@/components/crm/contract-page/rental-contract-page";
import { PageShell, PageShellLoading } from "@/components/page-shell";
import { requireSession } from "@/lib/session";
import { HydrateClient } from "@/lib/trpc/hydrate";
import { getServerQueryClient, getServerTrpc } from "@/lib/trpc/server";

export default function ContractPage({
	params,
}: PageProps<"/[slug]/rental-contracts/[rentalContractId]">) {
	return (
		<PageShell>
			<Suspense fallback={<PageShellLoading />}>
				<Contract params={params} />
			</Suspense>
		</PageShell>
	);
}

async function Contract({
	params,
}: Pick<PageProps<"/[slug]/rental-contracts/[rentalContractId]">, "params">) {
	const [{ rentalContractId }] = await Promise.all([params, requireSession()]);
	const queryClient = getServerQueryClient();
	const trpc = getServerTrpc();
	const settle = (promise: Promise<unknown>) =>
		promise.catch((error: unknown) => {
			unstable_rethrow(error);
			return null;
		});

	await Promise.all([
		settle(
			queryClient.fetchQuery(
				trpc.rentalContracts.byId.queryOptions({ id: rentalContractId }),
			),
		),
		settle(
			queryClient.fetchQuery(
				trpc.invoices.forContract.queryOptions({
					rentalContractId,
				}),
			),
		),
	]);

	return (
		<HydrateClient>
			<RentalContractPage contractId={rentalContractId} />
		</HydrateClient>
	);
}
