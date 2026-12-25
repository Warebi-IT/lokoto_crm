"use client";

import Grid from "@carbon/icons-react/es/Grid";
import List from "@carbon/icons-react/es/List";
import WarningAlt from "@carbon/icons-react/es/WarningAlt";
import { Button } from "@crm/ui/components/button";
import {
	DataTable,
	type DataTableColumn,
	type DataTableFacet,
} from "@crm/ui/components/data-table";
import { EmptyCellValue } from "@crm/ui/components/empty-cell";
import { Icon } from "@crm/ui/components/icon";
import { Spinner } from "@crm/ui/components/spinner";
import { StatusIndicator } from "@crm/ui/components/status-indicator";
import { ToggleGroup, ToggleGroupItem } from "@crm/ui/components/toggle-group";
import { VehicleEmpty } from "@crm/ui/components/vehicle-empty";
import type { VehicleDrawing } from "@crm/ui/components/vehicle-illustration";
import { VehicleImage } from "@crm/ui/components/vehicle-image";
import {
	type VehicleTypeChip,
	VehicleTypeChips,
} from "@crm/ui/components/vehicle-type-chips";
import { useTableSelection } from "@crm/ui/hooks/use-table-selection";
import { cn } from "@crm/ui/lib/utils";
import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { parseAsStringLiteral, useQueryState } from "nuqs";
import { useMemo } from "react";
import { useFieldColumns } from "@/components/crm/fields/field-columns";
import { usePrefetchRecord } from "@/components/crm/record-sheet/record-prefetch";
import { useOpenRecord } from "@/components/crm/record-sheet/record-stack";
import { hasFilters } from "@/components/data-table/has-filters";
import { ListSearch } from "@/components/data-table/list-search";
import { useTableQuery } from "@/components/data-table/use-table-query";
import { LocalDay, LocalRelativeTime } from "@/components/local-date-time";
import { presenceSummary } from "@/lib/fleet-presence";
import { t } from "@/lib/i18n";
import { formatReported } from "@/lib/reported-money";
import { useTRPC } from "@/lib/trpc/client";
import type { RouterOutputs } from "@/lib/trpc/types";
import { usePermission } from "@/lib/use-permission";
import { isAwaitingPhoto, VEHICLE_PHOTO_POLL_MS } from "@/lib/vehicle-photo";
import { vehicleStatusIcon, vehicleStatusTone } from "@/lib/vehicle-status";
import { VehiclesBulkActions } from "./vehicles-bulk-actions";
import { vehiclesSearchParams } from "./vehicles-search-params";

type VehicleRow = RouterOutputs["vehicles"]["list"]["rows"][number];

const TYPE_LABEL: Record<string, string> = {
	CAR: t.vehicles.voiture,
	MOTORCYCLE: t.vehicles.moto,
	SCOOTER: t.vehicles.scooter,
	TRUCK: t.vehicles.camion,
	MINIBUS: t.vehicles.minibus,
};

const FUEL_LABEL: Record<string, string> = {
	DIESEL: t.vehicles.diesel,
	GASOLINE: t.vehicles.essence,
	ELECTRIC: t.vehicles.electrique,
};

const STATUS_LABEL: Record<string, string> = {
	AVAILABLE: t.vehicles.disponible,
	RESERVED: t.vehicles.reserve,
	RENTED: t.vehicles.loue,
	MAINTENANCE: t.vehicles.entretien,
	OUT_OF_SERVICE: t.vehicles.horsService,
	STOLEN: t.vehicles.vole,
};

