"use client";

import Warning from "@carbon/icons-react/es/Warning";
import { Button } from "@crm/ui/components/button";
import { Skeleton } from "@crm/ui/components/skeleton";
import { StatusIndicator } from "@crm/ui/components/status-indicator";
import { dayInAppZone } from "@crm/ui/lib/format";
import { cn } from "@crm/ui/lib/utils";
import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import type { ReactNode } from "react";
import { contactName } from "@/components/crm/contact-name";
import { useOpenRecord } from "@/components/crm/record-sheet/record-stack";
import { RentalStatusIndicator } from "@/components/crm/rental-status";
import { LocalDay, LocalRelativeTime } from "@/components/local-date-time";
import { t } from "@/lib/i18n";
import { useTRPC } from "@/lib/trpc/client";
import type { RouterOutputs } from "@/lib/trpc/types";
import { useWorkspaceUrl } from "@/lib/use-workspace-url";
import { addDays } from "./planning/date-utils";

const SHOWN = 5;

type PlanningContract =
	RouterOutputs["rentalContracts"]["planning"]["contracts"][number];
type PlanningVehicle =
	RouterOutputs["rentalContracts"]["planning"]["vehicles"][number];

const LIST_DEFAULTS = {
	q: "",
	page: 1,
	pageSize: SHOWN,
	owner: "all",
	vehicle: "all",
	channel: "all",
} as const;

export function CounterToday() {
	const trpc = useTRPC();
	const today = dayInAppZone();
	const tomorrow = addDays(today, 1);

	const pending = useQuery(
		trpc.rentalContracts.list.queryOptions({
			...LIST_DEFAULTS,
			status: "DRAFT",
			sort: "createdAt",
			dir: "asc",
		}),
	);
	const late = useQuery(
		trpc.rentalContracts.list.queryOptions({
			...LIST_DEFAULTS,
			status: "LATE",
			sort: "endDate",
			dir: "asc",
		}),
	);
	const day = useQuery(
		trpc.rentalContracts.planning.queryOptions({
			startDate: today,
			endDate: tomorrow,
		}),
	);
	const expiring = useQuery(trpc.vehicles.expiring.queryOptions());

	const vehicles = new Map<string, PlanningVehicle>(
		(day.data?.vehicles ?? []).map((vehicle) => [vehicle.id, vehicle]),
	);
	const contracts = day.data?.contracts ?? [];
	const departures = contracts.filter(
		(contract) =>
			contract.startDate.slice(0, 10) === today &&
			(contract.status === "RESERVED" || contract.status === "DRAFT"),
	);
	const returns = contracts.filter(
		(contract) =>
			contract.endDate.slice(0, 10) === today &&
			(contract.status === "ACTIVE" || contract.status === "LATE"),
	);

	return (
		<section aria-labelledby="au-comptoir" className="flex flex-col gap-4">
			<h2 id="au-comptoir" className="font-semibold text-xl leading-8">
				{t.dashboard.auComptoir}
			</h2>
			<div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
				<CounterSection
					title={t.dashboard.demandesEnAttente}
					empty={t.dashboard.aucuneDemande}
					query={pending}
					count={pending.data?.total ?? 0}
					seeAll="/rental-contracts?status=DRAFT"
				>
					{(pending.data?.rows ?? []).map((row) => (
						<CounterRow
							key={row.id}
							id={row.id}
							title={contactName(row.contact)}
							detail={`${row.vehicle.make} ${row.vehicle.model} · ${row.vehicle.plateNumber}`}
							aside={
								<StatusIndicator
									tone={row.awaitingTooLong ? "error" : "warning"}
									label={
										<>
											{t.dashboard.recue}{" "}
											<LocalRelativeTime date={row.createdAt} />
										</>
									}
								/>
							}
						/>
					))}
				</CounterSection>

				<CounterSection
					title={t.dashboard.departsDuJour}
					empty={t.dashboard.aucunDepart}
					query={day}
					count={departures.length}
				>
					{departures.slice(0, SHOWN).map((contract) => (
						<PlanningRow
							key={contract.id}
							contract={contract}
							vehicle={vehicles.get(contract.vehicleId)}
							time={contract.pickupTime}
						/>
					))}
				</CounterSection>

				<CounterSection
					title={t.dashboard.retoursDuJour}
					empty={t.dashboard.aucunRetour}
					query={day}
					count={returns.length}
				>
					{returns.slice(0, SHOWN).map((contract) => (
						<PlanningRow
							key={contract.id}
							contract={contract}
							vehicle={vehicles.get(contract.vehicleId)}
							time={contract.returnTime}
						/>
					))}
				</CounterSection>

				<CounterSection
					title={t.dashboard.contratsEnRetard}
					empty={t.dashboard.aucunRetard}
					query={late}
					count={late.data?.total ?? 0}
					seeAll="/rental-contracts?status=LATE"
				>
					{(late.data?.rows ?? []).map((row) => (
						<CounterRow
							key={row.id}
							id={row.id}
							title={contactName(row.contact)}
							detail={`${row.vehicle.make} ${row.vehicle.model} · ${row.vehicle.plateNumber}`}
							aside={
								<StatusIndicator
									tone="error"
									label={
										<>
											{t.dashboard.retourPrevuLe}{" "}
											<LocalDay date={row.endDate} />
										</>
									}
								/>
							}
						/>
					))}
				</CounterSection>

				<CounterSection
					title={t.dashboard.echeancesVehicules}
					empty={t.dashboard.aucuneEcheanceProche}
					query={expiring}
					count={expiring.data?.length ?? 0}
					seeAll="/vehicles"
					className="lg:col-span-2"
				>
					{(expiring.data ?? []).slice(0, SHOWN).map((row) => (
						<ExpiryRow
							key={`${row.vehicleId}-${row.field}`}
							vehicleId={row.vehicleId}
							label={row.label}
							detail={t.fleet.echeance[row.field]}
							expired={row.expired}
							expiresAt={row.expiresAt}
						/>
					))}
				</CounterSection>
			</div>
		</section>
	);
}

