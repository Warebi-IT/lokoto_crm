"use client";

import { Button } from "@crm/ui/components/button";
import { type CountTab, CountTabs } from "@crm/ui/components/count-tabs";
import {
	DataTable,
	type DataTableColumn,
	type DataTableFacet,
} from "@crm/ui/components/data-table";
import { EmptyCellValue } from "@crm/ui/components/empty-cell";
import { VehicleEmpty } from "@crm/ui/components/vehicle-empty";
import { VehicleImage } from "@crm/ui/components/vehicle-image";
import { useTableSelection } from "@crm/ui/hooks/use-table-selection";
import { dayInAppZone, formatMoney } from "@crm/ui/lib/format";
import { cn } from "@crm/ui/lib/utils";
import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { type CSSProperties, createContext, useContext, useMemo } from "react";
import { contactName } from "@/components/crm/contact-name";
import { useFieldColumns } from "@/components/crm/fields/field-columns";
import { OwnerCell } from "@/components/crm/owner-cell";
import { usePrefetchRecord } from "@/components/crm/record-sheet/record-prefetch";
import { useOpenRecord } from "@/components/crm/record-sheet/record-stack";
import { RentalStatusIndicator } from "@/components/crm/rental-status";
import { hasFilters } from "@/components/data-table/has-filters";
import { ListSearch } from "@/components/data-table/list-search";
import { useTableQuery } from "@/components/data-table/use-table-query";
import {
	LocalDateTimeRange,
	LocalRelativeTime,
} from "@/components/local-date-time";
import { t } from "@/lib/i18n";
import { reportedAmount } from "@/lib/reported-money";
import { useTRPC } from "@/lib/trpc/client";
import type { RouterOutputs } from "@/lib/trpc/types";
import { RentalContractsBulkActions } from "./rental-contracts-bulk-actions";
import { rentalContractsSearchParams } from "./rental-contracts-search-params";

type ContractRow = RouterOutputs["rentalContracts"]["list"]["rows"][number];
type Balances = RouterOutputs["invoices"]["balances"];

const BalancesContext = createContext<Balances>({});

const DAY_MS = 86_400_000;
const RANGE = { day: "numeric", month: "short" } as const;

const CHANNEL_LABEL: Record<string, string> = {
	AGENT: t.rentalContracts.agence,
	ONLINE: t.rentalContracts.enLigne,
};

const TAB_ORDER = [
	"DRAFT",
	"RESERVED",
	"ACTIVE",
	"LATE",
	"RETURN_CHECK",
	"DISPUTE",
	"COMPLETED",
	"CANCELLED",
] as const;
const ALWAYS_SHOWN = new Set<string>([
	"DRAFT",
	"RESERVED",
	"ACTIVE",
	"LATE",
	"COMPLETED",
]);

function dayOf(iso: string): number {
	return Date.parse(iso.slice(0, 10));
}

function periodInfo(row: ContractRow) {
	const total = Math.max(
		1,
		Math.round((dayOf(row.endDate) - dayOf(row.startDate)) / DAY_MS),
	);
	const today = Date.parse(dayInAppZone());
	if (row.status === "LATE" || row.isLate) {
		const days = Math.max(1, Math.round((today - dayOf(row.endDate)) / DAY_MS));
		return {
			note: t.rentalContracts.joursDeRetard(days),
			share: 100,
			tone: "error" as const,
		};
	}
	if (row.status === "ACTIVE") {
		const day = Math.min(
			total,
			Math.max(1, Math.round((today - dayOf(row.startDate)) / DAY_MS) + 1),
		);
		return {
			note: t.rentalContracts.jourSur(day, total),
			share: (day / total) * 100,
			tone: "primary" as const,
		};
	}
	if (
		row.status === "RESERVED" &&
		row.pickupTime &&
		dayOf(row.startDate) === today
	) {
		return {
			note: t.rentalContracts.partA(row.pickupTime),
			share: null,
			tone: "primary" as const,
		};
	}
	if (row.status === "COMPLETED") {
		return {
			note: t.rentalContracts.jours(total),
			share: 100,
			tone: "muted" as const,
		};
	}
	return {
		note: t.rentalContracts.jours(total),
		share: null,
		tone: "primary" as const,
	};
}

const BAR_TONE = {
	primary: "bg-primary",
	error: "bg-status-error",
	muted: "bg-muted-foreground",
} as const;

