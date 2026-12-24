"use client";

import CarFront from "@carbon/icons-react/es/CarFront";
import CheckmarkOutline from "@carbon/icons-react/es/CheckmarkOutline";
import Currency from "@carbon/icons-react/es/Currency";
import Renew from "@carbon/icons-react/es/Renew";
import Time from "@carbon/icons-react/es/Time";
import Wallet from "@carbon/icons-react/es/Wallet";
import Warning from "@carbon/icons-react/es/Warning";
import { Button } from "@crm/ui/components/button";
import type { ChartConfig } from "@crm/ui/components/chart";
import {
	ChartCard,
	DashboardRow,
	DashboardSection,
	StatGroup,
} from "@crm/ui/components/dashboard";
import { Icon } from "@crm/ui/components/icon";
import { StatCard, type StatDelta } from "@crm/ui/components/stat-card";
import {
	formatCount,
	formatMoney,
	formatMoneyCompact,
	formatPercent,
} from "@crm/ui/lib/format";
import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useState } from "react";
import { AreaTrend, BarTrend, DonutStat } from "@/components/dashboard-charts";
import { t } from "@/lib/i18n";
import { rentalStatusLabel } from "@/lib/rental-status";
import { useTRPC } from "@/lib/trpc/client";
import type { RouterOutputs } from "@/lib/trpc/types";
import { useWorkspaceUrl } from "@/lib/use-workspace-url";

type Summary = RouterOutputs["dashboard"]["summary"];

const TREND_CONFIG: ChartConfig = {
	completed: { label: t.dashboard.terminees, color: "var(--success)" },
	created: {
		label: t.dashboard.nouvellesReservations,
		color: "var(--chart-1)",
	},
};

const CASHFLOW_CONFIG: ChartConfig = {
	revenueCents: { label: t.dashboard.revenus, color: "var(--success)" },
	expenseCents: { label: t.dashboard.depenses, color: "var(--destructive)" },
};

type CashflowScale = "day" | "month";

const CASHFLOW_DAY_LABEL = new Intl.DateTimeFormat("fr-FR", {
	day: "numeric",
	month: "short",
});
const CASHFLOW_MONTH_LABEL = new Intl.DateTimeFormat("fr-FR", {
	month: "short",
});

function formatCashflowPeriod(period: string, scale: CashflowScale): string {
	const [year = 0, month = 1, day = 1] = period.split("-").map(Number);
	if (scale === "month") {
		return CASHFLOW_MONTH_LABEL.format(new Date(year, month - 1, 1));
	}
	return CASHFLOW_DAY_LABEL.format(new Date(year, month - 1, day));
}

const STATUS_COLOR: Record<string, string> = {
	DRAFT: "var(--chart-5)",
	RESERVED: "var(--chart-1)",
	ACTIVE: "var(--chart-2)",
};

function changeDelta(
	current: number,
	previous: number,
	label: string,
): StatDelta | undefined {
	if (previous === 0) return undefined;
	const change = Math.round(((current - previous) / previous) * 100);
	return {
		value: `${change >= 0 ? "+" : ""}${change}%`,
		direction: change > 0 ? "up" : change < 0 ? "down" : "neutral",
		label,
	};
}