function CounterSection({
	title,
	empty,
	query,
	count,
	seeAll,
	className,
	children,
}: {
	title: string;
	empty: string;
	query: { isPending: boolean; isError: boolean; refetch: () => unknown };
	count: number;
	seeAll?: string;
	className?: string;
	children: ReactNode;
}) {
	const workspaceUrl = useWorkspaceUrl();
	const isEmpty = !query.isPending && !query.isError && count === 0;

	return (
		<section
			aria-label={title}
			className={cn(
				"flex min-w-0 flex-col rounded-xl border bg-card",
				className,
			)}
		>
			<div className="flex min-h-12 flex-wrap items-center gap-x-2 gap-y-1 px-4 py-2">
				<h3 className="font-semibold text-base leading-6">{title}</h3>
				{query.isPending || query.isError ? null : (
					<span className="font-numeric text-muted-foreground text-sm">
						{count}
					</span>
				)}
				{isEmpty ? (
					<p className="text-muted-foreground text-sm">{empty}</p>
				) : null}
				{seeAll && count > SHOWN ? (
					<Button asChild variant="ghost" size="sm" className="ml-auto">
						<Link href={workspaceUrl(seeAll)}>
							{t.dashboard.voirTout(count)}
						</Link>
					</Button>
				) : null}
			</div>
			{query.isPending ? (
				<div className="flex flex-col gap-2 border-t px-4 py-4">
					<Skeleton className="h-6 w-2/3" />
					<Skeleton className="h-6 w-1/2" />
				</div>
			) : query.isError ? (
				<div className="flex items-center justify-between gap-4 border-t px-4 py-2 text-sm">
					<span className="text-muted-foreground">
						{t.dashboard.chargementImpossible}
					</span>
					<Button variant="outline" size="sm" onClick={() => query.refetch()}>
						{t.dashboard.reessayer}
					</Button>
				</div>
			) : isEmpty ? null : (
				<ul className="flex flex-col border-t">{children}</ul>
			)}
		</section>
	);
}

function RowButton({
	onClick,
	children,
}: {
	onClick: () => void;
	children: ReactNode;
}) {
	return (
		<li className="border-b last:border-b-0">
			<button
				type="button"
				onClick={onClick}
				className="flex min-h-14 w-full items-center justify-between gap-4 px-4 py-2 text-left outline-none transition-colors duration-150 hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring focus-visible:-outline-offset-2"
			>
				{children}
			</button>
		</li>
	);
}

function RowText({ title, detail }: { title: string; detail: string }) {
	return (
		<span className="flex min-w-0 flex-col">
			<span className="truncate font-medium text-sm leading-6">{title}</span>
			<span className="truncate text-muted-foreground text-sm leading-6">
				{detail}
			</span>
		</span>
	);
}

function CounterRow({
	id,
	title,
	detail,
	aside,
}: {
	id: string;
	title: string;
	detail: string;
	aside: ReactNode;
}) {
	const openRecord = useOpenRecord();
	return (
		<RowButton onClick={() => openRecord({ kind: "rentalContract", id })}>
			<RowText title={title} detail={detail} />
			<span className="shrink-0">{aside}</span>
		</RowButton>
	);
}

function PlanningRow({
	contract,
	vehicle,
	time,
}: {
	contract: PlanningContract;
	vehicle: PlanningVehicle | undefined;
	time: string | null;
}) {
	const openRecord = useOpenRecord();
	const vehicleLabel = vehicle
		? `${vehicle.make} ${vehicle.model} · ${vehicle.plateNumber}`
		: "";
	return (
		<RowButton
			onClick={() => openRecord({ kind: "rentalContract", id: contract.id })}
		>
			<span className="flex min-w-0 items-center gap-4">
				<span className="w-12 shrink-0 font-numeric font-semibold text-sm">
					{time ?? "–"}
				</span>
				<RowText title={contactName(contract.contact)} detail={vehicleLabel} />
			</span>
			<span className="shrink-0">
				<RentalStatusIndicator status={contract.status} />
			</span>
		</RowButton>
	);
}

function ExpiryRow({
	vehicleId,
	label,
	detail,
	expired,
	expiresAt,
}: {
	vehicleId: string;
	label: string;
	detail: string;
	expired: boolean;
	expiresAt: string;
}) {
	const openRecord = useOpenRecord();
	return (
		<RowButton onClick={() => openRecord({ kind: "vehicle", id: vehicleId })}>
			<RowText title={label} detail={detail} />
			<span className="shrink-0">
				<StatusIndicator
					tone={expired ? "error" : "warning"}
					icon={expired ? Warning : undefined}
					label={
						<>
							{expired ? t.fleet.echue : t.fleet.expireLe}{" "}
							<LocalDay date={expiresAt} />
						</>
					}
				/>
			</span>
		</RowButton>
	);
}
