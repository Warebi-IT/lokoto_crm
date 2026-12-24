"use client";

import type { ChartConfig } from "@crm/ui/components/chart";
import {
	ChartCard,
	DashboardRow,
	DashboardSection,
	StatGroup,
} from "@crm/ui/components/dashboard";
import { SimpleTable, SimpleTableRow } from "@crm/ui/components/simple-table";
import { StatCard, type StatDelta } from "@crm/ui/components/stat-card";
import { TableCell } from "@crm/ui/components/table";
import {
	formatCount,
	formatMoney,
	formatMoneyCompact,
	formatPercent,
} from "@crm/ui/lib/format";
import { useQuery } from "@tanstack/react-query";
import { useOpenRecord } from "@/components/crm/record-sheet/record-stack";
import { AreaTrend, DonutStat } from "@/components/dashboard-charts";
import { t } from "@/lib/i18n";
import { useTRPC } from "@/lib/trpc/client";
import type { RouterOutputs } from "@/lib/trpc/types";
import { VehicleResults } from "./vehicle-results";

type TopVehicle = RouterOutputs["profitability"]["topVehicles"][number];
type TopClient = RouterOutputs["profitability"]["topClients"][number];
type Segment = RouterOutputs["profitability"]["bySegment"][number];

const TREND_CONFIG: ChartConfig = {
	revenueCents: { label: t.finance.revenus, color: "var(--success)" },
	expensesCents: { label: t.finance.depenses, color: "var(--chart-5)" },
};

const MARGIN_CONFIG: ChartConfig = {
	marginPercent: { label: t.finance.margeNette, color: "var(--success)" },
};

const TYPE_LABEL: Record<string, string> = {
	CAR: t.finance.voitures,
	MOTORCYCLE: t.finance.motos,
	SCOOTER: t.finance.scooters,
	TRUCK: t.finance.camions,
	MINIBUS: t.finance.minibus,
};

const TYPE_COLOR: Record<string, string> = {
	CAR: "var(--chart-1)",
	MOTORCYCLE: "var(--chart-2)",
	SCOOTER: "var(--chart-3)",
	TRUCK: "var(--chart-4)",
	MINIBUS: "var(--chart-5)",
};

const CLIENT_PALETTE = [
	"var(--chart-1)",
	"var(--chart-2)",
	"var(--chart-3)",
	"var(--chart-4)",
	"var(--chart-5)",
];

const TOP_LIMIT = 5;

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

