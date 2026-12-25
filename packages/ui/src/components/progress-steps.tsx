import Checkmark from "@carbon/icons-react/es/Checkmark";
import Time from "@carbon/icons-react/es/Time";
import { cn } from "@crm/ui/lib/utils";
import type * as React from "react";

export type ProgressStepState = "done" | "current" | "upcoming";

export type ProgressStep = {
	key: string;
	label: string;
	note?: React.ReactNode;
	state: ProgressStepState;
	icon?: React.ComponentType<{ className?: string }>;
};

function ProgressSteps({
	steps,
	label,
	doneLabel,
	className,
}: {
	steps: ProgressStep[];
	label: string;
	doneLabel: string;
	className?: string;
}) {
	return (
		<ol
			aria-label={label}
			data-slot="progress-steps"
			className={cn("grid grid-cols-5 gap-2 md:gap-4", className)}
		>
			{steps.map((step) => {
				const Icon =
					step.state === "done" ? Checkmark : step.state === "current" ? (step.icon ?? Time) : Time;
				return (
					<li
						key={step.key}
						aria-current={step.state === "current" ? "step" : undefined}
						className="flex min-w-0 flex-col gap-2"
					>
						<span
							aria-hidden="true"
							className="h-2 rounded-full bg-panel data-[state=current]:bg-ink data-[state=done]:bg-primary md:hidden"
							data-state={step.state}
						/>
						<span
							aria-hidden="true"
							data-state={step.state}
							className="hidden size-8 items-center justify-center rounded-full bg-panel text-muted-foreground data-[state=current]:bg-ink data-[state=done]:bg-primary data-[state=current]:text-ink-foreground data-[state=done]:text-primary-foreground md:flex"
						>
							<Icon className="size-4" />
						</span>
						<span className="flex min-w-0 flex-col">
							<span
								className={cn(
									"truncate text-xs leading-4 md:text-sm md:leading-6",
									step.state === "current" && "font-semibold",
									step.state === "upcoming" && "text-muted-foreground",
								)}
							>
								{step.label}
								{step.state === "done" ? (
									<span className="sr-only">, {doneLabel}</span>
								) : null}
							</span>
							{step.note ? (
								<span className="hidden truncate text-muted-foreground text-xs leading-4 md:block">
									{step.note}
								</span>
							) : null}
						</span>
					</li>
				);
			})}
		</ol>
	);
}

export { ProgressSteps };
