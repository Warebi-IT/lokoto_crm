"use client";

import ArrowLeft from "@carbon/icons-react/es/ArrowLeft";
import { Button } from "@crm/ui/components/button";
import { Icon } from "@crm/ui/components/icon";
import { Skeleton } from "@crm/ui/components/skeleton";
import { StatusIndicator } from "@crm/ui/components/status-indicator";
import { VehicleImage } from "@crm/ui/components/vehicle-image";
import { formatMoney } from "@crm/ui/lib/format";
import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useParams } from "next/navigation";
import type { ReactNode } from "react";
import { LocalDay } from "@/components/local-date-time";
import { t } from "@/lib/i18n";
import { useTRPC } from "@/lib/trpc/client";
import { PublicMessage, PublicShell, StayPicker, useStay } from "./shared";
import {
	depositLabel,
	VehiclePhoto,
	vehicleName,
	vehicleSummary,
} from "./vehicle-card";

function Spec({ label, value }: { label: string; value: ReactNode }) {
	return (
		<div className="flex flex-col gap-1">
			<dt className="text-muted-foreground text-sm">{label}</dt>
			<dd className="font-medium">{value}</dd>
		</div>
	);
}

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
	const back = `/a/${slug}${stay.query}`;

	if (query.isPending) {
		return (
			<PublicShell>
				<Skeleton className="aspect-3/2 w-full max-w-2xl" />
				<Skeleton className="h-8 w-1/2" />
			</PublicShell>
		);
	}

	const data = query.data;

	if (!data) {
		return (
			<PublicShell>
				<PublicMessage
					title={query.error?.message ?? t.publicPage.introuvable}
					actions={
						<Button asChild variant="outline" size="lg">
							<Link href={`/a/${slug}`}>{t.publicPage.retourCatalogue}</Link>
						</Button>
					}
				/>
			</PublicShell>
		);
	}

	const { vehicle } = data;
	const name = vehicleName(vehicle);
	const money = (cents: number) => formatMoney(cents, vehicle.currency);
	const total = stay.complete ? vehicle.estimateCents : null;
	const canRequest = stay.complete && data.available === true;
	const requestHref = `/a/${slug}/demande${stay.query}&vehicule=${vehicle.id}`;
	const others = vehicle.photoUrls.slice(1);

	const requestButton = canRequest ? (
		<Button asChild size="lg" className="w-full">
			<Link href={requestHref}>{t.publicPage.demanderCeVehicule}</Link>
		</Button>
	) : (
		<Button size="lg" className="w-full" disabled>
			{t.publicPage.demanderCeVehicule}
		</Button>
	);

	return (
		<PublicShell agency={data.agency}>
			<div className="flex items-center gap-2">
				<Button asChild variant="chip" size="icon">
					<Link href={back} aria-label={t.publicPage.retourCatalogue}>
						<Icon icon={ArrowLeft} />
					</Link>
				</Button>
				<span className="font-semibold">{t.publicPage.retourCatalogue}</span>
			</div>

			<div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] lg:gap-8">
				<div className="flex min-w-0 flex-col gap-4">
					<section
						aria-labelledby="vehicule-nom"
						className="flex flex-col gap-4 rounded-xl bg-panel p-4 text-panel-foreground md:p-6"
					>
						<VehicleImage
							vehicle={vehicle}
							name={name}
							size="bare"
							priority
							decorative
							sizes="(min-width: 1024px) 640px, 100vw"
						/>
						<div className="flex flex-col gap-1">
							<h1
								id="vehicule-nom"
								className="wrap-break-word font-semibold text-display md:text-hero"
							>
								{name}
							</h1>
							<p className="text-muted-foreground">{vehicleSummary(vehicle)}</p>
						</div>
						<StayPicker />
						{query.isError ? (
							<p role="alert" className="text-sm text-status-error">
								{query.error.data
									? query.error.message
									: t.publicPage.erreurReseau}
							</p>
						) : null}
					</section>
					{others.length > 0 ? (
						<ul className="grid grid-cols-3 gap-2">
							{others.slice(0, 6).map((src, index) => (
								<li key={src}>
									<VehiclePhoto
										src={src}
										alt={`${name}, ${t.publicPage.photo(index + 2)}`}
										sizes="(min-width: 1024px) 200px, 33vw"
									/>
								</li>
							))}
						</ul>
					) : null}
				</div>

				<div className="flex min-w-0 flex-col gap-6">
					{stay.complete && data.available !== null ? (
						<div className="flex">
							{data.available ? (
								<StatusIndicator tone="success" label={t.publicPage.libre} />
							) : (
								<StatusIndicator tone="error" label={t.publicPage.pasLibre} />
							)}
						</div>
					) : null}

					<section
						aria-labelledby="prix"
						className="flex flex-col gap-2 rounded-xl bg-card p-4"
					>
						<h3 id="prix" className="font-semibold">
							{t.publicPage.detailDuPrix}
						</h3>
						<dl className="flex flex-col gap-2 text-sm">
							<div className="flex justify-between gap-4">
								<dt className="text-muted-foreground">
									{t.publicPage.prixParJour}
								</dt>
								<dd className="font-numeric">
									{money(vehicle.dailyRateCents)}
								</dd>
							</div>
							{stay.complete ? (
								<div className="flex justify-between gap-4">
									<dt className="text-muted-foreground">
										{t.publicPage.nombreDeJours}
									</dt>
									<dd className="font-numeric">{stay.days}</dd>
								</div>
							) : null}
							{total === null ? null : (
								<div className="flex justify-between gap-4 border-t pt-2">
									<dt className="font-semibold">{t.publicPage.total}</dt>
									<dd className="font-numeric font-semibold text-xl">
										{money(total)}
									</dd>
								</div>
							)}
						</dl>
						<p className="text-muted-foreground text-sm">
							{depositLabel(vehicle)}
						</p>
						{stay.complete ? null : (
							<p className="text-muted-foreground text-sm">
								{t.publicPage.choisirDatesPourPrix}
							</p>
						)}
						<div className="hidden pt-2 md:flex">{requestButton}</div>
					</section>

					<section
						aria-labelledby="caracteristiques"
						className="flex flex-col gap-2"
					>
						<h3 id="caracteristiques" className="font-semibold">
							{t.publicPage.caracteristiques}
						</h3>
						<dl className="grid grid-cols-2 gap-4">
							{vehicle.category ? (
								<Spec label={t.publicPage.categorie} value={vehicle.category} />
							) : null}
							{vehicle.seats ? (
								<Spec
									label={t.publicPage.placesLibelle}
									value={vehicle.seats}
								/>
							) : null}
							{vehicle.year ? (
								<Spec label={t.publicPage.annee} value={vehicle.year} />
							) : null}
							<Spec
								label={t.publicPage.carburant}
								value={
									t.publicPage.carburants[vehicle.fuelType] ?? vehicle.fuelType
								}
							/>
						</dl>
					</section>

					<section aria-labelledby="occupe" className="flex flex-col gap-2">
						<h3 id="occupe" className="font-semibold">
							{t.publicPage.occupe}
						</h3>
						{data.busy.length === 0 ? (
							<p className="text-muted-foreground text-sm">
								{t.publicPage.aucunePeriode}
							</p>
						) : (
							<ul className="flex flex-col gap-1 font-numeric text-sm">
								{data.busy.map((period) => (
									<li key={`${period.from}-${period.to}`}>
										<LocalDay date={period.from} /> –{" "}
										<LocalDay date={period.to} />
									</li>
								))}
							</ul>
						)}
					</section>
				</div>
			</div>

			<div className="h-36 md:hidden" aria-hidden="true" />
			<div className="fixed inset-x-0 bottom-0 z-30 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-t-xl bg-card px-4 pt-4 pb-safe-footer md:hidden">
				<div className="flex min-w-0 flex-col">
					{total === null ? (
						<span className="font-numeric font-semibold">
							{t.publicPage.parJour(money(vehicle.dailyRateCents))}
						</span>
					) : (
						<>
							<span className="font-numeric font-semibold text-xl leading-8">
								{money(total)}
							</span>
							<span className="text-muted-foreground text-xs">
								{t.publicPage.pourNJours(stay.days)}
							</span>
						</>
					)}
				</div>
				<div className="min-w-48 grow">{requestButton}</div>
			</div>
		</PublicShell>
	);
}
