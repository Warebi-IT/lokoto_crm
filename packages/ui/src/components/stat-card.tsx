import { cn } from "@crm/ui/lib/utils";
import type * as React from "react";

type TrendDirection = "up" | "down" | "neutral";

type StatDelta = {
	value: string;
	direction?: TrendDirection;
	label?: string;
};

const TREND_COLOR: Record<TrendDirection, string> = {
	up: "text-success",
	down: "text-destructive-text",
	neutral: "text-muted-foreground",
};

const TREND_GLYPH: Record<TrendDirection, string> = {
	up: "↑",
	down: "↓",
	neutral: "→",
};

function inferDirection(value: string): TrendDirection {
	if (value.trim().startsWith("-")) return "down";
	if (value.trim().startsWith("+")) return "up";
	return "neutral";
}

function StatDeltaText({
	delta,
	className,
}: {
	delta: StatDelta;
	className?: string;
}) {
	const direction = delta.direction ?? inferDirection(delta.value);
	return (
		<span className={cn("inline-flex items-baseline gap-2", className)}>
			<span
				className={cn(
					"inline-flex items-baseline gap-1 font-medium text-xs font-numeric",
					TREND_COLOR[direction],
				)}
			>
				{direction !== "neutral" ? (
					<span aria-hidden>{TREND_GLYPH[direction]}</span>
				) : null}
				{delta.value}
			</span>
			{delta.label ? (
				<span className="text-muted-foreground text-xs">{delta.label}</span>
			) : null}
		</span>
	);
}

function StatCard({
	label,
	value,
	delta,
	description,
	icon,
	className,
	children,
	...props
}: Omit<React.ComponentProps<"div">, "title"> & {
	label?: React.ReactNode;
	value: React.ReactNode;
	delta?: StatDelta;
	description?: React.ReactNode;
	icon?: React.ReactNode;
}) {
	return (
		<div
			data-slot="stat-card"
			className={cn("flex flex-col gap-2 p-4 md:p-6", className)}
			{...props}
		>
			{label != null || icon ? (
				<div className="flex items-center gap-2">
					{icon ? (
						<span
							data-slot="stat-card-icon"
							className="flex size-8 shrink-0 items-center justify-center rounded-full bg-muted text-primary-text [&_svg]:size-4"
						>
							{icon}
						</span>
					) : null}
					{label != null ? (
						<span className="truncate text-sm font-medium text-muted-foreground">
							{label}
						</span>
					) : null}
				</div>
			) : null}
			<div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
				<span className="font-numeric font-semibold text-display">
					{value}
				</span>
				{delta ? <StatDeltaText delta={delta} /> : null}
			</div>
			{description ? (
				<p className="text-pretty text-muted-foreground text-xs">
					{description}
				</p>
			) : null}
			{children}
		</div>
	);
}

export type { StatDelta, TrendDirection };
export { StatCard, StatDeltaText };