export function FinanceView() {
	const trpc = useTRPC();

	const summary = useQuery(trpc.profitability.summary.queryOptions({}));
	const topVehicles = useQuery(trpc.profitability.topVehicles.queryOptions({}));
	const topClients = useQuery(trpc.profitability.topClients.queryOptions({}));
	const bySegment = useQuery(trpc.profitability.bySegment.queryOptions({}));

	if (!summary.data) return null;

	const data = summary.data;
	const currency = data.reportingCurrency;
	const money = (cents: number) => formatMoneyCompact(cents, currency);
	const exact = (value: number | string) =>
		formatMoney(Number(value), currency);
	const ratio = (numerator: number, denominator: number) =>
		denominator > 0 ? formatPercent(numerator / denominator) : "—";

	const hasTrend = data.trend.some(
		(point) => point.revenueCents > 0 || point.expensesCents > 0,
	);

	const marginTrend = data.trend.map((point) => ({
		month: point.month,
		marginPercent:
			point.revenueCents > 0 ? point.netCents / point.revenueCents : 0,
	}));
	const hasMarginTrend = data.trend.some((point) => point.revenueCents > 0);

	const expenses = data.expenseBreakdown;
	const expenseSlices = [
		{
			key: "loan",
			label: t.finance.credit,
			value: expenses.loanCents,
			color: "var(--chart-2)",
		},
		{
			key: "leasing",
			label: t.finance.leasing,
			value: expenses.leasingCents,
			color: "var(--chart-4)",
		},
		{
			key: "purchase",
			label: t.finance.achatsComptants,
			value: expenses.purchaseCents,
			color: "var(--chart-1)",
		},
		{
			key: "charges",
			label: t.finance.chargesDiverses,
			value: expenses.chargesCents,
			color: "var(--chart-5)",
		},
		{
			key: "maintenance",
			label: t.finance.entretien,
			value: expenses.maintenanceCents,
			color: "var(--warning)",
		},
		{
			key: "incidents",
			label: t.finance.incidents,
			value: expenses.incidentsCents,
			color: "var(--destructive)",
		},
	].filter((slice) => slice.value > 0);

	const vehicles = topVehicles.data ?? [];
	const mostProfitable = [...vehicles]
		.sort((a, b) => b.netCents - a.netCents)
		.slice(0, TOP_LIMIT);
	const mostRevenue = [...vehicles]
		.sort((a, b) => b.revenueCents - a.revenueCents)
		.slice(0, TOP_LIMIT);

	const segments = bySegment.data ?? [];
	const segmentSlices = segments
		.filter((segment) => segment.revenueCents > 0)
		.map((segment) => ({
			key: segment.type,
			label: TYPE_LABEL[segment.type] ?? segment.type,
			value: segment.revenueCents,
			color: TYPE_COLOR[segment.type] ?? "var(--chart-5)",
		}));

	const clients = topClients.data ?? [];
	const clientSlices = clients
		.filter((client) => client.revenueCents > 0)
		.map((client, index) => ({
			key: client.contactId,
			label: `${client.firstName} ${client.lastName ?? ""}`.trim(),
			value: client.revenueCents,
			color: CLIENT_PALETTE[index % CLIENT_PALETTE.length] ?? "var(--chart-5)",
		}));

	return (
		<div className="flex flex-col gap-6">
			<DashboardSection
				title={t.finance.chiffreDAffaires}
				description={t.finance.depuisLeDebutDeLActivite}
			>
				<StatGroup>
					<StatCard
						label={t.finance.caDepuisLeDebut}
						value={money(data.lifetime.revenueCents)}
						description={exact(data.lifetime.revenueCents)}
					/>
					<StatCard
						label={t.finance.depensesDepuisLeDebut}
						value={money(data.lifetime.expensesCents)}
					/>
					<StatCard
						label={t.finance.seuilDeRentabilite}
						value={money(data.lifetime.minimumRevenueToBeProfitableCents)}
						description={t.finance.revenusMinimumPourCouvrirTousLes}
					/>
					<StatCard
						label={t.finance.net}
						value={money(data.lifetime.netCents)}
						description={t.finance.marginOf(
							ratio(data.lifetime.netCents, data.lifetime.revenueCents),
						)}
					/>
					<StatCard
						label={t.finance.ceMoisCiVsLAn}
						value={money(data.monthly.revenueCents)}
						delta={changeDelta(
							data.monthly.revenueCents,
							data.previousYearMonth.revenueCents,
							t.finance.sameMonthLastYear(
								money(data.previousYearMonth.revenueCents),
							),
						)}
					/>
				</StatGroup>
			</DashboardSection>

			<DashboardRow split="hero">
				<ChartCard
					className="min-w-0"
					title={t.finance.revenusEtDepenses}
					description={t.finance.sixDerniersMoisSurLEnsemble}
				>
					{hasTrend ? (
						<div className="flex flex-1 flex-col justify-center py-4">
							<AreaTrend
								data={data.trend}
								config={TREND_CONFIG}
								xKey="month"
								height={220}
								variant="gradient"
								bloom="high"
								showLegend
								formatValue={exact}
							/>
						</div>
					) : (
						<EmptyChart label={t.finance.aucunRevenuOuCoutEnregistrePour} />
					)}
				</ChartCard>

				<ChartCard
					className="min-w-0"
					title={t.finance.compositionDesCharges}
					description={t.finance.creditLeasingChargesEntretienEtIncidents}
				>
					{expenseSlices.length > 0 ? (
						<div className="flex flex-1 flex-col justify-between gap-1 pt-4">
							<DonutStat
								data={expenseSlices}
								height={168}
								centerValue={money(data.lifetime.expensesCents)}
								centerLabel={t.finance.depenses2}
								formatValue={exact}
							/>
							<ul className="flex flex-col px-5 pb-1 md:px-6">
								{expenseSlices.map((slice) => (
									<li key={slice.key} className="border-t first:border-t-0">
										<div className="flex items-center gap-2.5 py-2 text-xs">
											<span
												aria-hidden
												className="size-1.5 shrink-0"
												style={{ backgroundColor: slice.color }}
											/>
											<span className="min-w-0 flex-1 truncate">
												{slice.label}
											</span>
											<span className="w-14 shrink-0 text-right font-medium tabular-nums">
												{money(slice.value)}
											</span>
										</div>
									</li>
								))}
							</ul>
						</div>
					) : (
						<EmptyChart label={t.finance.aucuneChargeEnregistreePourLeMoment} />
					)}
				</ChartCard>
			</DashboardRow>

			<DashboardSection
				title={t.finance.evolutionDeLaMarge}
				description={t.finance.margeNetteNetRevenusSixDerniers}
			>
				<ChartCard className="min-w-0">
					{hasMarginTrend ? (
						<div className="flex flex-1 flex-col justify-center py-4">
							<AreaTrend
								data={marginTrend}
								config={MARGIN_CONFIG}
								xKey="month"
								height={180}
								variant="gradient"
								bloom="high"
								formatValue={(value) => formatPercent(Number(value))}
							/>
						</div>
					) : (
						<EmptyChart label={t.finance.aucunRevenuEnregistrePourLeMoment} />
					)}
				</ChartCard>
			</DashboardSection>

			<DashboardSection
				title={t.finance.poidsDuFinancement}
				description={t.finance.partDuCreditDuLeasingEt}
			>
				<StatGroup>
					<StatCard
						label={t.finance.credit}
						value={money(expenses.loanCents)}
						description={t.finance.shareOfCharges(
							ratio(expenses.loanCents, data.lifetime.expensesCents),
						)}
					/>
					<StatCard
						label={t.finance.leasing}
						value={money(expenses.leasingCents)}
						description={t.finance.shareOfCharges(
							ratio(expenses.leasingCents, data.lifetime.expensesCents),
						)}
					/>
					<StatCard
						label={t.finance.achatsComptants}
						value={money(expenses.purchaseCents)}
						description={t.finance.shareOfCharges(
							ratio(expenses.purchaseCents, data.lifetime.expensesCents),
						)}
					/>
					<StatCard
						label={t.finance.amortissementCredit}
						value={money(expenses.amortizationCents)}
						description={t.finance.shareOfCharges(
							ratio(expenses.amortizationCents, data.lifetime.expensesCents),
						)}
					/>
					<StatCard
						label={t.finance.financementTotal}
						value={money(expenses.financingCents)}
						description={t.finance.shareOfCharges(
							ratio(expenses.financingCents, data.lifetime.expensesCents),
						)}
					/>
					<StatCard
						label={t.finance.resteChargesEntretienIncidents}
						value={money(data.lifetime.expensesCents - expenses.financingCents)}
						description={t.finance.shareOfCharges(
							ratio(
								data.lifetime.expensesCents - expenses.financingCents,
								data.lifetime.expensesCents,
							),
						)}
					/>
				</StatGroup>
			</DashboardSection>

			<DashboardSection
				title={t.finance.rentabiliteParSecteur}
				description={t.finance.revenusEtMargeNetteParType}
			>
				<DashboardRow split="hero">
					<SegmentTable segments={segments} money={money} ratio={ratio} />

					<ChartCard
						className="min-w-0"
						title={t.finance.repartitionDuCaParType}
					>
						{segmentSlices.length > 0 ? (
							<div className="flex flex-1 flex-col justify-between gap-1 pt-4">
								<DonutStat
									data={segmentSlices}
									height={168}
									centerValue={money(data.lifetime.revenueCents)}
									centerLabel={t.finance.caTotal}
									formatValue={exact}
								/>
								<ul className="flex flex-col px-5 pb-1 md:px-6">
									{segmentSlices.map((slice) => (
										<li key={slice.key} className="border-t first:border-t-0">
											<div className="flex items-center gap-2.5 py-2 text-xs">
												<span
													aria-hidden
													className="size-1.5 shrink-0"
													style={{ backgroundColor: slice.color }}
												/>
												<span className="min-w-0 flex-1 truncate">
													{slice.label}
												</span>
												<span className="w-14 shrink-0 text-right font-medium tabular-nums">
													{money(slice.value)}
												</span>
											</div>
										</li>
									))}
								</ul>
							</div>
						) : (
							<EmptyChart label={t.finance.aucunRevenuParTypePourLe} />
						)}
					</ChartCard>
				</DashboardRow>
			</DashboardSection>

			<VehicleResults />

			<DashboardRow split="even">
				<DashboardSection
					title={t.finance.vehiculesLesPlusRentables}
					description={t.finance.netLePlusEleveRevenusMoins}
				>
					<VehicleTable vehicles={mostProfitable} money={money} metric="net" />
				</DashboardSection>

				<DashboardSection
					title={t.finance.vehiculesQuiRapportentLePlus}
					description={t.finance.chiffreDAffairesBrutLePlus}
				>
					<VehicleTable vehicles={mostRevenue} money={money} metric="revenue" />
				</DashboardSection>
			</DashboardRow>

			<DashboardSection
				title={t.finance.topClients}
				description={t.finance.chiffreDAffairesCumuleParClient}
			>
				<DashboardRow split="hero">
					<ClientTable clients={clients} money={money} />

					<ChartCard
						className="min-w-0"
						title={t.finance.repartitionDuCaParClient}
					>
						{clientSlices.length > 0 ? (
							<div className="flex flex-1 flex-col justify-between gap-1 pt-4">
								<DonutStat
									data={clientSlices}
									height={168}
									centerValue={money(
										clientSlices.reduce(
											(total, slice) => total + slice.value,
											0,
										),
									)}
									centerLabel={t.finance.topClients2}
									formatValue={exact}
								/>
								<ul className="flex flex-col px-5 pb-1 md:px-6">
									{clientSlices.map((slice) => (
										<li key={slice.key} className="border-t first:border-t-0">
											<div className="flex items-center gap-2.5 py-2 text-xs">
												<span
													aria-hidden
													className="size-1.5 shrink-0"
													style={{ backgroundColor: slice.color }}
												/>
												<span className="min-w-0 flex-1 truncate">
													{slice.label || t.finance.sansNom}
												</span>
												<span className="w-14 shrink-0 text-right font-medium tabular-nums">
													{money(slice.value)}
												</span>
											</div>
										</li>
									))}
								</ul>
							</div>
						) : (
							<EmptyChart
								label={t.finance.aucunClientAvecDesPaiementsEnregistres}
							/>
						)}
					</ChartCard>
				</DashboardRow>
			</DashboardSection>
		</div>
	);
}

