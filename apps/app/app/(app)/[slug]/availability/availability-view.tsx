"use client";

import { Button } from "@crm/ui/components/button";
import { DashboardSection } from "@crm/ui/components/dashboard";
import { DatePicker } from "@crm/ui/components/date-picker";
import {
	Empty,
	EmptyContent,
	EmptyDescription,
	EmptyHeader,
	EmptyTitle,
} from "@crm/ui/components/empty";
import { Field, FieldLabel } from "@crm/ui/components/field";
import { Icon } from "@crm/ui/components/icon";
import {
	RecordTile,
	RecordTileAmount,
	RecordTileHeader,
	RecordTileLine,
	RecordTileMedia,
	RecordTileTitle,
	recordTileLinkClassName,
} from "@crm/ui/components/record-tile";
import { Skeleton } from "@crm/ui/components/skeleton";
import { StatusIndicator } from "@crm/ui/components/status-indicator";
import { dayInAppZone, formatMoney } from "@crm/ui/lib/format";
import { useQuery } from "@tanstack/react-query";
import Image from "next/image";
import Link from "next/link";
import { type ReactNode, useId, useState } from "react";
import { t } from "@/lib/i18n";
import { useTRPC } from "@/lib/trpc/client";
import type { RouterOutputs } from "@/lib/trpc/types";
import { useWorkspaceUrl } from "@/lib/use-workspace-url";
import {
	vehicleStatusIcon,
	vehicleStatusTone,
	vehicleTypeIcon,
} from "@/lib/vehicle-status";

type AvailableVehicle =
	RouterOutputs["vehicles"]["availability"]["rows"][number];
type FleetVehicle = RouterOutputs["vehicles"]["list"]["rows"][number];

const DAY_MS = 86_400_000;

const FUEL_LABEL: Record<string, string> = {
	DIESEL: t.availability.diesel,
	GASOLINE: t.availability.essence,
	ELECTRIC: t.availability.electrique,
};

const STATUS_LABEL: Record<string, string> = {
	AVAILABLE: t.vehicles.disponible,
	RESERVED: t.vehicles.reserve,
	RENTED: t.vehicles.loue,
	MAINTENANCE: t.vehicles.entretien,
	OUT_OF_SERVICE: t.vehicles.horsService,
	STOLEN: t.vehicles.vole,
};

function daysBetween(start: string, end: string) {
	return Math.round((Date.parse(end) - Date.parse(start)) / DAY_MS);
}

export function AvailabilityView() {
	const trpc = useTRPC();
	const startId = useId();
	const endId = useId();
	const [startDate, setStartDate] = useState(() => dayInAppZone());
	const [endDate, setEndDate] = useState(() =>
		dayInAppZone(new Date(Date.now() + DAY_MS)),
	);
	const validRange = startDate !== "" && endDate !== "" && endDate > startDate;
	const days = validRange ? daysBetween(startDate, endDate) : 0;
	const fleet = useQuery(
		trpc.vehicles.list.queryOptions({
			q: "",
			sort: "make",
			dir: "asc",
			page: 1,
			pageSize: 100,
			status: "all",
			type: "all",
		}),
	);
	const availability = useQuery({
		...trpc.vehicles.availability.queryOptions({ startDate, endDate }),
		enabled: validRange,
	});

	const fleetRows = fleet.data?.rows ?? [];
	const byId = new Map(fleetRows.map((vehicle) => [vehicle.id, vehicle]));
	const available = availability.data?.rows ?? [];
	const availableIds = new Set(available.map((vehicle) => vehicle.id));
	const unavailable = fleetRows.filter(
		(vehicle) => !availableIds.has(vehicle.id),
	);

	return (
		<div className="flex flex-col gap-8">
			<div className="grid max-w-160 gap-4 sm:grid-cols-2">
				<Field>
					<FieldLabel htmlFor={startId}>
						{t.availability.dateDeDepart}
					</FieldLabel>
					<DatePicker
						id={startId}
						value={startDate}
						onChange={setStartDate}
						placeholder={t.availability.dateDeDepart}
					/>
				</Field>
				<Field>
					<FieldLabel htmlFor={endId}>{t.availability.dateDeRetour}</FieldLabel>
					<DatePicker
						id={endId}
						value={endDate}
						onChange={setEndDate}
						min={startDate || undefined}
						placeholder={t.availability.dateDeRetour}
					/>
				</Field>
			</div>

			{!validRange ? (
				<p className="text-muted-foreground text-sm">
					{t.availability.choisissezLesDates}
				</p>
			) : availability.isError ? (
				<Empty>
					<EmptyHeader>
						<EmptyTitle>{t.availability.erreur}</EmptyTitle>
						<EmptyDescription>{t.availability.erreurAide}</EmptyDescription>
					</EmptyHeader>
					<EmptyContent>
						<Button variant="outline" onClick={() => availability.refetch()}>
							{t.availability.reessayer}
						</Button>
					</EmptyContent>
				</Empty>
			) : availability.isPending ? (
				<ResultGrid>
					{[0, 1, 2].map((key) => (
						<li key={key}>
							<Skeleton className="aspect-3/2 w-full rounded-xl" />
						</li>
					))}
				</ResultGrid>
			) : available.length === 0 ? (
				<Empty>
					<EmptyHeader>
						<EmptyTitle>{t.availability.aucunDisponible}</EmptyTitle>
						<EmptyDescription>
							{fleet.isSuccess && fleetRows.length === 0
								? t.availability.aucunVehiculeTrouve
								: t.availability.aucunDisponibleAide}
						</EmptyDescription>
					</EmptyHeader>
				</Empty>
			) : (
				<DashboardSection
					title={t.availability.resultats(available.length, days)}
				>
					<ResultGrid>
						{available.map((vehicle, index) => (
							<AvailableCard
								key={vehicle.id}
								vehicle={vehicle}
								fleet={byId.get(vehicle.id)}
								days={days}
								priority={index === 0}
							/>
						))}
					</ResultGrid>
				</DashboardSection>
			)}

			{validRange && availability.isSuccess && unavailable.length > 0 ? (
				<DashboardSection
					title={t.availability.indisponibles}
					description={t.availability.indisponiblesAide}
				>
					<ul className="flex flex-col divide-y rounded-xl border bg-card">
						{unavailable.map((vehicle) => (
							<UnavailableLine key={vehicle.id} vehicle={vehicle} />
						))}
					</ul>
				</DashboardSection>
			) : null}
		</div>
	);
}

