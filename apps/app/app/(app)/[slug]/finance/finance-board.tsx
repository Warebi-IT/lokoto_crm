"use client";

import ChevronDown from "@carbon/icons-react/es/ChevronDown";
import { Button } from "@crm/ui/components/button";
import {
	Collapsible,
	CollapsibleContent,
	CollapsibleTrigger,
} from "@crm/ui/components/collapsible";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuTrigger,
} from "@crm/ui/components/dropdown-menu";
import { Icon } from "@crm/ui/components/icon";
import { Skeleton } from "@crm/ui/components/skeleton";
import {
	StrongCard,
	StrongCardActions,
	StrongCardFigure,
	StrongCardTag,
	StrongCardText,
} from "@crm/ui/components/strong-card";
import { VehicleImage } from "@crm/ui/components/vehicle-image";
import { formatDay, formatMoney, formatPercent } from "@crm/ui/lib/format";
import { cn } from "@crm/ui/lib/utils";
import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { type ReactNode, useState } from "react";
import { usePeriod } from "@/components/period-picker";
import { t } from "@/lib/i18n";
import { useTRPC } from "@/lib/trpc/client";
import type { RouterOutputs } from "@/lib/trpc/types";
import { useWorkspaceUrl } from "@/lib/use-workspace-url";

type Results = RouterOutputs["profitability"]["byPeriod"];
type Row = Results["rows"][number];

function unitOf(currency: string) {
	return currency.toUpperCase() === "XOF" ? "FCFA" : currency.toUpperCase();
}

function usePeriodData() {
	const trpc = useTRPC();
	const { input, ready } = usePeriod();
	const results = useQuery({
		...trpc.profitability.byPeriod.queryOptions(input),
		enabled: ready,
		placeholderData: (previous) => previous,
	});
	const kpis = useQuery({
		...trpc.dashboard.kpis.queryOptions(input),
		enabled: ready,
		placeholderData: (previous) => previous,
	});
	return { ready, results, kpis };
}

function totals(rows: Row[]) {
	const sum = (pick: (row: Row) => number) =>
		rows.reduce((total, row) => total + pick(row), 0);
	return {
		collected: sum((row) => row.revenueCents),
		upkeep: sum(
			(row) => row.maintenanceCents + row.insuranceCents + row.taxCents,
		),
		other: sum((row) => row.otherChargesCents + row.incidentsCents),
		financing: sum((row) => row.financingCents),
		net: sum((row) => row.netCents),
	};
}

export function FinancePeriodLine() {
	const { results } = usePeriodData();
	const period = results.data?.period;
	if (!period) return null;
	return (
		<>{t.finance.periodeDu(formatDay(period.from), formatDay(period.to))}</>
	);
}

export function FinanceBoard() {
	const { ready, results, kpis } = usePeriodData();

	if (!ready) {
		return <p className="text-muted-foreground">{t.indicators.choisirDates}</p>;
	}

	if (!results.data) {
		return (
			<div className="flex flex-col gap-6">
				<div className="grid gap-6 lg:grid-cols-5">
					<Skeleton className="h-60 rounded-xl lg:col-span-3" />
					<Skeleton className="h-60 rounded-xl lg:col-span-2" />
				</div>
				<Skeleton className="h-80 rounded-xl" />
			</div>
		);
	}

	const data = results.data;
	const currency = data.currency;
	const money = (cents: number) => formatMoney(cents, currency);
	const sums = totals(data.rows);

	return (
		<div className="flex flex-col gap-6">
			<div className="grid gap-6 lg:grid-cols-5">
				<NetCard
					className="lg:col-span-3"
					net={sums.net}
					collected={sums.collected}
					money={money}
				/>
				<UnpaidCard
					className="lg:col-span-2"
					unpaid={kpis.data?.unpaid}
					money={money}
				/>
			</div>
			<Cascade sums={sums} money={money} />
			<VehicleTable rows={data.rows} currency={currency} />
		</div>
	);
}

function NetCard({
	net,
	collected,
	money,
	className,
}: {
	net: number;
	collected: number;
	money: (cents: number) => string;
	className?: string;
}) {
	const negative = net < 0;
	return (
		<StrongCard tone={negative ? "quiet" : "primary"} className={className}>
			<StrongCardTag
				className={cn(negative && "bg-panel text-panel-foreground")}
			>
				{t.finance.ceQuIlVousReste}
			</StrongCardTag>
			<StrongCardFigure
				data-negative={negative || undefined}
				className="data-negative:text-destructive-text"
			>
				{money(net)}
			</StrongCardFigure>
			<StrongCardText>
				{negative
					? t.finance.resteNegatif
					: t.finance.resteTexte(money(collected))}
			</StrongCardText>
		</StrongCard>
	);
}