const COLUMNS: DataTableColumn<VehicleRow>[] = [
	{
		id: "make",
		header: t.vehicles.vehicule,
		sortable: true,
		hideable: false,
		width: "w-[24%]",
		cell: (row) => (
			<span className="truncate">
				<span className="font-medium">
					{row.make} {row.model}
				</span>
				<span className="text-muted-foreground"> · {row.plateNumber}</span>
			</span>
		),
	},
	{
		id: "type",
		header: t.vehicles.type,
		sortable: true,
		width: "w-[12%]",
		cell: (row) => TYPE_LABEL[row.type] ?? row.type,
	},
	{
		id: "fuelType",
		header: t.vehicles.carburant,
		width: "w-[12%]",
		cell: (row) => FUEL_LABEL[row.fuelType] ?? row.fuelType,
	},
	{
		id: "status",
		header: t.vehicles.statut,
		sortable: true,
		width: "w-[14%]",
		cell: (row) => (
			<StatusIndicator
				tone={vehicleStatusTone(row.status)}
				icon={vehicleStatusIcon(row.status)}
				label={STATUS_LABEL[row.status] ?? row.status}
			/>
		),
	},
	{
		id: "dailyRate",
		header: t.vehicles.tarifJournalier,
		sortable: true,
		align: "right",
		width: "w-[12%]",
		hideBelow: "sm",
		cell: (row) =>
			row.dailyRateCents === null ? (
				<EmptyCellValue />
			) : (
				<span className="font-numeric">
					{formatReported(row, row.dailyRateCents, row.currency)}
				</span>
			),
	},
	{
		id: "mileage",
		header: t.vehicles.kilometrage,
		sortable: true,
		align: "right",
		width: "w-[10%]",
		hideBelow: "md",
		cell: (row) => (
			<span className="font-numeric text-muted-foreground">
				{row.mileage.toLocaleString("fr-FR")} km
			</span>
		),
	},
	{
		id: "lastActivity",
		header: t.vehicles.derniereActivite,
		sortable: true,
		align: "right",
		width: "w-[12%]",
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

type Expiry = RouterOutputs["vehicles"]["expiring"][number];
type LateInfo = { endDate: string; returnTime: string | null };

const TYPE_DRAWING: Record<string, VehicleDrawing> = {
	CAR: "sedan",
	MOTORCYCLE: "motorcycle",
	SCOOTER: "scooter",
	TRUCK: "truck",
	MINIBUS: "minibus",
};

function VehicleCard({
	vehicle,
	expiry,
	late,
	priority,
}: {
	vehicle: VehicleRow;
	expiry: Expiry | undefined;
	late: LateInfo | undefined;
	priority: boolean;
}) {
	const name = `${vehicle.make} ${vehicle.model}`;
	const blocked = expiry?.expired && expiry.field === "insuranceExpiresAt";
	const badge = blocked ? (
		<StatusIndicator
			tone="error"
			icon={WarningAlt}
			label={t.vehiclePage.nonLouable}
		/>
	) : late ? (
		<StatusIndicator
			tone="error"
			icon={WarningAlt}
			label={t.vehiclePage.enRetard}
		/>
	) : (
		<StatusIndicator
			tone={vehicleStatusTone(vehicle.status)}
			icon={vehicleStatusIcon(vehicle.status)}
			label={STATUS_LABEL[vehicle.status] ?? vehicle.status}
		/>
	);
	const alert = late ? (
		<>
			{t.vehiclePage.attenduLe} <LocalDay date={late.endDate} />
			{late.returnTime ? ` à ${late.returnTime}` : ""}
		</>
	) : expiry ? (
		<>
			{expiry.expired
				? t.vehiclePage.echueAlerte(t.fleet.echeance[expiry.field])
				: t.vehiclePage.aRenouvelerLe(t.fleet.echeance[expiry.field])}{" "}
			<LocalDay date={expiry.expiresAt} />
		</>
	) : null;
	const alertTone =
		late || expiry?.expired ? "text-status-error" : "text-status-warning";

	return (
		<article className="flex h-full min-w-0 flex-col gap-4 rounded-xl bg-card p-2 pb-4">
			{isAwaitingPhoto(vehicle.photoUrls, vehicle.createdAt) ? (
				<div className="flex aspect-3/2 w-full flex-col items-center justify-center gap-2 rounded-lg bg-panel text-xs">
					<Spinner />
					{t.vehicles.imageBientotDisponible}
				</div>
			) : (
				<VehicleImage
					vehicle={vehicle}
					name={name}
					size="tile"
					priority={priority}
					badge={badge}
					sizes="(min-width: 1280px) 33vw, (min-width: 640px) 50vw, 100vw"
				/>
			)}
			<div className="flex min-w-0 flex-col gap-2 px-2">
				<div className="flex min-w-0 items-start justify-between gap-4">
					<div className="flex min-w-0 flex-col">
						<span className="truncate font-semibold text-base leading-6">
							{name}
						</span>
						<span className="truncate font-numeric text-muted-foreground text-xs leading-4">
							{vehicle.plateNumber}
							{vehicle.categoryName ? ` · ${vehicle.categoryName}` : ""}
						</span>
					</div>
					{vehicle.dailyRateCents === null ? null : (
						<div className="flex shrink-0 flex-col items-end">
							<span className="font-numeric font-semibold text-base leading-6">
								{formatReported(
									vehicle,
									vehicle.dailyRateCents,
									vehicle.currency,
								)}
							</span>
							<span className="text-muted-foreground text-xs leading-4">
								{t.vehiclePage.parJourCourt}
							</span>
						</div>
					)}
				</div>
				{alert ? (
					<p
						className={cn(
							"flex items-start gap-2 text-xs leading-4",
							alertTone,
						)}
					>
						<Icon icon={WarningAlt} className="size-4 shrink-0" />
						<span className="min-w-0">{alert}</span>
					</p>
				) : null}
			</div>
		</article>
	);
}

export function useFleetCounts() {
	const trpc = useTRPC();
	const { input } = useTableQuery(vehiclesSearchParams);
	const vehicles = useQuery({
		...trpc.vehicles.list.queryOptions(input),
		placeholderData: (previous) => previous,
	});
	const type = vehicles.data?.facetCounts?.type ?? {};
	const total = Object.values(type).reduce((sum, count) => sum + count, 0);
	return { ready: Boolean(vehicles.data), total, type };
}

export function FleetSummary() {
	const trpc = useTRPC();
	const presence = useQuery(trpc.vehicles.presence.queryOptions());
	if (!presence.data) return null;
	const { counts } = presence.data;
	if (counts.total === 0) return <>{t.vehiclePage.flotteVide}</>;
	return <>{t.vehiclePage.resume(counts.total, presenceSummary(counts))}</>;
}

export function VehiclesTable() {
	const mayWrite = usePermission("vehicle.write");
	const openRecord = useOpenRecord();
	const trpc = useTRPC();
	const prefetchRecord = usePrefetchRecord();
	const { query, input } = useTableQuery(vehiclesSearchParams);

	const vehicles = useQuery({
		...trpc.vehicles.list.queryOptions(input),
		placeholderData: (previous) => previous,
		refetchInterval: (current) =>
			current.state.data?.rows.some((row) =>
				isAwaitingPhoto(row.photoUrls, row.createdAt),
			)
				? VEHICLE_PHOTO_POLL_MS
				: false,
	});
	const rows = vehicles.data?.rows ?? [];
	const [view, setView] = useQueryState(
		"view",
		parseAsStringLiteral(["grid", "table"] as const).withDefault("grid"),
	);
	const expiring = useQuery(trpc.vehicles.expiring.queryOptions());
	const nextExpiry = useMemo(() => {
		const byVehicle = new Map<string, Expiry>();
		for (const row of expiring.data ?? []) {
			const known = byVehicle.get(row.vehicleId);
			if (!known || row.expiresAt < known.expiresAt)
				byVehicle.set(row.vehicleId, row);
		}
		return byVehicle;
	}, [expiring.data]);
	const late = useQuery(
		trpc.rentalContracts.list.queryOptions({
			q: "",
			sort: "endDate",
			dir: "asc",
			page: 1,
			pageSize: 100,
			status: "LATE",
			owner: "all",
			vehicle: "all",
			channel: "all",
		}),
	);
	const lateByVehicle = useMemo(
		() =>
			new Map(
				(late.data?.rows ?? []).map((row) => [
					row.vehicle.id,
					{ endDate: row.endDate, returnTime: row.returnTime },
				]),
			),
		[late.data],
	);
	const { total: fleetTotal, type: typeCounts } = useFleetCounts();
	const chips: VehicleTypeChip[] = [
		{ value: "all", label: t.vehiclePage.tous, count: fleetTotal },
		...Object.entries(t.vehiclePage.typesPluriel).flatMap(([value, label]) =>
			(typeCounts[value] ?? 0) > 0
				? [
						{
							value,
							label,
							count: typeCounts[value] ?? 0,
							drawing: TYPE_DRAWING[value],
						},
					]
				: [],
		),
	];
	const firstId = rows[0]?.id;
	const selection = useTableSelection(
		useMemo(() => rows.map((row) => row.id), [rows]),
	);

	const facetCounts = vehicles.data?.facetCounts;

	const facets: DataTableFacet[] = [
		{
			id: "status",
			label: t.vehicles.statut,
			options: Object.entries(STATUS_LABEL).flatMap(([value, label]) =>
				(facetCounts?.status?.[value] ?? 0) > 0 ? [{ value, label }] : [],
			),
		},
	];

	const unconverted = vehicles.data?.unconverted;

	const fieldColumns = useFieldColumns<VehicleRow>("VEHICLE");
	const columns = useMemo(() => [...COLUMNS, ...fieldColumns], [fieldColumns]);

	return (
		<div className="flex flex-col gap-6 md:min-h-0 md:flex-1">
			<VehicleTypeChips
				chips={chips}
				value={query.filters.type ?? "all"}
				onValueChange={(value) => query.setFilter("type", value)}
				label={t.vehiclePage.types}
			/>
			<DataTable
				query={query}
				search={<ListSearch placeholder={t.vehiclePage.rechercher} />}
				compactFilters
				selectionMode="toggle"
				columns={columns}
				renderCard={
					view === "grid"
						? (row) => (
								<VehicleCard
									vehicle={row}
									expiry={nextExpiry.get(row.id)}
									late={lateByVehicle.get(row.id)}
									priority={row.id === firstId}
								/>
							)
						: undefined
				}
				actions={
					<ToggleGroup
						type="single"
						variant="outline"
						value={view}
						aria-label={t.vehicles.affichage}
						onValueChange={(next) => {
							if (next === "grid" || next === "table") void setView(next);
						}}
					>
						<ToggleGroupItem value="grid" aria-label={t.vehicles.grille}>
							<Icon icon={Grid} />
						</ToggleGroupItem>
						<ToggleGroupItem value="table" aria-label={t.vehicles.tableau}>
							<Icon icon={List} />
						</ToggleGroupItem>
					</ToggleGroup>
				}
				rows={rows}
				total={vehicles.data?.total ?? 0}
				facetCounts={facetCounts}
				facets={facets}
				selection={{
					state: selection,
					actions: (
						<VehiclesBulkActions ids={selection.ids} onDone={selection.clear} />
					),
					rowLabel: (row) => `${row.make} ${row.model}`,
				}}
				getRowId={(row) => row.id}
				loading={vehicles.isFetching}
				onRowHover={(row) => prefetchRecord({ kind: "vehicle", id: row.id })}
				onRowClick={(row) => openRecord({ kind: "vehicle", id: row.id })}
				empty={
					hasFilters(query.filters, input.q) ? (
						t.empty.flotteFiltre
					) : (
						<VehicleEmpty
							title={t.empty.flotte}
							description={t.empty.flotteAide}
							action={
								mayWrite ? (
									<Button asChild variant="ink">
										<Link href="?new=true">{t.empty.ajouterUnVehicule}</Link>
									</Button>
								) : undefined
							}
						/>
					)
				}
				meta={
					unconverted && unconverted.count > 0 ? (
						<span className="text-muted-foreground">
							{vehicles.data?.total ?? 0} {t.vehicles.vehicules}{" "}
							{unconverted.count} {t.vehicles.nonComptabiliseSAucunTauxPour}{" "}
							{unconverted.currencies.join(", ")} {t.vehicles.n}
						</span>
					) : (
						<span>
							{vehicles.data?.total ?? 0} {t.vehicles.vehicules2}
						</span>
					)
				}
			/>
		</div>
	);
}
