"use client";

import {
	VehicleIllustration,
	vehicleDrawing,
	vehicleShade,
} from "@crm/ui/components/vehicle-illustration";
import { cn } from "@crm/ui/lib/utils";
import { cva, type VariantProps } from "class-variance-authority";
import Image from "next/image";
import { type ReactNode, useState } from "react";

const vehicleImageVariants = cva(
	"relative flex shrink-0 items-center justify-center overflow-hidden bg-panel",
	{
		variants: {
			size: {
				thumb: "aspect-3/2 w-16 rounded-lg px-1",
				row: "aspect-3/2 w-22 rounded-lg px-2",
				tile: "aspect-3/2 w-full rounded-lg px-4",
				hero: "aspect-2/1 w-full rounded-lg px-6",
				bare: "aspect-2/1 w-full rounded-lg bg-transparent has-[img]:bg-panel",
			},
		},
		defaultVariants: { size: "tile" },
	},
);

type VehicleLike = {
	photoUrls?: readonly string[] | null;
	marketCategory?: string | null;
	type?: string | null;
	color?: string | null;
};

function VehicleImage({
	vehicle,
	name,
	absent = false,
	decorative = true,
	priority = false,
	sizes,
	badge,
	size,
	className,
}: VariantProps<typeof vehicleImageVariants> & {
	vehicle: VehicleLike;
	name: string;
	absent?: boolean;
	decorative?: boolean;
	priority?: boolean;
	sizes?: string;
	badge?: ReactNode;
	className?: string;
}) {
	const [broken, setBroken] = useState(false);
	const photo = absent ? undefined : vehicle.photoUrls?.[0];
	const showPhoto = Boolean(photo) && !broken;

	return (
		<div
			data-slot="vehicle-image"
			className={cn(vehicleImageVariants({ size }), className)}
		>
			{showPhoto && photo ? (
				<Image
					src={photo}
					alt={decorative ? "" : name}
					fill
					sizes={sizes ?? "(min-width: 1280px) 33vw, (min-width: 768px) 50vw, 100vw"}
					priority={priority}
					loading={priority ? undefined : "lazy"}
					className="object-cover"
					onError={() => setBroken(true)}
				/>
			) : (
				<VehicleIllustration
					drawing={vehicleDrawing(vehicle.marketCategory, vehicle.type)}
					shade={vehicleShade(vehicle.color)}
					absent={absent}
					label={decorative ? undefined : name}
				/>
			)}
			{badge ? (
				<div className="absolute top-2 left-2 flex">{badge}</div>
			) : null}
		</div>
	);
}

export { VehicleImage, vehicleImageVariants };
