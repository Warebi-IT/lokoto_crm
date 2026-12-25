import Car from "@carbon/icons-react/es/Car";
import { Icon } from "@crm/ui/components/icon";
import { formatMoney } from "@crm/ui/lib/format";
import Image from "next/image";
import Link from "next/link";
import { t } from "@/lib/i18n";
import { isOptimizedImage } from "@/lib/image-host";
import type { RouterOutputs } from "@/lib/trpc/types";

export type CatalogueVehicle =
	RouterOutputs["publicBooking"]["agency"]["vehicles"][number];

export const CARD_SIZES =
	"(min-width: 1152px) 368px, (min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw";

export function vehicleName(vehicle: { make: string; model: string }) {
	return `${vehicle.make} ${vehicle.model}`;
}

export function vehicleDetails(vehicle: CatalogueVehicle): string {
	return [
		vehicle.category,
		vehicle.seats ? t.publicPage.places(vehicle.seats) : null,
		vehicle.year,
	]
		.filter(Boolean)
		.join(" · ");
}

export function depositLabel(vehicle: CatalogueVehicle): string {
	if (vehicle.depositCents === null) return t.publicPage.cautionAVoir;
	if (vehicle.depositCents === 0) return t.publicPage.sansCaution;
	return t.publicPage.caution(
		formatMoney(vehicle.depositCents, vehicle.depositCurrency),
	);
}

export function VehiclePhoto({
	src,
	alt,
	sizes,
	priority = false,
}: {
	src: string | undefined;
	alt: string;
	sizes: string;
	priority?: boolean;
}) {
	return (
		<div className="relative flex aspect-3/2 w-full items-center justify-center overflow-hidden rounded-lg bg-muted text-muted-foreground">
			{src ? (
				<Image
					src={src}
					alt={alt}
					fill
					sizes={sizes}
					priority={priority}
					loading={priority ? undefined : "lazy"}
					unoptimized={!isOptimizedImage(src)}
					className="object-cover"
				/>
			) : (
				<span className="flex flex-col items-center gap-2 text-sm">
					<Icon icon={Car} className="size-12" aria-hidden="true" />
					{t.publicPage.sansPhoto}
				</span>
			)}
		</div>
	);
}

export function VehicleCard({
	vehicle,
	href,
	days,
	priority = false,
}: {
	vehicle: CatalogueVehicle;
	href: string;
	days: number;
	priority?: boolean;
}) {
	const money = (cents: number) => formatMoney(cents, vehicle.currency);
	const name = vehicleName(vehicle);
	const total = days > 0 ? vehicle.estimateCents : null;

	return (
		<article className="relative flex h-full flex-col gap-4 rounded-xl border bg-card p-4 transition-colors duration-150 focus-within:outline-2 focus-within:outline-ring focus-within:outline-offset-2 hover:bg-muted">
			<VehiclePhoto
				src={vehicle.photoUrls[0]}
				alt={name}
				sizes={CARD_SIZES}
				priority={priority}
			/>
			<div className="flex flex-1 flex-col gap-1">
				<h3 className="font-semibold text-base leading-6">
					<Link
						href={href}
						className="outline-none after:absolute after:inset-0 after:rounded-xl"
					>
						{name}
					</Link>
				</h3>
				<p className="text-muted-foreground text-sm">
					{vehicleDetails(vehicle)}
				</p>
			</div>
			<div className="flex flex-col gap-1">
				{total === null ? (
					<p className="font-numeric font-semibold text-xl leading-8">
						{t.publicPage.parJour(money(vehicle.dailyRateCents))}
					</p>
				) : (
					<>
						<p className="flex flex-wrap items-baseline gap-x-2">
							<span className="font-numeric font-semibold text-display">
								{money(total)}
							</span>
							<span className="text-muted-foreground text-sm">
								{t.publicPage.pourNJours(days)}
							</span>
						</p>
						<p className="font-numeric text-sm">
							{t.publicPage.parJour(money(vehicle.dailyRateCents))}
						</p>
					</>
				)}
				<p className="text-muted-foreground text-sm">{depositLabel(vehicle)}</p>
			</div>
		</article>
	);
}