function SegmentTable({
	segments,
	money,
	ratio,
}: {
	segments: Segment[];
	money: (cents: number) => string;
	ratio: (numerator: number, denominator: number) => string;
}) {
	if (segments.length === 0) {
		return (
			<p className="text-muted-foreground text-sm">
				{t.finance.aucuneDonneeParSecteurPourLe}
			</p>
		);
	}

	return (
		<SimpleTable
			columns={[
				{ id: "type", header: t.finance.type },
				{ id: "count", header: t.finance.vehicules, align: "right" },
				{ id: "revenue", header: "CA", align: "right" },
				{ id: "net", header: t.finance.net, align: "right" },
				{ id: "margin", header: t.finance.marge, align: "right" },
			]}
		>
			{segments.map((segment) => (
				<SimpleTableRow key={segment.type}>
					<TableCell className="py-2.5 pl-5 font-medium">
						{TYPE_LABEL[segment.type] ?? segment.type}
					</TableCell>
					<TableCell className="py-2.5 text-right text-muted-foreground tabular-nums">
						{formatCount(segment.vehicleCount, t.finance.vehicule)}
					</TableCell>
					<TableCell className="py-2.5 text-right tabular-nums">
						{money(segment.revenueCents)}
					</TableCell>
					<TableCell className="py-2.5 text-right tabular-nums">
						{money(segment.netCents)}
					</TableCell>
					<TableCell className="py-2.5 pr-5 text-right text-muted-foreground tabular-nums">
						{ratio(segment.netCents, segment.revenueCents)}
					</TableCell>
				</SimpleTableRow>
			))}
		</SimpleTable>
	);
}

