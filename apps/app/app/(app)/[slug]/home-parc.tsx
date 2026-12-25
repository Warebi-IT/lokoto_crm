"use client";

import ArrowRight from "@carbon/icons-react/es/ArrowRight";
import { Button } from "@crm/ui/components/button";
import { Icon } from "@crm/ui/components/icon";
import {
	ParkGrid,
	ParkSpot,
	type ParkSpotTone,
} from "@crm/ui/components/park-spot";
import { Skeleton } from "@crm/ui/components/skeleton";
import { VehicleIllustration } from "@crm/ui/components/vehicle-illustration";
import Link from "next/link";
import type { ReactNode } from "react";
import { useOpenRecord } from "@/components/crm/record-sheet/record-stack";
import { LocalDay } from "@/components/local-date-time";
import { t } from "@/lib/i18n";
import { useWorkspaceUrl } from "@/lib/use-workspace-url";
import {
	type PlanningVehicle,
	plateShort,
	useHomeData,
	vehicleName,
} from "./home-data";

const SHOWN = 24;

type Spot = {
	vehicle: PlanningVehicle;
	absent: boolean;
	note: ReactNode;
	shortNote: ReactNode;
	tone: ParkSpotTone;
	event: boolean;
};

export function HomeParc() {
	const { day, late, expiring, today } = useHomeData();
	const openRecord = useOpenRecord();
	const workspaceUrl = useWorkspaceUrl();

	if (!day.data || !late.data || !expiring.data) {
		return <Skeleton className="min-h-96 rounded-xl" />;
	}

	const lateIds = new Set(late.data.rows.map((row) => row.vehicle.id));
	const blocked = new Set(
		expiring.data
			.filter((item) => item.expired && item.field === "insuranceExpiresAt")
			.map((item) => item.vehicleId),
	);
	const contracts = day.data.contracts;

	const spots: Spot[] = day.data.vehicles
		.filter((vehicle) => vehicle.status !== "STOLEN")
		.map((vehicle) => {
			const own = contracts.filter(
				(contract) => contract.vehicleId === vehicle.id,
			);
			const out = own.find(
				(contract) =>
					contract.status === "ACTIVE" || contract.status === "LATE",
			);
			const leaving = own.find(
				(contract) =>
					contract.status === "RESERVED" &&
					contract.startDate.slice(0, 10) === today,
			);
			const absent = Boolean(out) || vehicle.status === "RENTED";
			const plate = vehicle.plateNumber;

			if (lateIds.has(vehicle.id) || out?.status === "LATE") {
				return {
					vehicle,
					absent: true,
					note: t.home.enRetard,
					shortNote: t.home.court.retard,
					tone: "error",
					event: true,
				};
			}
			if (absent) {
				const backToday = out && out.endDate.slice(0, 10) === today;
				const time = out?.returnTime ?? "";
				return {
					vehicle,
					absent,
					note:
						backToday && time ? (
							t.home.rentreA(time)
						) : out ? (
							<>
								{t.home.rentreLe} <LocalDay date={out.endDate} />
							</>
						) : (
							plate
						),
					shortNote:
						backToday && time ? (
							time
						) : out ? (
							<LocalDay date={out.endDate} />
						) : (
							plateShort(plate)
						),
					tone: backToday ? "success" : "muted",
					event: Boolean(backToday),
				};
			}
			if (vehicle.status === "MAINTENANCE") {
				return {
					vehicle,
					absent: false,
					note: t.home.enEntretien,
					shortNote: t.home.court.entretien,
					tone: "warning",
					event: true,
				};
			}
			if (vehicle.status === "OUT_OF_SERVICE") {
				return {
					vehicle,
					absent: false,
					note: t.home.horsService,
					shortNote: t.home.court.horsService,
					tone: "muted",
					event: true,
				};
			}
			if (blocked.has(vehicle.id)) {
				return {
					vehicle,
					absent: false,
					note: t.home.assuranceEchue,
					shortNote: t.home.court.bloque,
					tone: "error",
					event: true,
				};
			}
			if (leaving) {
				const time = leaving.pickupTime ?? "";
				return {
					vehicle,
					absent: false,
					note: time ? t.home.partA(time) : plate,
					shortNote: time || plateShort(plate),
					tone: "info",
					event: true,
				};
			}
			return {
				vehicle,
				absent: false,
				note: plate,
				shortNote: plateShort(plate),
				tone: "muted",
				event: false,
			};
		});

	const outCount = spots.filter((spot) => spot.absent).length;
	const maintenance = spots.filter(
		(spot) => spot.vehicle.status === "MAINTENANCE",
	).length;
	const present = spots.length - outCount - maintenance;
	const summary = [
		t.home.surPlace(present),
		outCount > 0 ? t.home.chezClients(outCount) : null,
		maintenance > 0 ? t.home.enEntretienCompte(maintenance) : null,
	]
		.filter(Boolean)
		.join(", ");

	const shown =
		spots.length > SHOWN
			? [
					...spots.filter((spot) => spot.event),
					...spots.filter((spot) => !spot.event),
				].slice(0, SHOWN)
			: spots;

	return (
		<section
			aria-labelledby="home-parc"
			className="flex min-w-0 flex-col gap-4 rounded-xl bg-panel p-4 text-panel-foreground md:gap-6 md:p-6"
		>
			<header className="flex flex-wrap items-end justify-between gap-x-4 gap-y-1">
				<div className="flex min-w-0 flex-col gap-1">
					<h2 id="home-parc" className="font-semibold text-xl leading-8">
						{t.home.leParc}
					</h2>
					{spots.length > 0 ? (
						<p className="text-muted-foreground">{summary}</p>
					) : null}
				</div>
				{spots.length > 0 ? (
					<Link
						href={workspaceUrl("/vehicles")}
						className="inline-flex min-h-12 items-center gap-2 rounded-full font-medium text-primary-text outline-hidden focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-ring focus-visible:outline-offset-2"
					>
						{t.home.voirLaFlotte}
						<Icon icon={ArrowRight} className="size-4" />
					</Link>
				) : null}
			</header>
			{spots.length === 0 ? (
				<div className="flex flex-col items-center gap-4 rounded-xl bg-card p-6 text-center">
					<div className="w-40">
						<VehicleIllustration drawing="sedan" shade="white" absent />
					</div>
					<p className="text-muted-foreground">{t.home.aucunVehicule}</p>
					<Button asChild variant="default">
						<Link href={workspaceUrl("/vehicles?new=true")}>
							{t.home.ajouterUnVehicule}
						</Link>
					</Button>
				</div>
			) : (
				<ParkGrid>
					{shown.map((spot) => {
						const name = vehicleName(spot.vehicle);
						return (
							<ParkSpot
								key={spot.vehicle.id}
								vehicle={spot.vehicle}
								name={name}
								note={spot.note}
								shortNote={spot.shortNote}
								tone={spot.tone}
								absent={spot.absent}
								onClick={() =>
									openRecord({ kind: "vehicle", id: spot.vehicle.id })
								}
							/>
						);
					})}
				</ParkGrid>
			)}
		</section>
	);
}
