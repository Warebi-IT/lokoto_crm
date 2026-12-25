"use client";

import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardPanelEmpty,
	CardTitle,
} from "@crm/ui/components/card";
import { DatePicker } from "@crm/ui/components/date-picker";
import { dayInAppZone } from "@crm/ui/lib/format";
import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useState } from "react";
import { t } from "@/lib/i18n";
import { useTRPC } from "@/lib/trpc/client";
import { useWorkspaceUrl } from "@/lib/use-workspace-url";

const FUEL_LABEL: Record<string, string> = {
	DIESEL: t.availability.diesel,
	GASOLINE: t.availability.essence,
	ELECTRIC: t.availability.electrique,
};

export function AvailabilityView() {
	const workspaceUrl = useWorkspaceUrl();
	const trpc = useTRPC();
	const [startDate, setStartDate] = useState(() => dayInAppZone());
	const [endDate, setEndDate] = useState(() =>
		dayInAppZone(new Date(Date.now() + 86_400_000)),
	);
	const validRange = startDate !== "" && endDate !== "" && endDate > startDate;
	const vehicles = useQuery(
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

	return (
		<Card>
			<CardHeader>
				<CardTitle>{t.availability.disponibiliteDeLaFlotte}</CardTitle>
				<CardDescription>
					{t.availability.laDisponibiliteSeMetAJour}
				</CardDescription>
			</CardHeader>
			<CardContent>
				<div className="grid gap-4 sm:grid-cols-2">
					<DatePicker
						value={startDate}
						onChange={setStartDate}
						placeholder={t.availability.dateDeDepart}
					/>
					<DatePicker
						value={endDate}
						onChange={setEndDate}
						placeholder={t.availability.dateDeRetour}
					/>
				</div>
				{vehicles.isPending ? (
					<CardPanelEmpty>
						{t.availability.chargementDesVehicules}
					</CardPanelEmpty>
				) : vehicles.data?.rows.length === 0 ? (
					<CardPanelEmpty>{t.availability.aucunVehiculeTrouve}</CardPanelEmpty>
				) : (
					<ul className="grid gap-x-6 divide-y border-y sm:grid-cols-2 sm:divide-y-0">
						{vehicles.data?.rows.map((vehicle) => {
							const isAvailable = availability.data?.rows.some(
								(row) => row.id === vehicle.id,
							);

							return (
								<li key={vehicle.id} className="border-b py-4 last:border-b-0">
									<Link
										href={workspaceUrl(`/vehicles/${vehicle.id}`)}
										className="flex items-baseline justify-between gap-4 hover:underline"
									>
										<span className="min-w-0 truncate">
											<span className="font-medium">
												{vehicle.make} {vehicle.model}
											</span>
											<span className="text-muted-foreground">
												· {vehicle.plateNumber}
											</span>
											<span className="text-muted-foreground text-xs">
												· {FUEL_LABEL[vehicle.fuelType] ?? vehicle.fuelType}
											</span>
										</span>
										<span className="shrink-0 text-muted-foreground text-xs">
											{!validRange
												? t.availability.choisissezLesDates
												: availability.isPending
													? t.availability.verification
													: isAvailable
														? t.availability.disponible
														: t.availability.indisponible}
										</span>
									</Link>
								</li>
							);
						})}
					</ul>
				)}
			</CardContent>
		</Card>
	);
}
