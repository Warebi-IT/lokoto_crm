"use client";

import { cn } from "@crm/ui/lib/utils";


export type CountTab = {
	value: string;
	label: string;
	count: number;
	tone?: "warning" | "error";
};

function CountTabs({
	tabs,
	value,
	onValueChange,
	label,
	className,
}: {
	tabs: CountTab[];
	value: string;
	onValueChange: (value: string) => void;
	label: string;
	className?: string;
}) {
	return (
		<div
			role="group"
			aria-label={label}
			data-slot="count-tabs"
			className={cn(
				"-mx-4 flex gap-2 overflow-x-auto px-4 md:-mx-8 md:px-8 lg:mx-0 lg:grid lg:auto-cols-fr lg:grid-flow-col lg:gap-4 lg:overflow-visible lg:px-0",
				className,
			)}
		>
			{tabs.map((tab) => {
				const active = tab.value === value;
				return (
					<button
						key={tab.value}
						type="button"
						aria-pressed={active}
						onClick={() => onValueChange(tab.value)}
						className={cn(
							"flex min-w-28 shrink-0 flex-col items-start gap-1 rounded-xl bg-card p-4 text-left outline-hidden transition-colors duration-150 hover:bg-card/80 focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-ring focus-visible:outline-offset-2",
							active && "bg-ink text-ink-foreground hover:bg-ink",
						)}
					>
						<span
							data-tone={active ? undefined : tab.tone}
							className="font-numeric font-semibold text-figure data-[tone=error]:text-status-error data-[tone=warning]:text-status-warning"
						>
							{tab.count}
						</span>
						<span className="truncate font-medium text-sm leading-6">
							{tab.label}
						</span>
					</button>
				);
			})}
		</div>
	);
}

export { CountTabs };
