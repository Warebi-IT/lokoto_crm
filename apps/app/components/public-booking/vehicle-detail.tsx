"use client";

import { Button } from "@crm/ui/components/button";
import { Spinner } from "@crm/ui/components/spinner";
import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useParams } from "next/navigation";
import { LocalDay } from "@/components/local-date-time";
import { t } from "@/lib/i18n";
import { useTRPC } from "@/lib/trpc/client";
import { PublicShell, StayPicker, useStay } from "./shared";
import { VehicleCard } from "./vehicle-card";

export function VehicleDetail() {
	const trpc = useTRPC();
	const { slug, id } = useParams<{ slug: string; id: string }>();
	const stay = useStay();
	const query = useQuery({
		...trpc.publicBooking.vehicle.queryOptions({
			slug,
			vehicleId: id,
			...stay.input,
		}),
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
				<p className="text-muted-foreground">{query.error.message}</p>
				<Button asChild variant="link" className="self-start">
					<Link href={`/a/${slug}`}>{t.publicPage.retourCatalogue}</Link>
				</Button>
			</PublicShell>
		);
	}

	return (
		<PublicShell agency={data?.agency}>
			<Button asChild variant="link" className="self-start">
				<Link href={`/a/${slug}${stay.query}`}>
					{t.publicPage.retourCatalogue}
				</Link>
			</Button>
			{query.error ? (
				<p className="text-destructive">{query.error.message}</p>
			) : null}
			{data ? (
				<>
					<VehicleCard vehicle={data.vehicle} />
					<StayPicker />
					{data.available === null || !stay.complete ? null : data.available ? (
						<div className="flex flex-col items-start gap-2">
							<p>{t.publicPage.libre}</p>
							<Button asChild>
								<Link
									href={`/a/${slug}/demande${stay.query}&vehicule=${data.vehicle.id}`}
								>
									{t.publicPage.demander}
								</Link>
							</Button>
						</div>
					) : (
						<p className="text-destructive">{t.publicPage.pasLibre}</p>
					)}
					<h2 className="font-semibold">{t.publicPage.occupe}</h2>
					{data.busy.length === 0 ? (
						<p className="text-muted-foreground">
							{t.publicPage.aucunePeriode}
						</p>
					) : (
						<ul className="flex flex-col gap-1 text-muted-foreground">
							{data.busy.map((period) => (
								<li key={`${period.from}-${period.to}`}>
									<LocalDay date={period.from} /> –{" "}
									<LocalDay date={period.to} />
								</li>
							))}
						</ul>
					)}
				</>
			) : null}
		</PublicShell>
	);
}
