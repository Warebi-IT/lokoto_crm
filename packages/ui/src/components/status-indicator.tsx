import CheckmarkFilled from "@carbon/icons-react/es/CheckmarkFilled";
import CircleDash from "@carbon/icons-react/es/CircleDash";
import ErrorFilled from "@carbon/icons-react/es/ErrorFilled";
import Information from "@carbon/icons-react/es/Information";
import Scales from "@carbon/icons-react/es/Scales";
import WarningAlt from "@carbon/icons-react/es/WarningAlt";
import type { CarbonIcon } from "@crm/ui/components/icon";
import { Spinner } from "@crm/ui/components/spinner";
import { cn } from "@crm/ui/lib/utils";
import type * as React from "react";

export type StatusTone =
	| "neutral"
	| "primary"
	| "info"
	| "success"
	| "warning"
	| "error"
	| "dispute";

export type StatusSize = "default" | "sm";

const TONE_CLASS: Record<StatusTone, string> = {
	neutral: "bg-status-neutral-surface text-status-neutral",
	primary: "bg-status-success-surface text-status-success",
	info: "bg-status-info-surface text-status-info",
	success: "bg-status-success-surface text-status-success",
	warning: "bg-status-warning-surface text-status-warning",
	error: "bg-status-error-surface text-status-error",
	dispute: "bg-status-dispute-surface text-status-dispute",
};

const TONE_ICON: Record<StatusTone, CarbonIcon> = {
	neutral: CircleDash,
	primary: CheckmarkFilled,
	info: Information,
	success: CheckmarkFilled,
	warning: WarningAlt,
	error: ErrorFilled,
	dispute: Scales,
};

const TONE_COLOR: Record<StatusTone, string> = {
	neutral: "var(--color-status-neutral)",
	primary: "var(--color-status-success)",
	info: "var(--color-status-info)",
	success: "var(--color-status-success)",
	warning: "var(--color-status-warning)",
	error: "var(--color-status-error)",
	dispute: "var(--color-status-dispute)",
};

function IndicatorDot({
	tone = "neutral",
	color,
	className,
	style,
	...props
}: React.ComponentProps<"span"> & {
	tone?: StatusTone;
	color?: string;
}) {
	return (
		<span
			data-slot="indicator-dot"
			data-tone={tone}
			className={cn("inline-block size-2 shrink-0 rounded-full", className)}
			style={{ backgroundColor: color ?? TONE_COLOR[tone], ...style }}
			{...props}
		/>
	);
}

function StatusIndicator({
	tone = "neutral",
	icon,
	label,
	busy = false,
	size = "default",
	wrap = false,
	className,
	...props
}: Omit<React.ComponentProps<"span">, "color"> & {
	tone?: StatusTone;
	icon?: CarbonIcon;
	label: React.ReactNode;
	busy?: boolean;
	size?: StatusSize;
	wrap?: boolean;
}) {
	const Glyph = icon ?? TONE_ICON[tone];

	return (
		<span
			data-slot="status-indicator"
			data-tone={tone}
			data-size={size}
			className={cn(
				"inline-flex h-6 min-w-0 max-w-full items-center gap-1 rounded-full pr-2 pl-1 font-medium text-xs leading-4",
				wrap && "h-auto min-h-6 rounded-lg py-1",
				TONE_CLASS[tone],
				className,
			)}
			{...props}
		>
			{busy ? (
				<Spinner className="size-4 shrink-0" />
			) : (
				<Glyph aria-hidden="true" className="size-4 shrink-0" />
			)}
			<span className={wrap ? "min-w-0" : "truncate"}>{label}</span>
		</span>
	);
}

export { IndicatorDot, StatusIndicator, TONE_COLOR };