function UnpaidCard({
	unpaid,
	money,
	className,
}: {
	unpaid: RouterOutputs["dashboard"]["kpis"]["unpaid"] | undefined;
	money: (cents: number) => string;
	className?: string;
}) {
	const workspaceUrl = useWorkspaceUrl();
	if (!unpaid) return <Skeleton className={cn("h-60 rounded-xl", className)} />;

	return (
		<StrongCard tone="highlight" className={className}>
			<span className="font-medium">{t.finance.aEncaisser}</span>
			<StrongCardFigure className="md:text-figure">
				{money(unpaid.cents)}
			</StrongCardFigure>
			<StrongCardText>{t.finance.nonSoldes(unpaid.count)}</StrongCardText>
			{unpaid.contracts.length > 0 ? (
				<StrongCardActions>
					<DropdownMenu>
						<DropdownMenuTrigger asChild>
							<Button variant="inverse">
								{t.finance.voirLesContrats(unpaid.count)}
								<Icon icon={ChevronDown} data-icon="inline-end" />
							</Button>
						</DropdownMenuTrigger>
						<DropdownMenuContent align="start" className="w-72">
							{unpaid.contracts.map((contract) => (
								<DropdownMenuItem key={contract.id} asChild>
									<Link
										href={workspaceUrl(`/rental-contracts/${contract.id}`)}
										className="flex items-center justify-between gap-4"
									>
										<span className="min-w-0 truncate">{contract.name}</span>
										<span className="shrink-0 font-numeric">
											{money(contract.balanceCents)}
										</span>
									</Link>
								</DropdownMenuItem>
							))}
						</DropdownMenuContent>
					</DropdownMenu>
				</StrongCardActions>
			) : null}
		</StrongCard>
	);
}

function Cascade({
	sums,
	money,
}: {
	sums: ReturnType<typeof totals>;
	money: (cents: number) => string;
}) {
	const base = Math.max(sums.collected, 1);
	const width = (cents: number) =>
		`${Math.min(100, (Math.abs(cents) / base) * 100)}%`;
	let used = 0;
	const step = (cents: number) => {
		const start = Math.min(100, (used / base) * 100);
		used += cents;
		return { start: `${start}%`, size: width(cents) };
	};
	const upkeep = step(sums.upkeep);
	const other = step(sums.other);
	const financing = step(sums.financing);
	const share =
		sums.collected > 0
			? formatPercent(Math.max(0, sums.net) / sums.collected)
			: "—";

	return (
		<section
			aria-labelledby="finance-cascade"
			className="flex min-w-0 flex-col gap-2 rounded-xl bg-card p-4 md:p-6"
		>
			<h2 id="finance-cascade" className="pb-2 font-semibold text-xl leading-8">
				{t.finance.ouEstPasseLArgent}
			</h2>
			<ul className="flex flex-col">
				<CascadeRow
					label={t.finance.encaisse}
					help={t.finance.encaisseAide}
					amount={money(sums.collected)}
					bar={
						<CascadeBar
							tone="in"
							start="0%"
							size={sums.collected > 0 ? "100%" : "0%"}
						/>
					}
				/>
				<CascadeRow
					label={t.finance.entretienAssurances}
					amount={`− ${money(sums.upkeep)}`}
					bar={<CascadeBar tone="upkeep" {...upkeep} />}
				/>
				<CascadeRow
					label={t.finance.autresCharges}
					amount={`− ${money(sums.other)}`}
					bar={<CascadeBar tone="other" {...other} />}
				/>
				<CascadeRow
					label={t.finance.creditsLeasings}
					amount={`− ${money(sums.financing)}`}
					bar={<CascadeBar tone="financing" {...financing} />}
				/>
				<CascadeRow
					label={t.finance.reste}
					help={t.finance.resteAide(share)}
					amount={money(sums.net)}
					negative={sums.net < 0}
					strong
					bar={
						<CascadeBar
							tone="net"
							start="0%"
							size={sums.net > 0 ? width(sums.net) : "0%"}
						/>
					}
				/>
			</ul>
		</section>
	);
}

function CascadeRow({
	label,
	help,
	amount,
	bar,
	strong,
	negative,
}: {
	label: string;
	help?: string;
	amount: string;
	bar: ReactNode;
	strong?: boolean;
	negative?: boolean;
}) {
	return (
		<li className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2 border-border border-t py-4 lg:grid-cols-[minmax(0,14rem)_minmax(0,1fr)_minmax(0,12rem)]">
			<span className="flex min-w-0 flex-col">
				<span className="font-medium">{label}</span>
				{help ? (
					<span className="text-muted-foreground text-xs leading-4">
						{help}
					</span>
				) : null}
			</span>
			<span className="col-span-2 row-start-2 lg:col-span-1 lg:row-start-auto">
				{bar}
			</span>
			<span
				className={cn(
					"col-start-2 row-start-1 min-w-0 text-right font-numeric wrap-break-word lg:col-start-auto lg:row-start-auto",
					strong ? "font-semibold" : "font-medium",
					negative && "text-destructive-text",
				)}
			>
				{amount}
			</span>
		</li>
	);
}

