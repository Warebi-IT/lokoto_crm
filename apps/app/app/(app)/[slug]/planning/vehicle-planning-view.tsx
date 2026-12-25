"use client";

import ChevronLeft from "@carbon/icons-react/es/ChevronLeft";
import ChevronRight from "@carbon/icons-react/es/ChevronRight";
import { Button } from "@crm/ui/components/button";
import { Spinner } from "@crm/ui/components/spinner";
import { StatusIndicator } from "@crm/ui/components/status-indicator";
import { ToggleGroup, ToggleGroupItem } from "@crm/ui/components/toggle-group";
import { VehicleImage } from "@crm/ui/components/vehicle-image";
import { dayInAppZone } from "@crm/ui/lib/format";
import { cn } from "@crm/ui/lib/utils";
import { useQuery } from "@tanstack/react-query";
import { useMemo, useState, useSyncExternalStore } from "react";
import { useOpenRecord } from "@/components/crm/record-sheet/record-stack";
import { t } from "@/lib/i18n";
import { rentalStatusPresentation } from "@/lib/rental-status";
import { useTRPC } from "@/lib/trpc/client";
import type { RouterOutputs } from "@/lib/trpc/types";
import {
	addDays,
	addMonths,
	dayIndexOf,
	daysInMonth,
	startOfMonth,
	WEEK_DAYS,
} from "./date-utils";

type Planning = RouterOutputs["rentalContracts"]["planning"];
type Vehicle = Planning["vehicles"][number];
type Contract = Planning["contracts"][number];

type Scale = "week" | "month";

const TONE_CLASS: Record<string, string> = {
	neutral: "bg-status-neutral-surface text-status-neutral",
	primary: "bg-status-success-surface text-status-success",
	info: "bg-status-info-surface text-status-info",
	warning: "bg-status-warning-surface text-status-warning",
	success: "bg-status-success-surface text-status-success",
	error: "bg-status-error-surface text-status-error",
	dispute: "bg-status-dispute-surface text-status-dispute",
};

const LEGEND = [
	"DRAFT",
	"RESERVED",
	"ACTIVE",
	"LATE",
	"RETURN_CHECK",
	"DISPUTE",
	"COMPLETED",
] as const;

const DAY_LABEL = new Intl.DateTimeFormat("fr-FR", { weekday: "short" });
const DAY_NUMBER = new Intl.DateTimeFormat("fr-FR", {
	day: "numeric",
	month: "short",
});
const MONTH_TITLE = new Intl.DateTimeFormat("fr-FR", {
	month: "long",
	year: "numeric",
});
const WEEK_TITLE = new Intl.DateTimeFormat("fr-FR", {
	day: "numeric",
	month: "long",
});

function dayDate(value: string): Date {
	return new Date(`${value}T12:00:00`);
}

const subscribeNothing = () => () => {};