function ResultGrid({ children }: { children: ReactNode }) {
	return (
		<ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:gap-6 xl:grid-cols-3">
			{children}
		</ul>
	);
}

function AvailableCard({
	vehicle,
	fleet,
	days,
	priority,
}: {
	vehicle: AvailableVehicle;
	fleet: FleetVehicle | undefined;
	days: number;
	priority: boolean;
}) {
	const workspaceUrl = useWorkspaceUrl();
	const [broken, setBroken] = useState(false);
	const photo = fleet?.photoUrls[0];
	const name = `${vehicle.make} ${vehicle.model}`;
	const money = (cents: number) => formatMoney(cents, vehicle.currency);

	return (
		<li>
			<RecordTile className="h-full">
				<RecordTileMedia>
					{photo && !broken ? (
						<Image
							src={photo}
							alt={name}
							fill
							sizes="(min-width: 1280px) 33vw, (min-width: 640px) 50vw, 100vw"
							priority={priority}
							className="object-cover"
							onError={() => setBroken(true)}
						/>
					) : (
						<Icon
							icon={vehicleTypeIcon(fleet?.type)}
							className="size-12"
							aria-hidden="true"
						/>
					)}
				</RecordTileMedia>
				<RecordTileHeader>
					<RecordTileTitle>
						<Link
							href={workspaceUrl(`/vehicles/${vehicle.id}`)}
							className={recordTileLinkClassName}
						>
							{name}
						</Link>
					</RecordTileTitle>
				</RecordTileHeader>
				<RecordTileLine>
					<span className="truncate">
						<span className="font-numeric">{vehicle.plateNumber}</span>
						{" · "}
						{FUEL_LABEL[vehicle.fuelType] ?? vehicle.fuelType}
						{vehicle.year ? ` · ${vehicle.year}` : null}
					</span>
				</RecordTileLine>
				{vehicle.dailyRateCents === null ? (
					<RecordTileLine>{t.availability.sansTarif}</RecordTileLine>
				) : (
					<div className="flex flex-col gap-1">
						<span className="font-numeric font-semibold text-xl leading-8">
							{money(vehicle.dailyRateCents * days)}
						</span>
						<span className="text-muted-foreground text-sm">
							{t.availability.total} {t.availability.pourNJours(days)}
							{" · "}
							<span className="font-numeric">
								{money(vehicle.dailyRateCents)}
							</span>{" "}
							{t.availability.parJour}
						</span>
					</div>
				)}
				<RecordTileLine>
					<span>{t.availability.caution}</span>
					{vehicle.depositAmountCents === null ? (
						<span>{t.availability.sansCaution}</span>
					) : (
						<RecordTileAmount>
							{money(vehicle.depositAmountCents)}
						</RecordTileAmount>
					)}
				</RecordTileLine>
			</RecordTile>
		</li>
	);
}

function UnavailableLine({ vehicle }: { vehicle: FleetVehicle }) {
	const workspaceUrl = useWorkspaceUrl();

	return (
		<li>
			<Link
				href={workspaceUrl(`/vehicles/${vehicle.id}`)}
				className="flex min-h-12 items-center justify-between gap-4 px-4 py-2 hover:bg-muted"
			>
				<span className="min-w-0 truncate">
					<span className="font-medium">
						{vehicle.make} {vehicle.model}
					</span>
					<span className="text-muted-foreground">
						{" · "}
						<span className="font-numeric">{vehicle.plateNumber}</span>
					</span>
				</span>
				{vehicle.status === "AVAILABLE" ? (
					<StatusIndicator tone="neutral" label={t.availability.pris} />
				) : (
					<StatusIndicator
						tone={vehicleStatusTone(vehicle.status)}
						icon={vehicleStatusIcon(vehicle.status)}
						label={STATUS_LABEL[vehicle.status] ?? vehicle.status}
					/>
				)}
			</Link>
		</li>
	);
}
