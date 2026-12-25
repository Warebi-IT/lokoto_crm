import type { Metadata } from "next";
import { type ReactNode, Suspense } from "react";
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
import { CreateRentalContractSheet } from "./create-rental-contract-sheet";
import { rentalContractsSearchParams } from "./rental-contracts-search-params";
import {
	ContractsSummary,
	RentalContractsTable,
} from "./rental-contracts-table";

export const metadata: Metadata = {
	title: t.rentalContracts.contrats3,
};

export default function RentalContractsPage({
	searchParams,
}: PageProps<"/[slug]/rental-contracts">) {
	return (
		<PageShell className="md:min-h-0">
			<Suspense fallback={<ContractsFallback />}>
				<RentalContracts searchParams={searchParams} />
			</Suspense>
		</PageShell>
	);
}

function ContractsHeader({ summary }: { summary: ReactNode }) {
	return (
		<PageShellHeader>
			<PageShellHeading>
				<PageShellTitle>{t.rentalContracts.contrats3}</PageShellTitle>
				<PageShellDescription>{summary}</PageShellDescription>
			</PageShellHeading>
			<PageShellActions>
				<CreateRentalContractSheet />
			</PageShellActions>
		</PageShellHeader>
	);
}

function ContractsFallback() {
	return (
		<>
			<ContractsHeader summary={"\u00a0"} />
			<PageShellLoading />
		</>
	);
}

async function RentalContracts({
	searchParams,
}: Pick<PageProps<"/[slug]/rental-contracts">, "searchParams">) {
	const [, values] = await Promise.all([
		requireSession(),
		rentalContractsSearchParams.load(searchParams),
	]);

	const trpc = getServerTrpc();
	const queryClient = getServerQueryClient();
	await Promise.all([
		queryClient.prefetchQuery(
			trpc.rentalContracts.list.queryOptions(
				rentalContractsSearchParams.toInput(values),
			),
		),
		queryClient.prefetchQuery(trpc.users.list.queryOptions()),
		queryClient.prefetchQuery(
			trpc.vehicles.list.queryOptions({
				q: "",
				sort: "",
				dir: "asc",
				page: 1,
				pageSize: 100,
				status: "AVAILABLE",
				type: "all",
			}),
		),
	]);

	return (
		<HydrateClient>
			<ContractsHeader summary={<ContractsSummary />} />
			<PageShellContent className="md:min-h-0">
				<RentalContractsTable />
			</PageShellContent>
		</HydrateClient>
	);
}
