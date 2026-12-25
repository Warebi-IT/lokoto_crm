"use client";

import { VehicleImage } from "@crm/ui/components/vehicle-image";
import { cn } from "@crm/ui/lib/utils";
import { cva } from "class-variance-authority";
import type * as React from "react";

const NOTE_TONE = {
	muted: "text-muted-foreground",
	error: "text-status-error",
	warning: "text-status-warning",
	info: "text-status-info",
	success: "text-primary-text",
} as const;

export type ParkSpotTone = keyof typeof NOTE_TONE;

const parkSpotVariants = cva(
	"flex min-w-0 flex-col items-center gap-1 rounded-xl p-2 text-center outline-hidden transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-ring focus-visible:outline-offset-2 md:gap-2 md:p-4",
	{
		variants: {
			absent: {
				false: "bg-card hover:bg-card/80",
				true: "bg-transparent ring-1 ring-foreground/16 ring-inset hover:bg-card/40",
			},
		},
		defaultVariants: { absent: false },
	},
);

type ParkSpotVehicle = React.ComponentProps<typeof VehicleImage>["vehicle"];

function ParkSpot({
	vehicle,
	name,
	note,
	shortNote,
	tone = "muted",
	absent = false,
	className,
	...props
}: Omit<React.ComponentProps<"button">, "children"> & {
	vehicle: ParkSpotVehicle;
	name: string;
	note: React.ReactNode;
	shortNote?: React.ReactNode;
	tone?: ParkSpotTone;
	absent?: boolean;
}) {
	return (
		<button
			type="button"
			data-slot="park-spot"
			data-absent={absent || undefined}
			className={cn(parkSpotVariants({ absent }), className)}
			{...props}
		>
			<VehicleImage
				vehicle={vehicle}
				name={name}
				absent={absent}
				size="bare"
				sizes="160px"
			/>
			<span className="sr-only w-full min-w-0 truncate font-medium text-sm leading-6 md:not-sr-only md:block md:overflow-hidden md:text-ellipsis md:whitespace-nowrap">
				{name}
			</span>
			<span
				className={cn(
					"w-full min-w-0 truncate text-xs leading-4",
					NOTE_TONE[tone],
					shortNote !== undefined && "hidden md:block",
				)}
			>
				{note}
			</span>
			{shortNote !== undefined ? (
				<span
					className={cn(
						"w-full min-w-0 truncate text-xs leading-4 md:hidden",
						NOTE_TONE[tone],
					)}
				>
					{shortNote}
				</span>
			) : null}
		</button>
	);
}

function ParkGrid({ className, ...props }: React.ComponentProps<"div">) {
	return (
		<div
			data-slot="park-grid"
			className={cn(
				"grid grid-cols-4 gap-2 md:grid-cols-4 md:gap-4 lg:grid-cols-6",
				className,
			)}
			{...props}
		/>
	);
}

export { ParkGrid, ParkSpot };
