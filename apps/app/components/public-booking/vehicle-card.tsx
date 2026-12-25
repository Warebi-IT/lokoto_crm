import Car from "@carbon/icons-react/es/Car";
import { Button } from "@crm/ui/components/button";
import { Icon } from "@crm/ui/components/icon";
import { VehicleImage } from "@crm/ui/components/vehicle-image";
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

export function vehicleSummary(vehicle: CatalogueVehicle): string {
	return [
		vehicle.category,
		vehicle.seats ? t.publicPage.places(vehicle.seats) : null,
		t.publicPage.carburants[vehicle.fuelType]?.toLowerCase() ?? null,
	]
		.filter(Boolean)
		.join(", ");
}

function shortDeposit(vehicle: CatalogueVehicle): string {
	if (vehicle.depositCents === null) return t.publicPage.cautionAVoir;
	if (vehicle.depositCents === 0) return t.publicPage.sansCaution;
	return t.publicPage.cautionCourte(
		formatMoney(vehicle.depositCents, vehicle.depositCurrency),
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
		<article className="relative flex h-full flex-col gap-4 rounded-xl bg-card p-2 pb-4 transition-colors duration-150 focus-within:outline-2 focus-within:outline-ring focus-within:outline-offset-2">
			<VehicleImage
				vehicle={vehicle}
				name={name}
				size="tile"
				priority={priority}
				sizes={CARD_SIZES}
			/>
			<div className="flex flex-1 flex-col gap-1 px-2">
				<h3 className="font-semibold text-base leading-6">{name}</h3>
				<p className="text-muted-foreground text-sm">
					{vehicleSummary(vehicle)}
				</p>
			</div>
			<div className="flex items-end justify-between gap-4 px-2">
				<div className="flex min-w-0 flex-col">
					{total === null ? (
						<>
							<span className="wrap-break-word font-numeric font-semibold text-xl leading-8">
								{money(vehicle.dailyRateCents)}
							</span>
							<span className="text-muted-foreground text-xs leading-4">
								{t.publicPage.parJourCaution(shortDeposit(vehicle))}
							</span>
						</>
					) : (
						<>
							<span className="wrap-break-word font-numeric font-semibold text-xl leading-8">
								{money(total)}
							</span>
							<span className="text-muted-foreground text-xs leading-4">
								{t.publicPage.joursCaution(days, shortDeposit(vehicle))}
							</span>
						</>
					)}
				</div>
				<Button asChild variant="ink" className="shrink-0">
					<Link
						href={href}
						aria-label={t.publicPage.choisirNom(name)}
						className="after:absolute after:inset-0 after:rounded-xl"
					>
						{t.publicPage.choisir}
					</Link>
				</Button>
			</div>
		</article>
	);
}
