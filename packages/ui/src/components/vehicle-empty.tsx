import {
	type VehicleDrawing,
	VehicleIllustration,
} from "@crm/ui/components/vehicle-illustration";
import { cn } from "@crm/ui/lib/utils";
import type { ReactNode } from "react";

function VehicleEmpty({
	title,
	description,
	action,
	drawing = "sedan",
	className,
}: {
	title: ReactNode;
	description?: ReactNode;
	action?: ReactNode;
	drawing?: VehicleDrawing;
	className?: string;
}) {
	return (
		<div
			data-slot="vehicle-empty"
			className={cn(
				"flex w-full flex-col items-center gap-4 px-4 py-8 text-center",
				className,
			)}
		>
			<span aria-hidden="true" className="w-40">
				<VehicleIllustration drawing={drawing} absent />
			</span>
			<div className="flex max-w-md flex-col gap-1">
				<p className="font-semibold text-base text-foreground leading-6">
					{title}
				</p>
				{description ? (
					<p className="text-muted-foreground">{description}</p>
				) : null}
			</div>
			{action ? <div className="flex justify-center">{action}</div> : null}
		</div>
	);
}

export { VehicleEmpty };