function CascadeBar({
	tone,
	start,
	size,
}: {
	tone: "in" | "upkeep" | "other" | "financing" | "net";
	start: string;
	size: string;
}) {
	return (
		<span
			aria-hidden="true"
			className="relative block h-8 overflow-hidden rounded-full bg-muted"
		>
			<span
				data-tone={tone}
				style={{ left: start, width: size }}
				className="absolute inset-y-0 rounded-full data-[tone=financing]:bg-muted-foreground data-[tone=in]:bg-highlight data-[tone=net]:bg-primary data-[tone=other]:bg-chart-4 data-[tone=upkeep]:bg-chart-3"
			/>
		</span>
	);
}

function VehicleTable({ rows, currency }: { rows: Row[]; currency: string }) {
	const workspaceUrl = useWorkspaceUrl();
	const amount = (cents: number) =>
		new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 }).format(
			cents / 100,
		);
	const shown = [...rows]
		.filter((row) => row.revenueCents !== 0 || row.netCents !== 0)
		.sort((a, b) => b.netCents - a.netCents);
	const charges = (row: Row) => row.revenueCents - row.netCents;

	return (
		<section
			aria-labelledby="finance-vehicles"
			className="flex min-w-0 flex-col gap-2 overflow-hidden rounded-xl bg-card"
		>
			<h2
				id="finance-vehicles"
				className="px-4 pt-4 pb-2 font-semibold text-xl leading-8 md:px-6 md:pt-6"
			>
				{t.finance.parVehicule}
			</h2>
			{shown.length === 0 ? (
				<p className="px-4 pb-6 text-muted-foreground md:px-6">
					{t.finance.aucunVehicule}
				</p>
			) : (
				<table className="w-full table-fixed">
					<thead>
						<tr className="text-muted-foreground text-xs leading-4">
							<th
								scope="col"
								className="px-4 py-2 text-left font-medium md:px-6"
							>
								{t.finance.colonneVehicule}
							</th>
							<th
								scope="col"
								className="hidden w-32 px-4 py-2 text-right font-medium lg:table-cell"
							>
								{t.finance.encaisse}
							</th>
							<th
								scope="col"
								className="hidden w-32 px-4 py-2 text-right font-medium lg:table-cell"
							>
								{t.finance.charges}
							</th>
							<th
								scope="col"
								className="w-28 px-4 py-2 text-right font-medium md:w-40 md:px-6"
							>
								{t.finance.resteUnite(unitOf(currency))}
							</th>
						</tr>
					</thead>
					<tbody>
						{shown.map((row) => (
							<tr key={row.vehicleId} className="border-border border-t">
								<td className="px-4 py-2 md:px-6">
									<Link
										href={workspaceUrl(`/vehicles/${row.vehicleId}`)}
										className="flex min-w-0 items-center gap-4 rounded-lg outline-hidden focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-ring focus-visible:outline-offset-2"
									>
										<VehicleImage
											vehicle={row.visual}
											name={row.name}
											decorative
											size="thumb"
										/>
										<span className="flex min-w-0 flex-col">
											<span className="truncate font-medium">{row.name}</span>
											<span className="truncate font-numeric text-muted-foreground text-xs leading-4">
												{row.plateNumber}
											</span>
										</span>
									</Link>
								</td>
								<td className="hidden px-4 py-2 text-right font-numeric lg:table-cell">
									{amount(row.revenueCents)}
								</td>
								<td className="hidden px-4 py-2 text-right font-numeric lg:table-cell">
									{amount(charges(row))}
								</td>
								<td
									className={cn(
										"px-4 py-2 text-right font-numeric font-semibold md:px-6",
										row.netCents < 0 && "text-destructive-text",
									)}
								>
									{amount(row.netCents)}
								</td>
							</tr>
						))}
					</tbody>
				</table>
			)}
		</section>
	);
}

export function FinanceAnalyses({ children }: { children: ReactNode }) {
	const [open, setOpen] = useState(false);
	return (
		<Collapsible
			open={open}
			onOpenChange={setOpen}
			className="flex flex-col gap-6"
		>
			<div className="flex flex-wrap items-center justify-between gap-4 rounded-xl bg-card p-4 md:p-6">
				<div className="flex min-w-0 flex-col gap-1">
					<h2 className="font-semibold text-xl leading-8">
						{t.finance.analyses}
					</h2>
					<p className="text-muted-foreground">{t.finance.analysesAide}</p>
				</div>
				<CollapsibleTrigger asChild>
					<Button variant="outline">
						{open ? t.finance.masquerAnalyses : t.finance.afficherAnalyses}
						<Icon
							icon={ChevronDown}
							data-icon="inline-end"
							className={cn(
								"transition-transform duration-150",
								open && "rotate-180",
							)}
						/>
					</Button>
				</CollapsibleTrigger>
			</div>
			<CollapsibleContent className="flex flex-col gap-8">
				{children}
			</CollapsibleContent>
		</Collapsible>
	);
}
