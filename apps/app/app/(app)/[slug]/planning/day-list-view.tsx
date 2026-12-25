"use client";

import ChevronLeft from "@carbon/icons-react/es/ChevronLeft";
import ChevronRight from "@carbon/icons-react/es/ChevronRight";
import { Button } from "@crm/ui/components/button";
import { Field, FieldLabel } from "@crm/ui/components/field";
import { Icon } from "@crm/ui/components/icon";
import { Input } from "@crm/ui/components/input";
import {
	RecordTile,
	RecordTileHeader,
	RecordTileLine,
	RecordTileTitle,
} from "@crm/ui/components/record-tile";
import { Skeleton } from "@crm/ui/components/skeleton";
import { VehicleImage } from "@crm/ui/components/vehicle-image";
import { dayInAppZone } from "@crm/ui/lib/format";
import { useQuery } from "@tanstack/react-query";
import { useId, useState } from "react";
import { contactName } from "@/components/crm/contact-name";
import { useOpenRecord } from "@/components/crm/record-sheet/record-stack";
import { RentalStatusIndicator } from "@/components/crm/rental-status";
import { LocalDay } from "@/components/local-date-time";
import { t } from "@/lib/i18n";
import { useTRPC } from "@/lib/trpc/client";
import { addDays } from "./date-utils";

export function DayListView() {
	const trpc = useTRPC();
	const openRecord = useOpenRecord();
	const dateId = useId();
	const [day, setDay] = useState(() => dayInAppZone());

	const planning = useQuery({
		...trpc.rentalContracts.planning.queryOptions({
			startDate: day,
			endDate: addDays(day, 1),
		}),
		placeholderData: (previous) => previous,
	});

	const vehicles = new Map(
		(planning.data?.vehicles ?? []).map((vehicle) => [vehicle.id, vehicle]),
	);
	const contracts = planning.data?.contracts ?? [];

	return (
		<div className="flex flex-col gap-4">
			<div className="flex items-end gap-2">
				<Button
					variant="outline"
					size="icon"
					aria-label={t.planning.jourPrecedent}
					onClick={() => setDay(addDays(day, -1))}
				>
					<Icon icon={ChevronLeft} />
				</Button>
				<Field className="min-w-0 flex-1">
					<FieldLabel htmlFor={dateId}>{t.planning.jour}</FieldLabel>
					<Input
						id={dateId}
						type="date"
						value={day}
						onChange={(event) => {
							if (event.target.value) setDay(event.target.value);
						}}
					/>
				</Field>
				<Button
					variant="outline"
					size="icon"
					aria-label={t.planning.jourSuivant}
					onClick={() => setDay(addDays(day, 1))}
				>
					<Icon icon={ChevronRight} />
				</Button>
			</div>

			{planning.isPending ? (
				<div className="flex flex-col gap-2">
					<Skeleton className="h-24 w-full" />
					<Skeleton className="h-24 w-full" />
				</div>
			) : planning.isError ? (
				<div className="flex items-center justify-between gap-4 rounded-xl bg-card px-4 py-4 text-sm">
					<span className="text-muted-foreground">
						{t.dashboard.chargementImpossible}
					</span>
					<Button
						variant="outline"
						size="sm"
						onClick={() => planning.refetch()}
					>
						{t.dashboard.reessayer}
					</Button>
				</div>
			) : contracts.length === 0 ? (
				<p className="rounded-xl bg-card px-4 py-4 text-muted-foreground text-sm">
					{t.planning.aucuneLocationCeJour}
				</p>
			) : (
				<ul className="flex flex-col gap-2">
					{contracts.map((contract) => {
						const vehicle = vehicles.get(contract.vehicleId);
						return (
							<li key={contract.id}>
								<button
									type="button"
									className="w-full text-left outline-hidden focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-ring focus-visible:outline-offset-2 rounded-xl"
									onClick={() =>
										openRecord({ kind: "rentalContract", id: contract.id })
									}
								>
									<RecordTile>
										{vehicle ? (
											<VehicleImage
												vehicle={vehicle}
												name={`${vehicle.make} ${vehicle.model}`}
												size="row"
												sizes="88px"
											/>
										) : null}
										<RecordTileHeader>
											<RecordTileTitle>
												{vehicle
													? `${vehicle.make} ${vehicle.model}`
													: t.planning.vehicule}
											</RecordTileTitle>
											<RentalStatusIndicator status={contract.status} />
										</RecordTileHeader>
										<RecordTileLine>
											<span className="truncate">
												{contactName(contract.contact) || t.planning.sansNom}
											</span>
											<span className="shrink-0 font-numeric">
												{vehicle?.plateNumber}
											</span>
										</RecordTileLine>
										<RecordTileLine>
											<span className="font-numeric">
												<LocalDay date={contract.startDate} />{" "}
												{contract.pickupTime ?? ""} –{" "}
												<LocalDay date={contract.endDate} />{" "}
												{contract.returnTime ?? ""}
											</span>
										</RecordTileLine>
									</RecordTile>
								</button>
							</li>
						);
					})}
				</ul>
			)}
		</div>
	);
}
