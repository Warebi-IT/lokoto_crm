"use client";

import {
	type VehicleDrawing,
	VehicleIllustration,
} from "@crm/ui/components/vehicle-illustration";
import { cn } from "@crm/ui/lib/utils";

export type VehicleTypeChip = {
	value: string;
	label: string;
	count: number;
	drawing?: VehicleDrawing;
};

function VehicleTypeChips({
	chips,
	value,
	onValueChange,
	label,
	className,
}: {
	chips: VehicleTypeChip[];
	value: string;
	onValueChange: (value: string) => void;
	label: string;
	className?: string;
}) {
	return (
		<div
			role="group"
			aria-label={label}
			data-slot="vehicle-type-chips"
			className={cn(
				"-mx-4 flex gap-2 overflow-x-auto px-4 md:mx-0 md:flex-wrap md:overflow-visible md:px-0",
				className,
			)}
		>
			{chips.map((chip) => {
				const active = chip.value === value;
				return (
					<button
						key={chip.value}
						type="button"
						aria-pressed={active}
						onClick={() => onValueChange(chip.value)}
						className={cn(
							"flex h-14 shrink-0 items-center gap-2 rounded-full bg-card px-4 font-medium text-sm outline-hidden transition-colors duration-150 hover:bg-card/80 focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-ring focus-visible:outline-offset-2",
							active && "bg-ink text-ink-foreground hover:bg-ink",
						)}
					>
						{chip.drawing ? (
							<span aria-hidden="true" className="w-12">
								<VehicleIllustration drawing={chip.drawing} shade="green" />
							</span>
						) : null}
						<span>{chip.label}</span>
						<span className="font-numeric opacity-70">{chip.count}</span>
					</button>
				);
			})}
		</div>
	);
}

export { VehicleTypeChips };
