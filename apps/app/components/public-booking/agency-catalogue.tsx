"use client";

import { Button } from "@crm/ui/components/button";
import { Skeleton } from "@crm/ui/components/skeleton";
import { useQuery } from "@tanstack/react-query";
import { useParams } from "next/navigation";
import { t } from "@/lib/i18n";
import { useTRPC } from "@/lib/trpc/client";
import { telLink } from "@/lib/whatsapp";
import {
	focusStay,
	PublicMessage,
	PublicShell,
	StickyStay,
	useStay,
} from "./shared";
import { VehicleCard } from "./vehicle-card";

export function CatalogueSkeleton() {
	return (
		<div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 lg:gap-6">
			{[0, 1, 2].map((index) => (
				<div
					key={index}
					className="flex flex-col gap-4 rounded-xl border bg-card p-4"
				>
					<Skeleton className="aspect-3/2 w-full" />
					<Skeleton className="h-6 w-2/3" />
					<Skeleton className="h-8 w-1/2" />
				</div>
			))}
		</div>
	);
}

export function AgencyCatalogue() {
	const trpc = useTRPC();
	const { slug } = useParams<{ slug: string }>();
	const stay = useStay();
	const query = useQuery({
		...trpc.publicBooking.agency.queryOptions({ slug, ...stay.input }),
		placeholderData: (previous) => previous,
		retry: false,
	});

	const data = query.data;

	if (query.isPending) {
		return (
			<PublicShell>
				<Skeleton className="h-24 w-full" />
				<CatalogueSkeleton />
			</PublicShell>
		);
	}

	if (!data) {
		return (
			<PublicShell>
				<PublicMessage title={t.publicPage.introuvable} />
			</PublicShell>
		);
	}

	const call = telLink(data.agency.phone);

	return (
		<PublicShell agency={data.agency}>
			<StickyStay>
				{stay.complete ? null : (
					<p className="text-muted-foreground text-sm">
						{t.publicPage.choisirDates}
					</p>
				)}
			</StickyStay>

			{query.isError ? (
				<PublicMessage
					title={
						query.error.data ? query.error.message : t.publicPage.erreurReseau
					}
					actions={
						<Button variant="outline" size="lg" onClick={() => query.refetch()}>
							{t.publicPage.reessayer}
						</Button>
					}
				/>
			) : null}

			<section aria-labelledby="catalogue" className="flex flex-col gap-4">
				<h2 id="catalogue" className="font-semibold text-xl leading-8">
					{t.publicPage.catalogue}
				</h2>
				{data.vehicles.length === 0 ? (
					<PublicMessage
						title={
							stay.complete
								? t.publicPage.aucunVehiculeDates
								: t.publicPage.aucunVehicule
						}
						actions={
							<>
								{stay.complete ? (
									<Button variant="outline" size="lg" onClick={focusStay}>
										{t.publicPage.changerLesDates}
									</Button>
								) : null}
								{call ? (
									<Button asChild variant="outline" size="lg">
										<a href={call}>{t.publicPage.appelerLAgence}</a>
									</Button>
								) : null}
							</>
						}
					/>
				) : (
					<ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 lg:gap-6">
						{data.vehicles.map((vehicle, index) => (
							<li key={vehicle.id}>
								<VehicleCard
									vehicle={vehicle}
									days={stay.days}
									priority={index === 0}
									href={`/a/${slug}/vehicule/${vehicle.id}${stay.query}`}
								/>
							</li>
						))}
					</ul>
				)}
			</section>
		</PublicShell>
	);
}
