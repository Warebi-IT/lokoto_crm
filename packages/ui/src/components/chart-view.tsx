"use client";

import { ChartCard } from "@crm/ui/components/dashboard";
import {
	ToggleGroup,
	ToggleGroupItem,
} from "@crm/ui/components/toggle-group";
import type * as React from "react";
import { useState } from "react";

type ChartViewMode = "chart" | "table";

function ChartViewCard({
	title,
	description,
	chart,
	table,
	labels,
	className,
}: {
	title: React.ReactNode;
	description?: React.ReactNode;
	chart: React.ReactNode;
	table: React.ReactNode;
	labels: { chart: string; table: string; group: string };
	className?: string;
}) {
	const [mode, setMode] = useState<ChartViewMode>("chart");

	return (
		<ChartCard
			className={className}
			title={title}
			description={description}
			action={
				<ToggleGroup
					type="single"
					variant="outline"
					size="sm"
					spacing={0}
					value={mode}
					aria-label={labels.group}
					onValueChange={(next) => {
						if (next === "chart" || next === "table") setMode(next);
					}}
				>
					<ToggleGroupItem value="chart">{labels.chart}</ToggleGroupItem>
					<ToggleGroupItem value="table">{labels.table}</ToggleGroupItem>
				</ToggleGroup>
			}
		>
			{mode === "chart" ? chart : <div className="border-t">{table}</div>}
		</ChartCard>
	);
}

export { ChartViewCard };
