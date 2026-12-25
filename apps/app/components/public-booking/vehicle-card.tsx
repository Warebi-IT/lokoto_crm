import { Card, CardContent } from "@crm/ui/components/card";
import { formatMoney } from "@crm/ui/lib/format";
import Image from "next/image";
import type { ReactNode } from "react";
import { t } from "@/lib/i18n";
import type { RouterOutputs } from "@/lib/trpc/types";

type Vehicle = RouterOutputs["publicBooking"]["agency"]["vehicles"][number];

export function VehicleCard({
	vehicle,
	action,
}: {
	vehicle: Vehicle;
	action?: ReactNode;
}) {
	const money = (cents: number) => formatMoney(cents, vehicle.currency);
	const [photo] = vehicle.photoUrls;
	const details = [
		vehicle.category,
		vehicle.year,
		vehicle.seats ? t.publicPage.places(vehicle.seats) : null,
	]
		.filter(Boolean)
		.join(" · ");

	return (
		<Card>
			<CardContent>
				<div className="flex flex-col gap-4 sm:flex-row sm:items-center">
					{photo ? (
						<Image
							src={photo}
							alt={`${vehicle.make} ${vehicle.model}`}
							width={192}
							height={128}
							unoptimized
							className="h-32 w-full rounded-md object-cover sm:w-48"
						/>
					) : null}
					<div className="flex min-w-0 flex-1 flex-col gap-1">
						<h2 className="font-medium">
							{vehicle.make} {vehicle.model}
						</h2>
						<p className="text-muted-foreground text-sm">{details}</p>
						<p>{t.publicPage.parJour(money(vehicle.dailyRateCents))}</p>
						{vehicle.depositCents ? (
							<p className="text-muted-foreground text-sm">
								{t.publicPage.caution(
									formatMoney(vehicle.depositCents, vehicle.depositCurrency),
								)}
							</p>
						) : null}
						{vehicle.estimateCents === null ? null : (
							<p className="font-medium">
								{t.publicPage.estime(money(vehicle.estimateCents))}
							</p>
						)}
					</div>
					{action}
				</div>
			</CardContent>
		</Card>
	);
}
