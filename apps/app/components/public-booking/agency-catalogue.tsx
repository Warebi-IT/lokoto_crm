"use client";

import { Button } from "@crm/ui/components/button";
import { Spinner } from "@crm/ui/components/spinner";
import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useParams } from "next/navigation";
import { t } from "@/lib/i18n";
import { useTRPC } from "@/lib/trpc/client";
import { PublicShell, StayPicker, useStay } from "./shared";
import { VehicleCard } from "./vehicle-card";

export function AgencyCatalogue() {
	const trpc = useTRPC();
	const { slug } = useParams<{ slug: string }>();
	const stay = useStay();
	const query = useQuery({
		...trpc.publicBooking.agency.queryOptions({ slug, ...stay.input }),
		placeholderData: (previous) => previous,
		retry: false,
	});

	if (query.isPending) {
		return (
			<PublicShell>
				<Spinner />
			</PublicShell>
		);
	}

	const data = query.data;

	if (!data && query.error) {
		return (
			<PublicShell>
				<p className="text-muted-foreground">{t.publicPage.introuvable}</p>
			</PublicShell>
		);
	}

	return (
		<PublicShell agency={data?.agency}>
			<StayPicker />
			{stay.complete ? null : (
				<p className="text-muted-foreground text-sm">
					{t.publicPage.choisirDates}
				</p>
			)}
			{query.error ? (
				<p className="text-destructive">{query.error.message}</p>
			) : null}
			<h2 className="font-semibold text-lg">{t.publicPage.catalogue}</h2>
			{data && data.vehicles.length === 0 ? (
				<p className="text-muted-foreground">{t.publicPage.aucunVehicule}</p>
			) : null}
			{data?.vehicles.map((vehicle) => (
				<VehicleCard
					key={vehicle.id}
					vehicle={vehicle}
					action={
						<Button asChild variant="outline">
							<Link href={`/a/${slug}/vehicule/${vehicle.id}${stay.query}`}>
								{t.publicPage.voir}
							</Link>
						</Button>
					}
				/>
			))}
		</PublicShell>
	);
}