function PeriodCell({ row }: { row: ContractRow }) {
	const info = periodInfo(row);
	return (
		<span className="flex min-w-0 flex-col gap-1">
			<span className="truncate font-medium">
				<LocalDateTimeRange
					start={row.startDate}
					end={row.endDate}
					options={RANGE}
				/>
			</span>
			<span
				className={cn(
					"truncate text-xs leading-4",
					info.tone === "error" ? "text-status-error" : "text-muted-foreground",
				)}
			>
				{info.note}
			</span>
			{info.share !== null ? (
				<span
					aria-hidden="true"
					className="flex h-1 w-full overflow-hidden rounded-full bg-panel"
				>
					<span
						className={cn(
							"h-full w-(--share) rounded-full",
							BAR_TONE[info.tone],
						)}
						style={
							{
								"--share": `${Math.round(Math.min(100, Math.max(0, info.share)))}%`,
							} as CSSProperties
						}
					/>
				</span>
			) : null}
		</span>
	);
}

function AmountCell({ row }: { row: ContractRow }) {
	const balances = useContext(BalancesContext);
	const balance = balances[row.id];
	if (row.totalAmountCents === null) return <EmptyCellValue />;
	const shown = reportedAmount(row, row.totalAmountCents, row.currency);
	const remaining =
		balance && balance.currency !== shown.currency && row.totalAmountCents > 0
			? Math.round(
					(balance.balanceCents * shown.amountCents) / row.totalAmountCents,
				)
			: (balance?.balanceCents ?? 0);
	return (
		<span className="flex min-w-0 flex-col items-end">
			<span className="truncate font-numeric font-semibold">
				{formatMoney(shown.amountCents, shown.currency)}
			</span>
			{balance ? (
				<span className="truncate text-muted-foreground text-xs leading-4">
					{remaining > 0
						? t.rentalContracts.reste(formatMoney(remaining, shown.currency))
						: t.rentalContracts.paye}
				</span>
			) : null}
		</span>
	);
}

function ClientCell({ row }: { row: ContractRow }) {
	const vehicle = `${row.vehicle.make} ${row.vehicle.model}`;
	return (
		<span className="flex min-w-0 items-center gap-4">
			<VehicleImage
				vehicle={row.vehicle}
				name={vehicle}
				size="row"
				sizes="88px"
			/>
			<span className="flex min-w-0 flex-col">
				<span className="truncate font-semibold">
					{contactName(row.contact)}
				</span>
				<span className="truncate text-muted-foreground text-xs leading-4">
					{vehicle}, {row.vehicle.plateNumber}
				</span>
			</span>
		</span>
	);
}

const COLUMNS: DataTableColumn<ContractRow>[] = [
	{
		id: "contact",
		header: t.rentalContracts.clientEtVehicule,
		label: t.rentalContracts.client,
		sortable: true,
		hideable: false,
		width: "w-[42%]",
		cell: (row) => <ClientCell row={row} />,
	},
	{
		id: "startDate",
		header: t.rentalContracts.periode,
		sortable: true,
		hideable: false,
		width: "w-[24%]",
		hideBelow: "lg",
		cell: (row) => <PeriodCell row={row} />,
	},
	{
		id: "status",
		header: t.rentalContracts.etat,
		sortable: true,
		hideable: false,
		width: "w-[20%]",
		cell: (row) => <RentalStatusIndicator status={row.status} />,
	},
	{
		id: "amount",
		header: t.rentalContracts.montant,
		sortable: true,
		hideable: false,
		align: "right",
		width: "w-[18%]",
		cell: (row) => <AmountCell row={row} />,
	},
	{
		id: "owner",
		header: t.rentalContracts.vendeur,
		sortable: true,
		defaultHidden: true,
		width: "w-[14%]",
		cell: (row) => <OwnerCell owner={row.owner} />,
	},
	{
		id: "lastActivity",
		header: t.rentalContracts.derniereActivite,
		sortable: true,
		defaultHidden: true,
		align: "right",
		width: "w-[12%]",
		cell: (row) => (
			<span className="text-muted-foreground">
				{row.lastActivityAt ? (
					<LocalRelativeTime date={row.lastActivityAt} />
				) : (
					<EmptyCellValue />
				)}
			</span>
		),
	},
];

function useContracts() {
	const trpc = useTRPC();
	const { query, input } = useTableQuery(rentalContractsSearchParams);
	const contracts = useQuery({
		...trpc.rentalContracts.list.queryOptions(input),
		placeholderData: (previous) => previous,
	});
	const counts = contracts.data?.facetCounts?.status ?? {};
	const total = Object.values(counts).reduce((sum, count) => sum + count, 0);
	return { query, input, contracts, counts, total };
}

export function ContractsSummary() {
	const { contracts, counts, total } = useContracts();
	if (!contracts.data) return null;
	return (
		<>{t.rentalContracts.resume(total, counts.DRAFT ?? 0, counts.LATE ?? 0)}</>
	);
}