export function VehiclePlanningView({
	initialStart,
}: {
	initialStart: string;
}) {
	const trpc = useTRPC();
	const openRecord = useOpenRecord();
	const [scale, setScale] = useState<Scale>("week");
	const [anchor, setAnchor] = useState(initialStart);
	const today = useMemo(() => dayInAppZone(), []);

	const rangeStart = scale === "month" ? startOfMonth(anchor) : anchor;
	const dayCount = scale === "month" ? daysInMonth(rangeStart) : WEEK_DAYS;
	const days = useMemo(
		() =>
			Array.from({ length: dayCount }, (_, index) =>
				addDays(rangeStart, index),
			),
		[rangeStart, dayCount],
	);
	const rangeEnd = addDays(rangeStart, dayCount);

	const planning = useQuery({
		...trpc.rentalContracts.planning.queryOptions({
			startDate: rangeStart,
			endDate: rangeEnd,
		}),
		placeholderData: (previous) => previous,
	});

	function goPrev() {
		setAnchor((prev) =>
			scale === "month"
				? addMonths(startOfMonth(prev), -1)
				: addDays(prev, -WEEK_DAYS),
		);
	}
	function goNext() {
		setAnchor((prev) =>
			scale === "month"
				? addMonths(startOfMonth(prev), 1)
				: addDays(prev, WEEK_DAYS),
		);
	}

	const vehicles = planning.data?.vehicles ?? [];
	const contracts = planning.data?.contracts ?? [];

	const contractsByVehicle = useMemo(() => {
		const map = new Map<string, Contract[]>();
		for (const contract of contracts) {
			const list = map.get(contract.vehicleId) ?? [];
			list.push(contract);
			map.set(contract.vehicleId, list);
		}
		return map;
	}, [contracts]);

	const columnWidth = scale === "month" ? "2.5rem" : "9rem";
	const hydrated = useSyncExternalStore(
		subscribeNothing,
		() => true,
		() => false,
	);
	const gridTemplateColumns = `16rem repeat(${days.length}, minmax(${columnWidth}, 1fr))`;

	return (
		<div className="flex min-h-0 flex-1 flex-col gap-4">
			<div className="flex flex-wrap items-center justify-between gap-2">
				<div className="flex items-center gap-2">
					<Button
						variant="outline"
						size="icon-sm"
						aria-label={t.planning.precedent}
						onClick={goPrev}
					>
						<ChevronLeft />
					</Button>
					<Button variant="outline" size="sm" onClick={() => setAnchor(today)}>
						{t.planning.aujourdHui}
					</Button>
					<Button
						variant="outline"
						size="icon-sm"
						aria-label={t.planning.suivant}
						onClick={goNext}
					>
						<ChevronRight />
					</Button>
					<span className="ml-1 truncate font-medium text-sm capitalize">
						{scale === "month"
							? MONTH_TITLE.format(dayDate(rangeStart))
							: `${WEEK_TITLE.format(dayDate(rangeStart))} – ${WEEK_TITLE.format(dayDate(addDays(rangeStart, dayCount - 1)))}`}
					</span>
				</div>
				<div className="flex items-center gap-2">
					{hydrated && planning.isFetching ? (
						<Spinner className="size-4 text-muted-foreground" />
					) : null}
					<ToggleGroup
						type="single"
						variant="segmented"
						size="segment"
						spacing={1}
						value={scale}
						onValueChange={(next) => {
							if (next === "week" || next === "month") setScale(next);
						}}
						aria-label={t.planning.echelle}
					>
						<ToggleGroupItem value="week">{t.planning.semaine}</ToggleGroupItem>
						<ToggleGroupItem value="month">{t.planning.mois}</ToggleGroupItem>
					</ToggleGroup>
				</div>
			</div>

			<ul
				aria-label={t.planning.legende}
				className="flex flex-wrap items-center gap-2"
			>
				{LEGEND.map((status) => {
					const presentation = rentalStatusPresentation(status);
					return (
						<li key={status}>
							<StatusIndicator
								tone={presentation.tone}
								icon={presentation.icon}
								label={presentation.label}
							/>
						</li>
					);
				})}
			</ul>

			<div className="min-h-0 flex-1 overflow-auto rounded-xl bg-card">
				<div className="grid min-w-max" style={{ gridTemplateColumns }}>
					<div
						className="sticky top-0 left-0 z-20 border-b bg-muted px-4 py-2 text-muted-foreground text-xs"
						style={{ gridColumn: 1, gridRow: 1 }}
					>
						{t.planning.vehicule}
					</div>
					{days.map((day, index) => (
						<div
							key={day}
							className={cn(
								"sticky top-0 z-10 border-b border-l bg-muted px-1 py-2 text-center text-xs",
								day === today
									? "border-l-2 border-l-primary font-semibold text-primary-text"
									: "text-muted-foreground",
							)}
							style={{ gridColumn: index + 2, gridRow: 1 }}
						>
							{scale === "week" ? (
								<>
									<div className="capitalize">
										{DAY_LABEL.format(dayDate(day))}
									</div>
									<div className="font-numeric">
										{DAY_NUMBER.format(dayDate(day))}
									</div>
								</>
							) : (
								<div className="font-numeric">{Number(day.slice(-2))}</div>
							)}
						</div>
					))}

					{planning.isPending ? (
						<div
							className="col-span-full flex items-center justify-center p-8"
							style={{ gridRow: 2 }}
						>
							<Spinner />
						</div>
					) : vehicles.length === 0 ? (
						<div
							className="col-span-full p-8 text-center text-muted-foreground text-sm"
							style={{ gridRow: 2 }}
						>
							{t.planning.aucunVehiculeDansLaFlotte}
						</div>
					) : (
						vehicles.map((vehicle, rowIndex) => (
							<VehicleRow
								key={vehicle.id}
								vehicle={vehicle}
								row={rowIndex + 2}
								days={days}
								today={today}
								onOpen={() => openRecord({ kind: "vehicle", id: vehicle.id })}
							/>
						))
					)}

					{vehicles.flatMap((vehicle, rowIndex) => {
						const row = rowIndex + 2;
						const list = contractsByVehicle.get(vehicle.id) ?? [];

						return list.flatMap((contract) => {
							const startIndex = Math.max(
								0,
								dayIndexOf(contract.startDate, rangeStart),
							);
							const endIndex = Math.min(
								days.length - 1,
								dayIndexOf(contract.endDate, rangeStart),
							);
							if (endIndex < 0 || startIndex >= days.length) return [];

							const presentation = rentalStatusPresentation(contract.status);
							const renterName =
								`${contract.contact.firstName} ${contract.contact.lastName}`.trim();

							return (
								<button
									key={contract.id}
									type="button"
									title={`${presentation.label} · ${renterName || t.planning.sansNom}`}
									onClick={() =>
										openRecord({ kind: "rentalContract", id: contract.id })
									}
									className={cn(
										"relative z-1 mx-1 flex h-10 self-center items-center gap-2 truncate rounded-full px-4 text-left text-xs leading-4 outline-hidden transition-[filter] hover:brightness-95 focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-ring focus-visible:outline-offset-2",
										TONE_CLASS[presentation.tone],
									)}
									style={{
										gridColumn: `${startIndex + 2} / ${endIndex + 3}`,
										gridRow: row,
									}}
								>
									<presentation.icon
										aria-hidden="true"
										className="size-4 shrink-0"
									/>
									{scale === "week" && (
										<span className="truncate font-medium">
											{renterName || t.planning.sansNom}
										</span>
									)}
								</button>
							);
						});
					})}
				</div>
			</div>
		</div>
	);
}

