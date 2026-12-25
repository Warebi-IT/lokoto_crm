"use client";

import { Button } from "@crm/ui/components/button";
import {
	DataTable,
	type DataTableColumn,
	type DataTableFacet,
} from "@crm/ui/components/data-table";
import { EmptyCellValue } from "@crm/ui/components/empty-cell";
import { StatusIndicator } from "@crm/ui/components/status-indicator";
import { VehicleEmpty } from "@crm/ui/components/vehicle-empty";
import { formatMoney } from "@crm/ui/lib/format";
import { useMutation, useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { toast } from "sonner";
import { useOpenRecord } from "@/components/crm/record-sheet/record-stack";
import { hasFilters } from "@/components/data-table/has-filters";
import { ListSearch } from "@/components/data-table/list-search";
import { useTableQuery } from "@/components/data-table/use-table-query";
import { LocalDay } from "@/components/local-date-time";
import { downloadText } from "@/lib/download";
import { t } from "@/lib/i18n";
import { invoiceIcon, invoiceTone } from "@/lib/invoice-status";
import { useTRPC } from "@/lib/trpc/client";
import type { RouterOutputs } from "@/lib/trpc/types";
import { useWorkspaceUrl } from "@/lib/use-workspace-url";
import { invoicesSearchParams } from "./invoices-search-params";

type InvoiceRow = RouterOutputs["invoices"]["list"]["rows"][number];

const COLUMNS: DataTableColumn<InvoiceRow>[] = [
	{
		id: "number",
		header: t.billing.numero,
		sortable: true,
		hideable: false,
		width: "w-[20%]",
		cell: (row) => (
			<span className="truncate font-medium">
				{row.number ?? t.billing.sansNumero}
			</span>
		),
	},
	{
		id: "contact",
		header: t.billing.client,
		sortable: true,
		width: "w-[24%]",
		cell: (row) => <span className="truncate">{row.customerName}</span>,
	},
	{
		id: "issuedAt",
		header: t.billing.date,
		sortable: true,
		width: "w-[14%]",
		hideBelow: "sm",
		cell: (row) =>
			row.issuedAt ? <LocalDay date={row.issuedAt} /> : <EmptyCellValue />,
	},
	{
		id: "subtotal",
		header: t.billing.totalHt,
		align: "right",
		width: "w-[14%]",
		hideBelow: "md",
		cell: (row) => (
			<span className="font-numeric">
				{formatMoney(row.subtotalCents, row.currency)}
			</span>
		),
	},
	{
		id: "total",
		header: t.billing.totalTtc,
		align: "right",
		width: "w-[14%]",
		cell: (row) => (
			<span className="font-numeric">
				{formatMoney(row.totalCents, row.currency)}
			</span>
		),
	},
	{
		id: "status",
		header: t.billing.statut,
		sortable: true,
		width: "w-[14%]",
		cell: (row) => (
			<StatusIndicator
				tone={invoiceTone(row.status)}
				icon={invoiceIcon(row.status)}
				label={t.billing.statuts[row.status]}
			/>
		),
	},
];

export function InvoicesTable() {
	const workspaceUrl = useWorkspaceUrl();
	const openRecord = useOpenRecord();
	const trpc = useTRPC();
	const { query, input } = useTableQuery(invoicesSearchParams);
	const invoices = useQuery({
		...trpc.invoices.list.queryOptions(input),
		placeholderData: (previous) => previous,
	});
	const exportCsv = useMutation(
		trpc.invoices.exportCsv.mutationOptions({
			onSuccess: (file) => downloadText(file.fileName, file.content),
			onError: (error) => toast.error(error.message),
		}),
	);
	const counts = invoices.data?.facetCounts;

	const facets: DataTableFacet[] = [
		{
			id: "status",
			label: t.billing.statut,
			options: Object.entries(t.billing.statuts).flatMap(([value, label]) =>
				(counts?.status?.[value] ?? 0) > 0 ? [{ value, label }] : [],
			),
		},
		{
			id: "contact",
			label: t.billing.client,
			options: (invoices.data?.contacts ?? []).map((contact) => ({
				value: contact.id,
				label: contact.name,
			})),
		},
		{
			id: "period",
			label: t.billing.periode,
			options: Object.entries(t.billing.periodes).map(([value, label]) => ({
				value,
				label,
			})),
		},
	];

	return (
		<DataTable
			query={query}
			search={<ListSearch placeholder={t.billing.rechercher} />}
			columns={COLUMNS}
			rows={invoices.data?.rows ?? []}
			total={invoices.data?.total ?? 0}
			facetCounts={counts}
			facets={facets}
			getRowId={(row) => row.id}
			loading={invoices.isFetching}
			onRowClick={(row) =>
				openRecord({ kind: "rentalContract", id: row.rentalContractId })
			}
			empty={
				hasFilters(query.filters, input.q) ? (
					t.empty.facturesFiltre
				) : (
					<VehicleEmpty
						title={t.empty.factures}
						description={t.empty.facturesAide}
						action={
							<Button asChild variant="ink">
								<Link href={workspaceUrl("/rental-contracts")}>
									{t.empty.voirLesContrats}
								</Link>
							</Button>
						}
					/>
				)
			}
			meta={
				<span className="flex items-center gap-4">
					{t.billing.compte(invoices.data?.total ?? 0)}
					<Button
						variant="outline"
						size="xs"
						disabled={exportCsv.isPending}
						onClick={() => exportCsv.mutate(input)}
					>
						{t.billing.exporter}
					</Button>
				</span>
			}
		/>
	);
}

export function InvoicesSummary() {
	const trpc = useTRPC();
	const { input } = useTableQuery(invoicesSearchParams);
	const invoices = useQuery({
		...trpc.invoices.list.queryOptions(input),
		placeholderData: (previous) => previous,
	});
	if (!invoices.data) return null;
	const status = invoices.data.facetCounts?.status ?? {};
	const total = Object.values(status).reduce((sum, count) => sum + count, 0);
	return <>{t.billing.resume(total, status.ISSUED ?? 0)}</>;
}
