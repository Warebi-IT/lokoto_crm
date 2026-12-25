"use client";

import { dayInAppZone } from "@crm/ui/lib/format";
import { useQuery } from "@tanstack/react-query";
import { useTRPC } from "@/lib/trpc/client";
import type { RouterOutputs } from "@/lib/trpc/types";
import { homeQueries } from "./home-queries";

export type ListRow = RouterOutputs["rentalContracts"]["list"]["rows"][number];
export type PlanningContract =
	RouterOutputs["rentalContracts"]["planning"]["contracts"][number];
export type PlanningVehicle =
	RouterOutputs["rentalContracts"]["planning"]["vehicles"][number];
export type ExpiringItem = RouterOutputs["vehicles"]["expiring"][number];

export function useHomeData() {
	const trpc = useTRPC();
	const today = dayInAppZone();
	const inputs = homeQueries(today);

	const pending = useQuery(
		trpc.rentalContracts.list.queryOptions(inputs.pending),
	);
	const late = useQuery(trpc.rentalContracts.list.queryOptions(inputs.late));
	const nextDeparture = useQuery(
		trpc.rentalContracts.list.queryOptions(inputs.nextDeparture),
	);
	const nextReturn = useQuery(
		trpc.rentalContracts.list.queryOptions(inputs.nextReturn),
	);
	const day = useQuery(trpc.rentalContracts.planning.queryOptions(inputs.day));
	const expiring = useQuery(trpc.vehicles.expiring.queryOptions());
	const presence = useQuery(trpc.vehicles.presence.queryOptions());

	const contracts = day.data?.contracts ?? [];
	const departures = contracts.filter(
		(contract) =>
			contract.startDate.slice(0, 10) === today &&
			(contract.status === "RESERVED" || contract.status === "DRAFT"),
	);
	const returns = contracts.filter(
		(contract) =>
			contract.endDate.slice(0, 10) === today && contract.status === "ACTIVE",
	);

	return {
		today,
		pending,
		late,
		nextDeparture,
		nextReturn,
		day,
		expiring,
		presence,
		departures,
		returns,
	};
}

export function vehicleName(vehicle: { make: string; model: string }): string {
	return `${vehicle.make} ${vehicle.model}`.trim();
}

export function plateShort(plate: string): string {
	const digits = plate.match(/\d{3,}/)?.[0];
	return digits ?? plate;
}
