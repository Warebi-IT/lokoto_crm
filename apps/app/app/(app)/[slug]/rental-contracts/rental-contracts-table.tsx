"use client";

import Alarm from "@carbon/icons-react/es/Alarm";

import {
	DataTable,
	type DataTableColumn,
	type DataTableFacet,
} from "@crm/ui/components/data-table";
import { EmptyCellValue } from "@crm/ui/components/empty-cell";
import {
	RecordTile,
	RecordTileAmount,
	RecordTileHeader,
	RecordTileLine,
	RecordTileTitle,
} from "@crm/ui/components/record-tile";
import { StatusIndicator } from "@crm/ui/components/status-indicator";
import { useTableSelection } from "@crm/ui/hooks/use-table-selection";
import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import { contactName } from "@/components/crm/contact-name";
import { useFieldColumns } from "@/components/crm/fields/field-columns";
import { OwnerCell } from "@/components/crm/owner-cell";
import { usePrefetchRecord } from "@/components/crm/record-sheet/record-prefetch";
import { useOpenRecord } from "@/components/crm/record-sheet/record-stack";
import { RentalStatusIndicator } from "@/components/crm/rental-status";
import { ListSearch } from "@/components/data-table/list-search";
import { useTableQuery } from "@/components/data-table/use-table-query";
import { LocalDay, LocalRelativeTime } from "@/components/local-date-time";
import { t } from "@/lib/i18n";
import { RENTAL_STATUS_OPTIONS } from "@/lib/rental-status";
import { formatReported } from "@/lib/reported-money";
import { useTRPC } from "@/lib/trpc/client";
import type { RouterOutputs } from "@/lib/trpc/types";
import { RentalContractsBulkActions } from "./rental-contracts-bulk-actions";
import { rentalContractsSearchParams } from "./rental-contracts-search-params";

type ContractRow = RouterOutputs["rentalContracts"]["list"]["rows"][number];

const CHANNEL_LABEL: Record<string, string> = {
	AGENT: t.rentalContracts.agence,
	ONLINE: t.rentalContracts.enLigne,
};