export function FleetDashboardOverview({ summary }: { summary: Summary }) {
	const workspaceUrl = useWorkspaceUrl();

	const {
		fleet,
		today,
		dueBackThisMonth,
		incidentsThisMonth,
		reportingCurrency,
		unconverted,
	} = summary;

	const money = (cents: number) => formatMoneyCompact(cents, reportingCurrency);
	const exact = (value: unknown) =>
		formatMoney(
			typeof value === "number" ? value : Number(value),
			reportingCurrency,
		);

	const statusSlices = fleet.statuses.flatMap((status) =>
		status.valueCents > 0
			? [
					{
						key: status.status,
						label: rentalStatusLabel(status.status),
						value: status.valueCents,
						color: STATUS_COLOR[status.status] ?? "var(--chart-5)",
						count: status.count,
					},
				]
			: [],
	);

	return (
		<div className="flex flex-col gap-6">
			<DashboardSection
				title={t.dashboard.indicateursCles}
				description={t.dashboard.laSituationASurveillerDesL}
			>
				<StatGroup>
					<StatCard
						icon={<Icon icon={CheckmarkOutline} />}
						label={t.dashboard.vehiculesDisponibles}
						value={formatCount(today.availableVehicles, "véhicule")}
						description={t.dashboard.pretsAEtreAttribues}
					/>
					<StatCard
						icon={<Icon icon={Time} />}
						label={t.dashboard.locationsEnCours}
						value={formatCount(today.rentalsInProgress, "location")}
						description={t.dashboard.contratsActuellementActifs}
					/>
					<StatCard
						icon={<Icon icon={Renew} />}
						label={t.dashboard.retoursCeMoisCi}
						value={formatCount(dueBackThisMonth.count, "retour")}
						description={t.dashboard.retoursPlanifiesSurLeMois}
					/>
					<StatCard
						icon={<Icon icon={Warning} />}
						label={t.dashboard.incidentsCeMoisCi}
						value={formatCount(incidentsThisMonth, "incident")}
						description={t.dashboard.incidentsSignalesDepuisLeDebutDu}
					/>
				</StatGroup>
			</DashboardSection>

			{summary.figuresHidden ? null : (
				<DashboardRow split="hero-reverse">
					<ChartCard
						className="min-w-0"
						title={t.dashboard.valeurDesContratsOuverts}
						description={
							fleet.totalContracts > 0
								? t.dashboard.openContractsSummary(
										formatCount(fleet.totalContracts, "contrat"),
										money(dueBackThisMonth.valueCents),
									)
								: t.dashboard.reservationsEtLocationsActuellementEnCours
						}
						action={
							<Button asChild variant="contrast" size="sm">
								<Link href={workspaceUrl("/rental-contracts")}>
									{t.dashboard.voirLesContrats}
								</Link>
							</Button>
						}
					>
						{statusSlices.length > 0 ? (
							<div className="flex flex-1 flex-col gap-4 pt-4 lg:flex-row lg:items-center lg:gap-10 lg:px-5 lg:pt-0 md:lg:px-6">
								<DonutStat
									data={statusSlices}
									height={200}
									centerValue={money(fleet.totalCents)}
									centerLabel={t.dashboard.ouverts}
									formatValue={exact}
									className="lg:shrink-0"
								/>
								<ul className="flex min-w-0 flex-1 flex-col px-5 pb-1 md:px-6 lg:px-0 lg:pb-0">
									{statusSlices.map((slice) => (
										<li key={slice.key} className="border-t first:border-t-0">
											<Link
												href={`${workspaceUrl("/rental-contracts")}?status=${slice.key}`}
												className="flex items-center gap-2.5 py-2.5 text-sm hover:underline"
											>
												<span
													aria-hidden
													className="size-1.5 shrink-0"
													style={{ backgroundColor: slice.color }}
												/>
												<span className="min-w-0 flex-1 truncate">
													{slice.label}
												</span>
												<span className="shrink-0 text-muted-foreground tabular-nums">
													{slice.count}
												</span>
												<span className="w-16 shrink-0 text-right font-medium tabular-nums">
													{money(slice.value)}
												</span>
											</Link>
										</li>
									))}
								</ul>
							</div>
						) : (
							<EmptyChart label="Aucun contrat actif" />
						)}
					</ChartCard>

					<CashflowChart
						daily={summary.cashflowDaily}
						monthly={summary.cashflowMonthly}
						formatValue={exact}
					/>
				</DashboardRow>
			)}

			<DashboardSection
				title={t.dashboard.aujourdHui}
				description={t.dashboard.laSituationOperationnelleEtFinanciereDe}
			>
				<StatGroup>
					<StatCard
						icon={<Icon icon={CarFront} />}
						label={t.dashboard.vehiculesMobilises}
						value={formatCount(today.vehiclesRented, t.dashboard.vehicule)}
						description={t.dashboard.reservesOuEnLocationAujourdHui}
					/>
					<StatCard
						icon={<Icon icon={Renew} />}
						label={t.dashboard.retoursPrevusAujourdHui}
						value={formatCount(today.returnsDue, "retour")}
						description={t.dashboard.contratsDontLeRetourEstPrevu}
					/>
					<StatCard
						icon={<Icon icon={Renew} />}
						label={t.bookings.locationsEnRetard}
						value={formatCount(today.lateRentals, "retard")}
						description={t.bookings.vehiculesNonRendus}
					/>
					<StatCard
						icon={<Icon icon={CheckmarkOutline} />}
						label={t.dashboard.vehiculesDisponibles}
						value={formatCount(today.availableVehicles, t.dashboard.vehicule)}
						description={t.dashboard.pretsAEtreAttribues}
					/>
					{summary.figuresHidden ? null : (
						<StatCard
							icon={<Icon icon={Wallet} />}
							label={t.dashboard.valeurDesLocationsEnCours}
							value={money(today.valueInProgressCents)}
							description={t.dashboard.contratsReservesOuActifsAujourdHui}
						/>
					)}
					{summary.figuresHidden ? null : (
						<StatCard
							icon={<Icon icon={Currency} />}
							label={t.dashboard.encaissementsDuJour}
							value={money(today.paymentsCents)}
							description={t.dashboard.paiementsEnregistresDepuisMinuit}
						/>
					)}
				</StatGroup>
			</DashboardSection>

			{unconverted.count > 0 ? (
				<p className="text-muted-foreground text-xs">
					{t.dashboard.lesMontantsCiDessusSontExprimes} {reportingCurrency}.{" "}
					{formatCount(unconverted.count, "enregistrement")} {t.dashboard.en}{" "}
					{unconverted.currencies.join(", ")}{" "}
					{unconverted.count === 1
						? t.dashboard.nEstPasInclus
						: t.dashboard.neSontPasInclus}{" "}
					{t.dashboard.aucunTauxDeConversionNEst}{" "}
					<Link
						href={workspaceUrl("/settings/currencies")}
						className="underline hover:no-underline"
					>
						{t.dashboard.configurerUnTaux}
					</Link>
					.
				</p>
			) : null}
		</div>
	);
}

