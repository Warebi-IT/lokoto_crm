"use client";

import { DashboardSection, StatGroup } from "@crm/ui/components/dashboard";
import { SimpleTableRow } from "@crm/ui/components/simple-table";
import { Spinner } from "@crm/ui/components/spinner";
import { StatCard } from "@crm/ui/components/stat-card";
import { TableCell } from "@crm/ui/components/table";
import { formatMoney, formatPercent } from "@crm/ui/lib/format";
import { useQuery } from "@tanstack/react-query";
import { useOpenRecord } from "@/components/crm/record-sheet/record-stack";
import { LocalDay } from "@/components/local-date-time";
import { PeriodPicker, usePeriod } from "@/components/period-picker";
import { TableCard } from "@/components/table-card";
import { t } from "@/lib/i18n";
import { useTRPC } from "@/lib/trpc/client";
import type { RouterOutputs } from "@/lib/trpc/types";
import { usePermission } from "@/lib/use-permission";

type Kpis = RouterOutputs["dashboard"]["kpis"];

const CELL = "px-4 py-2 align-middle";

const percent = (value: number | null) =>
	value === null ? "—" : formatPercent(value);

export function KpiSection({ picker = true }: { picker?: boolean }) {
	const mayView = usePermission("revenue.view");

	return mayView ? <Kpi picker={picker} /> : null;
}

function Kpi({ picker }: { picker: boolean }) {
	const trpc = useTRPC();
	const { input, ready } = usePeriod();
	const query = useQuery({
		...trpc.dashboard.kpis.queryOptions(input),
		enabled: ready,
		placeholderData: (previous) => previous,
	});
	const data = query.data;

	return (
		<DashboardSection
			title={t.indicators.titre}
			description={t.indicators.description}
			action={picker ? <PeriodPicker /> : undefined}
		>
			{!ready ? (
				<p className="text-muted-foreground text-sm">
					{t.indicators.choisirDates}
				</p>
			) : query.error ? (
				<p className="text-destructive-text text-sm">{query.error.message}</p>
			) : data ? (
				<Figures data={data} />
			) : (
				<div className="flex justify-center py-8">
					<Spinner />
				</div>
			)}
		</DashboardSection>
	);
}