function VehicleTable({
	vehicles,
	money,
	metric,
}: {
	vehicles: TopVehicle[];
	money: (cents: number) => string;
	metric: "net" | "revenue";
}) {
	const openRecord = useOpenRecord();

	if (vehicles.length === 0) {
		return (
			<p className="text-muted-foreground text-sm">
				{t.finance.aucunVehiculeAvecDesRevenusEnregistres}
			</p>
		);
	}

	return (
		<SimpleTable
			columns={[
				{ id: "vehicle", header: t.finance.vehicule2 },
				{
					id: "value",
					header: metric === "net" ? t.finance.net : "CA",
					align: "right",
				},
			]}
		>
			{vehicles.map((vehicle) => (
				<SimpleTableRow
					key={vehicle.vehicleId}
					clickable
					onClick={() => openRecord({ kind: "vehicle", id: vehicle.vehicleId })}
				>
					<TableCell className="truncate py-2.5 pl-5 font-medium">
						{vehicle.make} {vehicle.model}
						<span className="text-muted-foreground">
							{" "}
							· {vehicle.plateNumber}
						</span>
					</TableCell>
					<TableCell className="py-2.5 pr-5 text-right tabular-nums">
						{money(metric === "net" ? vehicle.netCents : vehicle.revenueCents)}
					</TableCell>
				</SimpleTableRow>
			))}
		</SimpleTable>
	);
}