const COLUMNS: DataTableColumn<ContractRow>[] = [
	{
		id: "contact",
		header: t.rentalContracts.client,
		sortable: true,
		hideable: false,
		width: "w-[18%]",
		cell: (row) => (
			<span className="truncate font-medium">{contactName(row.contact)}</span>
		),
	},
	{
		id: "vehicle",
		header: t.rentalContracts.vehicule,
		sortable: true,
		width: "w-[18%]",
		cell: (row) => (
			<span className="truncate">
				<span>
					{row.vehicle.make} {row.vehicle.model}
				</span>
				<span className="text-muted-foreground">
					{" "}
					· {row.vehicle.plateNumber}
				</span>
			</span>
		),
	},
	{
		id: "startDate",
		header: t.rentalContracts.dates,
		sortable: true,
		width: "w-[18%]",
		hideBelow: "sm",
		cell: (row) => (
			<span className="font-numeric text-muted-foreground">
				<LocalDay date={row.startDate} /> – <LocalDay date={row.endDate} />
			</span>
		),
	},
	{
		id: "status",
		header: t.rentalContracts.statut,
		sortable: true,
		width: "w-[14%]",
		cell: (row) => (
			<span className="flex items-center gap-2">
				<RentalStatusIndicator status={row.status} />
				{row.isLate ? (
					<StatusIndicator
						tone="error"
						icon={Alarm}
						label={t.rentalContracts.enRetard}
					/>
				) : null}
			</span>
		),
	},
	{
		id: "amount",
		header: t.rentalContracts.montant,
		sortable: true,
		align: "right",
		width: "w-[12%]",
		hideBelow: "sm",
		cell: (row) =>
			row.totalAmountCents === null ? (
				<EmptyCellValue />
			) : (
				<span className="font-numeric">
					{formatReported(row, row.totalAmountCents, row.currency)}
				</span>
			),
	},
	{
		id: "owner",
		header: t.rentalContracts.vendeur,
		sortable: true,
		width: "w-[12%]",
		hideBelow: "md",
		cell: (row) => <OwnerCell owner={row.owner} />,
	},
	{
		id: "lastActivity",
		header: t.rentalContracts.derniereActivite,
		sortable: true,
		align: "right",
		width: "w-[10%]",
		hideBelow: "lg",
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

export function RentalContractsTable() {
	const openRecord = useOpenRecord();
	const trpc = useTRPC();
	const prefetchRecord = usePrefetchRecord();
	const { query, input } = useTableQuery(rentalContractsSearchParams);

	const contracts = useQuery({
		...trpc.rentalContracts.list.queryOptions(input),
		placeholderData: (previous) => previous,
	});
	const users = useQuery(trpc.users.list.queryOptions());

	const rows = contracts.data?.rows ?? [];
	const selection = useTableSelection(
		useMemo(() => rows.map((row) => row.id), [rows]),
	);

	const facetCounts = contracts.data?.facetCounts;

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
			id: "status",
			label: t.rentalContracts.statut,
			options: RENTAL_STATUS_OPTIONS.filter(
				(option) => (facetCounts?.status?.[option.value] ?? 0) > 0,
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

	const unconverted = contracts.data?.unconverted;

	const fieldColumns = useFieldColumns<ContractRow>("RENTAL_CONTRACT");
	const columns = useMemo(() => [...COLUMNS, ...fieldColumns], [fieldColumns]);

	return (
		<DataTable
			query={query}
			search={
				<ListSearch
					placeholder={t.rentalContracts.rechercherUnVehiculeOuUnClient}
				/>
			}
			columns={columns}
			rows={rows}
			total={contracts.data?.total ?? 0}
			facetCounts={facetCounts}
			facets={facets}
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
			renderCard={(row) => <ContractTile row={row} />}
			cardsBelowMd
			getRowId={(row) => row.id}
			loading={contracts.isFetching}
			onRowHover={(row) =>
				prefetchRecord({ kind: "rentalContract", id: row.id })
			}
			onRowClick={(row) => openRecord({ kind: "rentalContract", id: row.id })}
			empty={t.rentalContracts.aucunContratDeLocationNeCorrespond}
			meta={
				unconverted && unconverted.count > 0 ? (
					<span className="text-muted-foreground">
						{contracts.data?.total ?? 0} {t.rentalContracts.contrats}{" "}
						{unconverted.count}{" "}
						{t.rentalContracts.nonComptabiliseSAucunTauxPour}{" "}
						{unconverted.currencies.join(", ")})
					</span>
				) : (
					<span>
						{contracts.data?.total ?? 0} {t.rentalContracts.contrats2}
					</span>
				)
			}
		/>
	);
}

function ContractTile({ row }: { row: ContractRow }) {
	return (
		<RecordTile>
			<RecordTileHeader>
				<RecordTileTitle>{contactName(row.contact)}</RecordTileTitle>
				<RentalStatusIndicator status={row.status} />
			</RecordTileHeader>
			<RecordTileLine>
				<span className="truncate">
					{row.vehicle.make} {row.vehicle.model} · {row.vehicle.plateNumber}
				</span>
			</RecordTileLine>
			<RecordTileLine>
				<span className="font-numeric">
					<LocalDay date={row.startDate} /> – <LocalDay date={row.endDate} />
				</span>
				{row.totalAmountCents === null ? null : (
					<RecordTileAmount>
						{formatReported(row, row.totalAmountCents, row.currency)}
					</RecordTileAmount>
				)}
			</RecordTileLine>
			{row.isLate ? (
				<StatusIndicator
					tone="error"
					icon={Alarm}
					label={t.rentalContracts.enRetard}
				/>
			) : null}
		</RecordTile>
	);
}
