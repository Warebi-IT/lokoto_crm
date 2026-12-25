import CheckmarkFilled from "@carbon/icons-react/es/CheckmarkFilled";
import CircleDash from "@carbon/icons-react/es/CircleDash";
import RadioButtonChecked from "@carbon/icons-react/es/RadioButtonChecked";
import WarningFilled from "@carbon/icons-react/es/WarningFilled";
import { cn } from "@crm/ui/lib/utils";
import type * as React from "react";

type StepState = "done" | "current" | "blocked" | "todo";

const STATE_ICON = {
	done: CheckmarkFilled,
	current: RadioButtonChecked,
	blocked: WarningFilled,
	todo: CircleDash,
} as const;

const STATE_COLOR: Record<StepState, string> = {
	done: "text-status-success",
	current: "text-primary-text",
	blocked: "text-status-error",
	todo: "text-muted-foreground",
};

function Steps({ className, ...props }: React.ComponentProps<"ol">) {
	return (
		<ol
			data-slot="steps"
			className={cn("flex flex-col gap-1", className)}
			{...props}
		/>
	);
}

function Step({
	state,
	index,
	label,
	note,
	stateLabel,
	onSelect,
	className,
}: {
	state: StepState;
	index: number;
	label: React.ReactNode;
	note?: React.ReactNode;
	stateLabel: string;
	onSelect?: () => void;
	className?: string;
}) {
	const StateIcon = STATE_ICON[state];
	const content = (
		<>
			<StateIcon
				aria-hidden="true"
				className={cn("mt-1 size-4 shrink-0", STATE_COLOR[state])}
			/>
			<span className="flex min-w-0 flex-col gap-1 text-left">
				<span
					className={cn(
						"text-sm leading-6",
						state === "current" ? "font-semibold" : "font-medium",
					)}
				>
					<span className="font-numeric">{index}</span> {label}
					<span className="sr-only">, {stateLabel}</span>
				</span>
				{note ? (
					<span
						className={cn(
							"text-xs leading-4",
							state === "blocked"
								? "text-status-error"
								: "text-muted-foreground",
						)}
					>
						{note}
					</span>
				) : null}
			</span>
		</>
	);

	return (
		<li
			data-slot="step"
			data-state={state}
			aria-current={state === "current" ? "step" : undefined}
			className={className}
		>
			{onSelect ? (
				<button
					type="button"
					onClick={onSelect}
					className={cn(
						"flex min-h-12 w-full items-start gap-2 rounded-md px-2 py-2 outline-hidden transition-colors duration-150 hover:bg-muted focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-ring focus-visible:outline-offset-2",
						state === "current" && "bg-muted",
					)}
				>
					{content}
				</button>
			) : (
				<div className="flex min-h-12 items-start gap-2 px-2 py-2">{content}</div>
			)}
		</li>
	);
}

export type { StepState };
export { Step, Steps };