function VehicleRow({
	vehicle,
	row,
	days,
	today,
	onOpen,
}: {
	vehicle: Vehicle;
	row: number;
	days: string[];
	today: string;
	onOpen: () => void;
}) {
	return (
		<>
			<button
				type="button"
				onClick={onOpen}
				className="sticky left-0 z-10 flex min-w-0 items-center gap-4 border-b bg-card px-4 py-2 text-left outline-hidden hover:bg-muted focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-ring focus-visible:-outline-offset-2"
				style={{ gridColumn: 1, gridRow: row }}
			>
				<VehicleImage
					vehicle={vehicle}
					name={`${vehicle.make} ${vehicle.model}`}
					size="thumb"
					sizes="64px"
				/>
				<span className="flex min-w-0 flex-col">
					<span className="truncate font-medium text-sm">
						{vehicle.make} {vehicle.model}
					</span>
					<span className="truncate font-numeric text-muted-foreground text-xs">
						{vehicle.plateNumber}
					</span>
				</span>
			</button>
			{days.map((day, index) => (
				<div
					key={day}
					className={cn(
						"h-16 border-b border-l",
						day === today && "border-l-2 border-l-primary",
					)}
					style={{ gridColumn: index + 2, gridRow: row }}
				/>
			))}
		</>
	);
}