function Figures({ data }: { data: Kpis }) {
	const openRecord = useOpenRecord();
	const money = (cents: number) => formatMoney(cents, data.currency);
	const { occupancy } = data;

	return (
		<div className="flex flex-col gap-6">
			<StatGroup>
				<StatCard
					label={t.indicators.encaisse}
					value={money(data.collectedCents)}
					description={t.indicators.encaisseAide}
				/>
				<StatCard
					label={t.indicators.facture}
					value={money(data.billedCents)}
					description={t.indicators.factureAide}
				/>
				<StatCard
					label={t.indicators.impayes}
					value={money(data.unpaid.cents)}
					description={t.indicators.impayesAide(data.unpaid.count)}
				/>
				<StatCard
					label={t.indicators.occupation}
					value={percent(occupancy.rate)}
					description={t.indicators.occupationAide(
						occupancy.rentedDays,
						occupancy.vehiclesInService,
					)}
				/>
				<StatCard
					label={t.indicators.locations}
					value={String(data.rentalsStarted)}
				/>
				<StatCard
					label={t.indicators.duree}
					value={
						data.averageDurationDays === null
							? "—"
							: t.indicators.jours(data.averageDurationDays)
					}
				/>
				<StatCard
					label={t.indicators.retard}
					value={percent(data.lateRate)}
					description={t.indicators.retardAide(data.completedCount)}
				/>
			</StatGroup>

			<div className="grid gap-6 @3xl/page-content:grid-cols-3">
				<Movements
					title={t.indicators.departs}
					empty={t.indicators.aucunDepart}
					rows={data.departures}
					day="startDate"
				/>
				<Movements
					title={t.indicators.retours}
					empty={t.indicators.aucunRetour}
					rows={data.returns}
					day="endDate"
				/>
				<Movements
					title={t.indicators.enRetard}
					empty={t.indicators.aucunRetard}
					rows={data.late}
					day="endDate"
				/>
			</div>

			<div className="grid gap-6 @3xl/page-content:grid-cols-2">
				<TableCard
					title={t.indicators.parCategorie}
					empty={t.indicators.aucunVehicule}
					isEmpty={occupancy.byCategory.length === 0}
					columns={[
						{ id: "category", header: t.indicators.categorie },
						{
							id: "days",
							header: t.indicators.joursLoues,
							align: "right",
						},
						{ id: "rate", header: t.indicators.taux, align: "right" },
					]}
				>
					{occupancy.byCategory.map((row) => (
						<SimpleTableRow key={row.category ?? ""}>
							<TableCell className={`${CELL} truncate font-medium`}>
								{row.category ?? t.indicators.sansCategorie}
							</TableCell>
							<TableCell className={`${CELL} text-right font-numeric`}>
								{row.rentedDays}
							</TableCell>
							<TableCell className={`${CELL} text-right font-numeric`}>
								{percent(row.rate)}
							</TableCell>
						</SimpleTableRow>
					))}
				</TableCard>

				<TableCard
					title={t.indicators.topVehicules}
					empty={t.indicators.aucuneFacture}
					isEmpty={data.topVehicles.length === 0}
					columns={[
						{ id: "vehicle", header: t.indicators.vehicule },
						{ id: "billed", header: t.indicators.montant, align: "right" },
					]}
				>
					{data.topVehicles.map((row) => (
						<SimpleTableRow
							key={row.vehicleId}
							clickable
							onClick={() => openRecord({ kind: "vehicle", id: row.vehicleId })}
						>
							<TableCell className={`${CELL} truncate font-medium`}>
								{row.label}
							</TableCell>
							<TableCell className={`${CELL} text-right font-numeric`}>
								{money(row.billedCents)}
							</TableCell>
						</SimpleTableRow>
					))}
				</TableCard>
			</div>

			<TableCard
				title={t.indicators.parVehicule}
				empty={t.indicators.aucunVehicule}
				isEmpty={occupancy.byVehicle.length === 0}
				columns={[
					{ id: "vehicle", header: t.indicators.vehicule },
					{ id: "days", header: t.indicators.joursLoues, align: "right" },
					{ id: "rate", header: t.indicators.taux, align: "right" },
				]}
			>
				{occupancy.byVehicle.map((row) => (
					<SimpleTableRow
						key={row.vehicleId}
						clickable
						onClick={() => openRecord({ kind: "vehicle", id: row.vehicleId })}
					>
						<TableCell className={`${CELL} truncate font-medium`}>
							{row.label}
						</TableCell>
						<TableCell className={`${CELL} text-right font-numeric`}>
							{row.rentedDays}
						</TableCell>
						<TableCell className={`${CELL} text-right font-numeric`}>
							{percent(row.rate)}
						</TableCell>
					</SimpleTableRow>
				))}
			</TableCard>
		</div>
	);
}

function Movements({
	title,
	empty,
	rows,
	day,
}: {
	title: string;
	empty: string;
	rows: Kpis["departures"];
	day: "startDate" | "endDate";
}) {
	const openRecord = useOpenRecord();

	return (
		<TableCard
			title={title}
			empty={empty}
			isEmpty={rows.length === 0}
			columns={[
				{ id: "vehicle", header: t.indicators.vehicule },
				{ id: "day", header: t.indicators.prevu, align: "right" },
			]}
		>
			{rows.map((row) => (
				<SimpleTableRow
					key={row.id}
					clickable
					onClick={() => openRecord({ kind: "rentalContract", id: row.id })}
				>
					<TableCell className={CELL}>
						<p className="truncate font-medium">{row.vehicle}</p>
						<p className="truncate text-muted-foreground text-xs">
							{row.customer}
						</p>
					</TableCell>
					<TableCell className={`${CELL} text-right font-numeric`}>
						<LocalDay date={row[day]} />
					</TableCell>
				</SimpleTableRow>
			))}
		</TableCard>
	);
}
