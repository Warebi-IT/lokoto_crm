"use client";

import { AgencyScenery } from "@crm/ui/components/agency-scenery";
import { Button } from "@crm/ui/components/button";
import { Skeleton } from "@crm/ui/components/skeleton";
import {
	StrongCard,
	StrongCardFigure,
	StrongCardTitle,
} from "@crm/ui/components/strong-card";
import { VehicleEmpty } from "@crm/ui/components/vehicle-empty";
import { formatDay, formatMoney } from "@crm/ui/lib/format";
import { useQuery } from "@tanstack/react-query";
import { useParams } from "next/navigation";
import { useState } from "react";
import { t } from "@/lib/i18n";
import { useTRPC } from "@/lib/trpc/client";
import { telLink } from "@/lib/whatsapp";
import {
	focusStay,
	PublicMessage,
	PublicShell,
	StayPicker,
	useStay,
} from "./shared";
import { VehicleCard } from "./vehicle-card";

const PHONE_FIRST = 3;

export function CatalogueSkeleton() {
	return (
		<div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 lg:gap-6">
			{[0, 1, 2].map((index) => (
				<div key={index} className="flex flex-col gap-4 rounded-xl bg-card p-4">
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
	const [showAll, setShowAll] = useState(false);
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
	const rates = data.vehicles.filter((vehicle) => vehicle.dailyRateCents > 0);
	const tally = new Map<string, number>();
	for (const vehicle of rates)
		tally.set(vehicle.currency, (tally.get(vehicle.currency) ?? 0) + 1);
	const currency = [...tally.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
	const inCurrency = rates.filter((vehicle) => vehicle.currency === currency);
	const cheapest =
		inCurrency.length > 0
			? Math.min(...inCurrency.map((vehicle) => vehicle.dailyRateCents))
			: null;
	const hidden = showAll ? 0 : Math.max(0, data.vehicles.length - PHONE_FIRST);
	const title = data.agency.city
		? t.publicPage.votreVoitureA(data.agency.city)
		: t.publicPage.votreVoitureVousAttend;

	return (
		<PublicShell agency={data.agency}>
			<div className="grid gap-4 lg:grid-cols-[minmax(0,5fr)_minmax(0,3fr)] lg:gap-4">
				<AgencyScenery className="min-h-72 md:min-h-96">
					<h1 className="max-w-md text-balance font-semibold text-display md:text-hero">
						{title}
					</h1>
				</AgencyScenery>
				<StrongCard>
					<StrongCardTitle>{t.publicPage.quandPartezVous}</StrongCardTitle>
					<StayPicker onPrimary />
					<Button
						variant="inverse"
						className="w-full"
						onClick={() =>
							document
								.getElementById("catalogue")
								?.scrollIntoView({ behavior: "smooth", block: "start" })
						}
					>
						{t.publicPage.voirLesVehiculesLibres}
					</Button>
					{cheapest !== null && currency ? (
						<div className="mt-auto flex flex-col gap-1 pt-4">
							<span className="text-sm">{t.publicPage.aPartirDe}</span>
							<StrongCardFigure>
								{formatMoney(cheapest, currency)}
							</StrongCardFigure>
							<span className="text-sm opacity-90">
								{t.publicPage.parJourRienEnLigne}
							</span>
						</div>
					) : (
						<p className="mt-auto pt-4 text-sm opacity-90">
							{t.publicPage.aucunPaiement}
						</p>
					)}
				</StrongCard>
			</div>

			{query.isError ? (
				<PublicMessage
					title={
						query.error.data ? query.error.message : t.publicPage.erreurReseau
					}
					actions={
						<Button variant="outline" onClick={() => query.refetch()}>
							{t.publicPage.reessayer}
						</Button>
					}
				/>
			) : null}

			<section
				id="catalogue"
				aria-labelledby="catalogue-title"
				className="flex scroll-mt-4 flex-col gap-6 pt-6 md:pt-12"
			>
				<div className="flex flex-wrap items-end justify-between gap-2">
					<h2
						id="catalogue-title"
						className="font-semibold text-display md:text-hero"
					>
						{stay.complete
							? t.publicPage.vehiculesLibres(data.vehicles.length)
							: t.publicPage.catalogue}
					</h2>
					{stay.complete ? (
						<p className="text-muted-foreground">
							{t.publicPage.duAuJours(
								formatDay(stay.from),
								formatDay(stay.to),
								stay.days,
							)}
						</p>
					) : (
						<p className="text-muted-foreground">{t.publicPage.choisirDates}</p>
					)}
				</div>
				{data.vehicles.length === 0 ? (
					<VehicleEmpty
						className="rounded-xl bg-card"
						title={
							stay.complete
								? t.publicPage.aucunVehiculeDates
								: t.publicPage.aucunVehicule
						}
						action={
							stay.complete ? (
								<Button variant="ink" onClick={focusStay}>
									{t.publicPage.changerLesDates}
								</Button>
							) : call ? (
								<Button asChild variant="ink">
									<a href={call}>{t.publicPage.appelerLAgence}</a>
								</Button>
							) : undefined
						}
					/>
				) : (
					<ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 lg:gap-6">
						{data.vehicles.map((vehicle, index) => (
							<li
								key={vehicle.id}
								data-folded={(!showAll && index >= PHONE_FIRST) || undefined}
								className="data-folded:hidden data-folded:sm:block"
							>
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
				{hidden > 0 ? (
					<Button
						variant="outline"
						className="w-full sm:hidden"
						onClick={() => setShowAll(true)}
					>
						{t.publicPage.voirLesAutres(hidden)}
					</Button>
				) : null}
			</section>

			<section
				aria-labelledby="steps-title"
				className="mt-6 flex flex-col gap-6 rounded-xl bg-panel p-6 text-panel-foreground md:mt-12 md:p-12"
			>
				<h2 id="steps-title" className="font-semibold text-display">
					{t.publicPage.commentCaSePasse}
				</h2>
				<ol className="grid gap-6 md:grid-cols-3">
					{t.publicPage.etapes.map((step, index) => (
						<li key={step.titre} className="flex flex-col gap-1">
							<span
								aria-hidden="true"
								className="font-numeric font-semibold text-display text-primary-text"
							>
								{index + 1}
							</span>
							<span className="font-semibold text-base leading-6">
								{step.titre}
							</span>
							<span className="text-muted-foreground text-sm">
								{step.texte}
							</span>
						</li>
					))}
				</ol>
			</section>
		</PublicShell>
	);
}