function ClientTable({
	clients,
	money,
}: {
	clients: TopClient[];
	money: (cents: number) => string;
}) {
	const openRecord = useOpenRecord();

	if (clients.length === 0) {
		return (
			<p className="text-muted-foreground text-sm">
				{t.finance.aucunClientAvecDesPaiementsEnregistres2}
			</p>
		);
	}

	return (
		<SimpleTable
			columns={[
				{ id: "client", header: t.finance.client },
				{ id: "contracts", header: t.finance.contrats, align: "right" },
				{ id: "revenue", header: "CA", align: "right" },
			]}
		>
			{clients.map((client) => (
				<SimpleTableRow
					key={client.contactId}
					clickable
					onClick={() => openRecord({ kind: "contact", id: client.contactId })}
				>
					<TableCell className="truncate py-2.5 pl-5 font-medium">
						{client.firstName} {client.lastName ?? ""}
					</TableCell>
					<TableCell className="py-2.5 text-right text-muted-foreground tabular-nums">
						{formatCount(client.contractCount, "contrat")}
					</TableCell>
					<TableCell className="py-2.5 pr-5 text-right tabular-nums">
						{money(client.revenueCents)}
					</TableCell>
				</SimpleTableRow>
			))}
		</SimpleTable>
	);
}

function EmptyChart({ label }: { label: string }) {
	return (
		<div className="flex flex-1 items-center justify-center px-5 py-10 text-muted-foreground text-sm md:px-6">
			{label}
		</div>
	);
}