export function FleetDashboardTrends({ summary }: { summary: Summary }) {
	if (summary.figuresHidden) return null;

	return <FleetTrends summary={summary} />;
}

function FleetTrends({ summary }: { summary: Summary }) {
	const {
		completedThisMonth,
		completedPrevMonth,
		performance,
		trend,
		dueBackThisMonth,
		reportingCurrency,
	} = summary;

	const money = (cents: number) => formatMoneyCompact(cents, reportingCurrency);
	const exact = (value: unknown) =>
		formatMoney(
			typeof value === "number" ? value : Number(value),
			reportingCurrency,
		);

	const hasTrend = trend.some(
		(point) => point.completed > 0 || point.created > 0,
	);

	return (
		<div className="flex flex-col gap-6">
			<DashboardSection
				title={t.dashboard.ceMoisCi}
				description={t.dashboard.contratsTerminesNouvellesReservationsEtRetours}
			>
				<DashboardRow split="hero">
					<ChartCard
						className="min-w-0"
						title={t.dashboard.contratsTerminesEtNouvellesReservations}
						description={t.dashboard.sixDerniersMoisSelonLeMois}
					>
						{hasTrend ? (
							<div className="flex flex-1 flex-col justify-center py-4">
								<AreaTrend
									data={trend}
									config={TREND_CONFIG}
									xKey="month"
									height={196}
									variant="gradient"
									bloom="high"
									showLegend
									formatValue={exact}
								/>
							</div>
						) : (
							<EmptyChart label={t.dashboard.aucunContratTermineOuCreePour} />
						)}
					</ChartCard>

					<div className="flex min-w-0 flex-col gap-4">
						<div className="rounded-xl border bg-card shadow-xs">
							<StatCard
								label={t.dashboard.contratsTerminesCeMoisCi}
								value={money(completedThisMonth.valueCents)}
								delta={changeDelta(
									completedThisMonth.valueCents,
									completedPrevMonth.valueCents,
									t.dashboard.vsMoisDernier,
								)}
								description={t.dashboard.completedSummary(
									formatCount(completedThisMonth.count, "contrat"),
									money(completedPrevMonth.valueCents),
								)}
							/>
						</div>
						<div className="rounded-xl border bg-card shadow-xs">
							<StatCard
								label={t.dashboard.retoursPrevusCeMoisCi}
								value={formatCount(dueBackThisMonth.count, "retour")}
								description={t.dashboard.contractValue(
									money(dueBackThisMonth.valueCents),
								)}
							/>
						</div>
					</div>
				</DashboardRow>
			</DashboardSection>

			<DashboardSection
				title={t.dashboard.performance90Jours}
				description={t.dashboard.tauxDeRealisationEtContratMoyen}
			>
				<StatGroup>
					<StatCard
						label={t.dashboard.tauxDeRealisation}
						value={
							performance.completionRate === null
								? "—"
								: formatPercent(performance.completionRate)
						}
						description={
							performance.completedCount + performance.cancelledCount === 0
								? t.dashboard.aucunContratTermine
								: t.dashboard.closedSummary(
										performance.completedCount,
										performance.cancelledCount,
									)
						}
					/>
					<StatCard
						label={t.dashboard.contratMoyen}
						value={
							performance.avgContractCents === null
								? "—"
								: money(performance.avgContractCents)
						}
						description={
							performance.avgDurationDays === null
								? t.dashboard.aucunRetourAMesurer
								: t.dashboard.averageDuration(performance.avgDurationDays)
						}
					/>
					<StatCard
						label={t.dashboard.annulations}
						value={formatCount(performance.cancelledCount, "contrat")}
						description={t.dashboard.contratsAnnulesSurLaPeriodeAnalysee}
					/>
				</StatGroup>
			</DashboardSection>

			<ProfitabilitySection />
		</div>
	);
}