export function RentalContractsTable() {
	const openRecord = useOpenRecord();
	const trpc = useTRPC();
	const prefetchRecord = usePrefetchRecord();
	const { query, input, contracts, counts, total } = useContracts();
	const users = useQuery(trpc.users.list.queryOptions());

	const rows = contracts.data?.rows ?? [];
	const ids = useMemo(() => rows.map((row) => row.id), [rows]);
	const balances = useQuery({
		...trpc.invoices.balances.queryOptions({ rentalContractIds: ids }),
		enabled: ids.length > 0,
		placeholderData: (previous) => previous,
	});
	const selection = useTableSelection(ids);

	const facetCounts = contracts.data?.facetCounts;
	const status = query.filters.status ?? "all";

	const tabs: CountTab[] = [
		{ value: "all", label: t.rentalContracts.onglets.all, count: total },
		...TAB_ORDER.filter(
			(value) => ALWAYS_SHOWN.has(value) || (counts[value] ?? 0) > 0,
		).map((value) => ({
			value,
			label: t.rentalContracts.onglets[value],
			count: counts[value] ?? 0,
			tone:
				value === "DRAFT"
					? ("warning" as const)
					: value === "LATE"
						? ("error" as const)
						: undefined,
		})),
	];

	const facets: DataTableFacet[] = [
		{
			id: "owner",
			label: t.rentalContracts.vendeur,
			options: (users.data ?? []).flatMap((user) =>
				(facetCounts?.owner?.[user.id] ?? 0) > 0
					? [{ value: user.id, label: user.name }]
					: [],
			),
		},
		{
			id: "channel",
			label: t.rentalContracts.canal,
			options: Object.entries(CHANNEL_LABEL).flatMap(([value, label]) =>
				(facetCounts?.channel?.[value] ?? 0) > 0 ? [{ value, label }] : [],
			),
		},
	];

	const fieldColumns = useFieldColumns<ContractRow>("RENTAL_CONTRACT");
	const columns = useMemo(
		() => [
			...COLUMNS,
			...fieldColumns.map((column) => ({ ...column, defaultHidden: true })),
		],
		[fieldColumns],
	);

	return (
		<BalancesContext.Provider value={balances.data ?? {}}>
			<div className="flex flex-col gap-6 md:min-h-0 md:flex-1">
				<CountTabs
					tabs={tabs}
					value={status}
					onValueChange={(value) => query.setFilter("status", value)}
					label={t.rentalContracts.etats}
				/>
				<DataTable
					query={query}
					search={<ListSearch placeholder={t.rentalContracts.rechercher} />}
					columns={columns}
					rows={rows}
					total={contracts.data?.total ?? 0}
					facetCounts={facetCounts}
					facets={facets}
					compactFilters
					selectionMode="toggle"
					selection={{
						state: selection,
						actions: (
							<RentalContractsBulkActions
								ids={selection.ids}
								onDone={selection.clear}
							/>
						),
						rowLabel: (row) => `${row.vehicle.make} ${row.vehicle.model}`,
					}}
					renderCard={(row) => <ContractCard row={row} />}
					cardsBelowMd
					cardsClassName="gap-2"
					getRowId={(row) => row.id}
					loading={contracts.isFetching}
					onRowHover={(row) =>
						prefetchRecord({ kind: "rentalContract", id: row.id })
					}
					onRowClick={(row) =>
						openRecord({ kind: "rentalContract", id: row.id })
					}
					empty={
						hasFilters(query.filters, input.q) ? (
							t.empty.contratsFiltre
						) : (
							<VehicleEmpty
								title={t.empty.contrats}
								description={t.empty.contratsAide}
								action={
									<Button asChild variant="ink">
										<Link href="?new=true">{t.empty.nouvelleReservation}</Link>
									</Button>
								}
							/>
						)
					}
					meta={
						<span className="text-muted-foreground">
							{t.rentalContracts.affiches(
								rows.length,
								contracts.data?.total ?? 0,
							)}
						</span>
					}
				/>
			</div>
		</BalancesContext.Provider>
	);
}

function ContractCard({ row }: { row: ContractRow }) {
	const vehicle = `${row.vehicle.make} ${row.vehicle.model}`;
	return (
		<article className="flex min-w-0 flex-col gap-4 rounded-xl bg-card p-4">
			<div className="flex min-w-0 items-start gap-4">
				<VehicleImage
					vehicle={row.vehicle}
					name={vehicle}
					size="thumb"
					sizes="64px"
				/>
				<div className="flex min-w-0 flex-1 flex-col gap-1">
					<span className="truncate font-semibold">
						{contactName(row.contact)}
					</span>
					<span className="truncate text-muted-foreground text-xs leading-4">
						{vehicle}, {row.vehicle.plateNumber}
					</span>
					<span className="flex">
						<RentalStatusIndicator status={row.status} />
					</span>
				</div>
			</div>
			<div className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-4">
				<PeriodCell row={row} />
				<AmountCell row={row} />
			</div>
		</article>
	);
}
