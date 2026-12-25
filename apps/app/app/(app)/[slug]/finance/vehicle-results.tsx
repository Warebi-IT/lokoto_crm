"use client";

import { Button } from "@crm/ui/components/button";
import { DashboardSection, StatGroup } from "@crm/ui/components/dashboard";
import { SimpleTableRow } from "@crm/ui/components/simple-table";
import { StatCard } from "@crm/ui/components/stat-card";
import { TableCell } from "@crm/ui/components/table";
import { formatDay, formatMoney } from "@crm/ui/lib/format";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { useOpenRecord } from "@/components/crm/record-sheet/record-stack";
import { PeriodPicker, usePeriod } from "@/components/period-picker";
import { TableCard } from "@/components/table-card";
import { downloadText } from "@/lib/download";
import { t } from "@/lib/i18n";
import { useTRPC } from "@/lib/trpc/client";

const CELL = "px-4 py-2 text-right font-numeric";

const AMOUNTS = [
	["revenueCents", t.indicators.revenus],
	["maintenanceCents", t.indicators.maintenance],
	["insuranceCents", t.indicators.assurance],
	["taxCents", t.indicators.taxes],
	["resultCents", t.indicators.resultat],
	["netCents", t.indicators.net],
] as const;

function usePeriodResults() {
	const trpc = useTRPC();
	const { input, ready } = usePeriod();
	const query = useQuery({
		...trpc.profitability.byPeriod.queryOptions(input),
		enabled: ready,
		placeholderData: (previous) => previous,
	});
	return { input, ready, query };
}

export function FinancePeriodBar() {
	const trpc = useTRPC();
	const queryClient = useQueryClient();
	const { input, ready } = usePeriodResults();
	const [exporting, setExporting] = useState(false);
	const download = useMutation({
		mutationFn: () =>
			queryClient.fetchQuery({
				...trpc.profitability.exportCsv.queryOptions(input),
				staleTime: 0,
			}),
		onSuccess: (file) => downloadText(file.fileName, file.content),
		onError: (error) => toast.error(error.message),
		onSettled: () => setExporting(false),
	});

	return (
		<div className="flex flex-wrap items-center justify-between gap-4">
			<PeriodPicker />
			<Button
				variant="outline"
				disabled={!ready || exporting}
				onClick={() => {
					setExporting(true);
					download.mutate();
				}}
			>
				{t.indicators.exporter}
			</Button>
		</div>
	);
}

export function PeriodFigures() {
	const { ready, query } = usePeriodResults();
	const data = query.data;

	if (!ready) {
		return (
			<p className="text-muted-foreground text-sm">
				{t.indicators.choisirDates}
			</p>
		);
	}

	const rows = data?.rows ?? [];
	const currency = data?.currency ?? "XOF";
	const sum = (key: (typeof AMOUNTS)[number][0]) =>
		rows.reduce((total, row) => total + row[key], 0);
	const period = data
		? t.finance.periodeDu(
				formatDay(data.period.from),
				formatDay(data.period.to),
			)
		: undefined;
	const money = (cents: number) => (data ? formatMoney(cents, currency) : "—");

	return (
		<DashboardSection
			title={t.finance.surLaPeriode}
			description={period ?? t.finance.periodeAide}
		>
			<StatGroup>
				<StatCard
					label={t.finance.revenusPeriode}
					value={money(sum("revenueCents"))}
					description={period}
				/>
				<StatCard
					label={t.finance.chargesPeriode}
					value={money(
						sum("maintenanceCents") + sum("insuranceCents") + sum("taxCents"),
					)}
					description={period}
				/>
				<StatCard
					label={t.finance.resultatPeriode}
					value={money(sum("resultCents"))}
					description={period}
				/>
				<StatCard
					label={t.finance.resultatNetPeriode}
					value={money(sum("netCents"))}
					description={period}
				/>
			</StatGroup>
		</DashboardSection>
	);
}

export function VehicleResults() {
	const openRecord = useOpenRecord();
	const { ready, query } = usePeriodResults();
	const data = query.data;
	const rows = data?.rows ?? [];

	return (
		<DashboardSection
			title={t.indicators.rentabilite}
			description={t.indicators.rentabiliteAide}
		>
			{ready ? (
				<TableCard
					title={t.indicators.rentabilite}
					empty={t.indicators.aucunVehicule}
					isEmpty={rows.length === 0}
					columns={[
						{ id: "vehicle", header: t.indicators.vehicule },
						...AMOUNTS.map(([id, header]) => ({
							id,
							header,
							align: "right" as const,
						})),
					]}
				>
					{rows.map((row) => (
						<SimpleTableRow
							key={row.vehicleId}
							clickable
							onClick={() => openRecord({ kind: "vehicle", id: row.vehicleId })}
						>
							<TableCell className="truncate px-4 py-2 font-medium">
								{row.name}
								<span className="text-muted-foreground">
									{" "}
									· {row.plateNumber}
								</span>
							</TableCell>
							{AMOUNTS.map(([id]) => (
								<TableCell key={id} className={CELL}>
									{formatMoney(row[id], data?.currency ?? "XOF")}
								</TableCell>
							))}
						</SimpleTableRow>
					))}
				</TableCard>
			) : (
				<p className="text-muted-foreground text-sm">
					{t.indicators.choisirDates}
				</p>
			)}
		</DashboardSection>
	);
}