function ProfitabilitySection() {
	const trpc = useTRPC();
	const workspaceUrl = useWorkspaceUrl();
	const query = useQuery(trpc.profitability.summary.queryOptions({}));
	const data = query.data;

	if (!data) return null;

	const money = (cents: number) =>
		formatMoneyCompact(cents, data.reportingCurrency);
	const margin =
		data.lifetime.revenueCents > 0
			? formatPercent(data.lifetime.netCents / data.lifetime.revenueCents)
			: "—";

	return (
		<DashboardSection
			title={t.dashboard.rentabilite}
			description={t.dashboard.revenusComparesAuxChargesSurL}
			action={
				<Button asChild variant="outline" size="sm">
					<Link href={workspaceUrl("/finance")}>
						{t.dashboard.voirLesFinances}
					</Link>
				</Button>
			}
		>
			<StatGroup>
				<StatCard
					label={t.dashboard.revenus}
					value={money(data.lifetime.revenueCents)}
				/>
				<StatCard
					label={t.dashboard.depenses}
					value={money(data.lifetime.expensesCents)}
				/>
				<StatCard
					label={t.dashboard.net}
					value={money(data.lifetime.netCents)}
				/>
				<StatCard label={t.dashboard.marge} value={margin} />
			</StatGroup>
		</DashboardSection>
	);
}

function CashflowChart({
	daily,
	monthly,
	formatValue,
}: {
	daily: Summary["cashflowDaily"];
	monthly: Summary["cashflowMonthly"];
	formatValue: (value: unknown) => string;
}) {
	const [scale, setScale] = useState<CashflowScale>("day");
	const data = scale === "day" ? daily : monthly;
	const hasData = data.some(
		(point) => point.revenueCents > 0 || point.expenseCents > 0,
	);

	return (
		<ChartCard
			className="min-w-0"
			title={t.dashboard.revenusEtDepenses}
			description={
				scale === "day"
					? t.dashboard.lastDays(daily.length)
					: t.dashboard.lastMonths(monthly.length)
			}
			action={
				<div className="inline-flex rounded-md border p-0.5">
					<Button
						variant={scale === "day" ? "secondary" : "ghost"}
						size="sm"
						onClick={() => setScale("day")}
					>
						{t.dashboard.jour}
					</Button>
					<Button
						variant={scale === "month" ? "secondary" : "ghost"}
						size="sm"
						onClick={() => setScale("month")}
					>
						{t.dashboard.mois}
					</Button>
				</div>
			}
		>
			{hasData ? (
				<div className="flex flex-1 flex-col justify-center py-4">
					<BarTrend
						data={data}
						config={CASHFLOW_CONFIG}
						xKey="period"
						height={196}
						showLegend
						bloom="high"
						formatX={(value) => formatCashflowPeriod(value, scale)}
						formatValue={formatValue}
					/>
				</div>
			) : (
				<EmptyChart label={t.dashboard.aucunPaiementEnregistrePourLeMoment} />
			)}
		</ChartCard>
	);
}

function EmptyChart({ label }: { label: string }) {
	return (
		<div className="flex flex-1 items-center justify-center px-5 py-10 text-muted-foreground text-sm md:px-6">
			{label}
		</div>
	);
}
