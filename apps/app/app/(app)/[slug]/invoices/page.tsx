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
import { invoicesSearchParams } from "./invoices-search-params";
import { InvoicesSummary, InvoicesTable } from "./invoices-table";

export const metadata: Metadata = {
	title: t.billing.factures,
};

export default function InvoicesPage({
	searchParams,
}: PageProps<"/[slug]/invoices">) {
	return (
		<PageShell className="min-h-0">
			<PageShellHeader>
				<PageShellHeading>
					<PageShellTitle>{t.billing.factures}</PageShellTitle>
					<PageShellDescription>
						<Suspense fallback={null}>
							<Summary searchParams={searchParams} />
						</Suspense>
					</PageShellDescription>
				</PageShellHeading>
			</PageShellHeader>

			<PageShellContent className="min-h-0">
				<Suspense fallback={<PageShellLoading />}>
					<Invoices searchParams={searchParams} />
				</Suspense>
			</PageShellContent>
		</PageShell>
	);
}

async function Summary({
	searchParams,
}: Pick<PageProps<"/[slug]/invoices">, "searchParams">) {
	const [, values] = await Promise.all([
		requireSession(),
		invoicesSearchParams.load(searchParams),
	]);
	await getServerQueryClient().prefetchQuery(
		getServerTrpc().invoices.list.queryOptions(
			invoicesSearchParams.toInput(values),
		),
	);
	return (
		<HydrateClient>
			<InvoicesSummary />
		</HydrateClient>
	);
}

async function Invoices({
	searchParams,
}: Pick<PageProps<"/[slug]/invoices">, "searchParams">) {
	const [, values] = await Promise.all([
		requireSession(),
		invoicesSearchParams.load(searchParams),
	]);

	const trpc = getServerTrpc();
	const queryClient = getServerQueryClient();
	await queryClient.prefetchQuery(
		trpc.invoices.list.queryOptions(invoicesSearchParams.toInput(values)),
	);

	return (
		<HydrateClient>
			<InvoicesTable />
		</HydrateClient>
	);
}
