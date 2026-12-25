"use client";

import { Input } from "@crm/ui/components/input";
import { ToggleGroup, ToggleGroupItem } from "@crm/ui/components/toggle-group";
import { useQueryStates } from "nuqs";
import { t } from "@/lib/i18n";
import { PERIODS, type PeriodPreset, periodParsers } from "@/lib/period-params";

function isPreset(value: string): value is PeriodPreset {
	return (PERIODS as readonly string[]).includes(value);
}

export function usePeriod() {
	const [{ period, from, to }] = useQueryStates(periodParsers);
	const custom = period === "custom";

	return {
		ready: !custom || (from !== "" && to !== "" && from <= to),
		input: custom ? { period, from, to } : { period },
	};
}

export function PeriodPicker() {
	const [{ period, from, to }, setPeriod] = useQueryStates(periodParsers);

	return (
		<div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">
			<ToggleGroup
				type="single"
				variant="segmented"
				size="segment"
				spacing={1}
				value={period}
				onValueChange={(next) => {
					if (isPreset(next)) void setPeriod({ period: next });
				}}
				aria-label={t.indicators.periode}
			>
				{PERIODS.map((value) => (
					<ToggleGroupItem key={value} value={value}>
						{t.indicators.periodes[value]}
					</ToggleGroupItem>
				))}
			</ToggleGroup>
			{period === "custom" ? (
				<div className="flex items-center gap-2">
					<Input
						type="date"
						aria-label={t.indicators.du}
						value={from}
						onChange={(event) => void setPeriod({ from: event.target.value })}
					/>
					<Input
						type="date"
						aria-label={t.indicators.au}
						value={to}
						onChange={(event) => void setPeriod({ to: event.target.value })}
					/>
				</div>
			) : null}
		</div>
	);
}
