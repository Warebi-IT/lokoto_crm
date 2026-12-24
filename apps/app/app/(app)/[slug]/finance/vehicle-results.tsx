"use client";

import { Button } from "@crm/ui/components/button";
import { DashboardSection } from "@crm/ui/components/dashboard";
import { SimpleTableRow } from "@crm/ui/components/simple-table";
import { TableCell } from "@crm/ui/components/table";
import { formatMoney } from "@crm/ui/lib/format";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { useOpenRecord } from "@/components/crm/record-sheet/record-stack";
import { PeriodPicker, usePeriod } from "@/components/period-picker";
import { TableCard } from "@/components/table-card";
import { downloadText } from "@/lib/download";
import { t } from "@/lib/i18n";
import { useTRPC } from "@/lib/trpc/client";

const CELL = "px-3 py-2.5 text-right tabular-nums";

const AMOUNTS = [
	["revenueCents", t.indicators.revenus],
	["maintenanceCents", t.indicators.maintenance],
	["insuranceCents", t.indicators.assurance],
	["taxCents", t.indicators.taxes],
	["resultCents", t.indicators.resultat],
	["netCents", t.indicators.net],
] as const;

export function VehicleResults() {
	const trpc = useTRPC();
	const queryClient = useQueryClient();
	const openRecord = useOpenRecord();
	const { input, ready } = usePeriod();
	const [exporting, setExporting] = useState(false);
	const query = useQuery({
		...trpc.profitability.byPeriod.queryOptions(input),
		enabled: ready,
		placeholderData: (previous) => previous,
	});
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
	const data = query.data;
	const rows = data?.rows ?? [];

	return (
		<DashboardSection
			title={t.indicators.rentabilite}
			description={t.indicators.rentabiliteAide}
			action={
				<div className="flex flex-wrap items-center gap-2">
					<PeriodPicker />
					<Button
						variant="outline"
						size="sm"
						disabled={!ready || exporting}
						onClick={() => {
							setExporting(true);
							download.mutate();
						}}
					>
						{t.indicators.exporter}
					</Button>
				</div>
			}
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
							<TableCell className="truncate px-3 py-2.5 font-medium">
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
