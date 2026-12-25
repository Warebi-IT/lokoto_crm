"use client";

import Add from "@carbon/icons-react/es/Add";
import Phone from "@carbon/icons-react/es/Phone";
import WarningAlt from "@carbon/icons-react/es/WarningAlt";
import { Button } from "@crm/ui/components/button";
import { Icon } from "@crm/ui/components/icon";
import { Skeleton } from "@crm/ui/components/skeleton";
import { StatusIndicator } from "@crm/ui/components/status-indicator";
import {
	StrongCard,
	StrongCardActions,
	StrongCardTag,
	StrongCardText,
	StrongCardTitle,
} from "@crm/ui/components/strong-card";
import { VehicleImage } from "@crm/ui/components/vehicle-image";
import { APP_LOCALE, APP_TIME_ZONE, formatMoney } from "@crm/ui/lib/format";
import { cn } from "@crm/ui/lib/utils";
import Link from "next/link";
import type { ReactNode } from "react";
import { contactName } from "@/components/crm/contact-name";
import { useOpenRecord } from "@/components/crm/record-sheet/record-stack";
import {
	LocalDateTimeRange,
	LocalDay,
	LocalRelativeTime,
} from "@/components/local-date-time";
import { PageShellDescription, PageShellTitle } from "@/components/page-shell";
import { t } from "@/lib/i18n";
import { useWorkspaceUrl } from "@/lib/use-workspace-url";
import { telLink } from "@/lib/whatsapp";
import {
	type ListRow,
	type PlanningContract,
	type PlanningVehicle,
	useHomeData,
	vehicleName,
} from "./home-data";

const RANGE_OPTIONS = { day: "numeric", month: "long" } as const;
const DAY_MS = 86_400_000;

function todayLabel(): string {
	const label = new Intl.DateTimeFormat(APP_LOCALE, {
		timeZone: APP_TIME_ZONE,
		weekday: "long",
		day: "numeric",
		month: "long",
	}).format(new Date());
	return label.charAt(0).toUpperCase() + label.slice(1);
}

function capitalize(text: string): string {
	return text.charAt(0).toUpperCase() + text.slice(1);
}

export function HomeHeading({ firstName }: { firstName: string }) {
	const { pending, late, departures, returns, day } = useHomeData();
	const ready = pending.data && late.data && day.data;

	const parts: string[] = [];
	if (ready) {
		if (pending.data.total > 0) parts.push(t.home.demandes(pending.data.total));
		if (late.data.total > 0) parts.push(t.home.retards(late.data.total));
		const moves: string[] = [];
		if (departures.length > 0) moves.push(t.home.departs(departures.length));
		if (returns.length > 0) moves.push(t.home.retours(returns.length));
		if (moves.length > 0)
			parts.push(`${moves.join(" et ")} ${t.home.aujourdhuiSuffixe}`);
	}
	const sentence = !ready
		? ""
		: parts.length === 0
			? t.home.rienNePresse
			: `${capitalize(parts.join(", "))}.`;

	return (
		<>
			<PageShellTitle>{t.home.bonjour(firstName)}</PageShellTitle>
			<PageShellDescription>
				<span suppressHydrationWarning>{todayLabel()}.</span>
				{sentence ? (
					<span className="hidden md:inline"> {sentence}</span>
				) : null}
			</PageShellDescription>
		</>
	);
}

export function NewBookingButton({ variant }: { variant: "ink" | "inverse" }) {
	const workspaceUrl = useWorkspaceUrl();
	return (
		<Button asChild variant={variant}>
			<Link href={workspaceUrl("/rental-contracts?new=true")}>
				<Icon icon={Add} data-icon="inline-start" />
				{t.home.nouvelleReservation}
			</Link>
		</Button>
	);
}

function stayDays(row: { startDate: string; endDate: string }): number {
	const start = Date.parse(row.startDate.slice(0, 10));
	const end = Date.parse(row.endDate.slice(0, 10));
	return Math.max(1, Math.round((end - start) / DAY_MS));
}

function StrongVehicle({ vehicle }: { vehicle: ListRow["vehicle"] }) {
	return (
		<div className="pointer-events-none w-full max-w-80 self-center md:absolute md:right-8 md:bottom-8 md:w-2/5 md:max-w-none lg:w-1/2">
			<VehicleImage
				vehicle={vehicle}
				name={vehicleName(vehicle)}
				size="bare"
				priority
				sizes="(min-width: 768px) 360px, 80vw"
			/>
		</div>
	);
}

export function HomeStrongCard() {
	const { pending, late, nextDeparture, nextReturn } = useHomeData();
	const openRecord = useOpenRecord();

	if (!pending.data || !late.data || !nextDeparture.data || !nextReturn.data) {
		return <Skeleton className="min-h-80 rounded-xl" />;
	}

	const request = pending.data.rows[0];
	const overdue = late.data.rows[0];
	const departure = nextDeparture.data.rows[0];
	const comeback = nextReturn.data.rows[0];
	const row = request ?? overdue ?? departure ?? comeback;

	if (!row) {
		return (
			<StrongCard className="min-h-80 justify-between">
				<div className="flex flex-col gap-4">
					<StrongCardTitle>{t.home.toutEstAJour}</StrongCardTitle>
					<StrongCardText className="max-w-sm">
						{t.home.toutEstAJourTexte}
					</StrongCardText>
				</div>
				<StrongCardActions>
					<NewBookingButton variant="inverse" />
				</StrongCardActions>
			</StrongCard>
		);
	}

	const client = contactName(row.contact);
	const vehicle = vehicleName(row.vehicle);
	const open = () => openRecord({ kind: "rentalContract", id: row.id });

	let tag: ReactNode;
	let title: string;
	let action: string;
	let detail: ReactNode;

	if (row === request) {
		tag = (
			<>
				{t.home.nouvelleDemande} <LocalRelativeTime date={row.createdAt} />
			</>
		);
		title = t.home.veutLouer(client, vehicle);
		action = t.home.repondre;
		detail = (
			<>
				<LocalDateTimeRange
					start={row.startDate}
					end={row.endDate}
					options={RANGE_OPTIONS}
				/>
				, {t.home.jours(stayDays(row))}
			</>
		);
	} else if (row === overdue) {
		tag = t.home.enRetardTag;
		title = t.home.nAPasRendu(client, vehicle);
		action = t.home.voirLeContrat;
		detail = (
			<>
				{t.home.retourPrevuLe} <LocalDay date={row.endDate} />
				{row.returnTime ? ` · ${row.returnTime}` : ""}
			</>
		);
	} else if (row === departure) {
		tag = t.home.prochainDepart;
		title = t.home.partAvec(client, vehicle);
		action = t.home.preparerLeDepart;
		detail = (
			<>
				<LocalDay date={row.startDate} />
				{row.pickupTime ? ` · ${row.pickupTime}` : ""}
			</>
		);
	} else {
		tag = t.home.prochainRetour;
		title = t.home.rend(client, vehicle);
		action = t.home.preparerLeRetour;
		detail = (
			<>
				<LocalDay date={row.endDate} />
				{row.returnTime ? ` · ${row.returnTime}` : ""}
			</>
		);
	}

	return (
		<StrongCard className="min-h-80 md:pb-8">
			<StrongCardTag>{tag}</StrongCardTag>
			<StrongCardTitle className="md:max-w-3/5">{title}</StrongCardTitle>
			<div className="flex flex-col gap-1">
				<StrongCardText>{detail}</StrongCardText>
				{row.totalAmountCents !== null ? (
					<StrongCardText className="font-numeric font-semibold opacity-100">
						{formatMoney(row.totalAmountCents, row.currency)}
					</StrongCardText>
				) : null}
			</div>
			<StrongVehicle vehicle={row.vehicle} />
			<StrongCardActions className="mt-auto">
				<Button variant="inverse" className="w-full md:w-auto" onClick={open}>
					{action}
				</Button>
			</StrongCardActions>
		</StrongCard>
	);
}

type TodayItem = {
	key: string;
	kind: "late" | "departure" | "return";
	id: string;
	client: string;
	phone: string | null;
	vehicle: PlanningVehicle | ListRow["vehicle"];
	time: string | null;
	day: string;
};

export function HomeToday() {
	const { late, departures, returns, day } = useHomeData();
	const openRecord = useOpenRecord();

	if (!late.data || !day.data) {
		return <Skeleton className="min-h-80 rounded-xl" />;
	}

	const vehicles = new Map(
		day.data.vehicles.map((vehicle) => [vehicle.id, vehicle]),
	);
	const fromPlanning = (
		contract: PlanningContract,
		kind: "departure" | "return",
	): TodayItem[] => {
		const vehicle = vehicles.get(contract.vehicleId);
		if (!vehicle) return [];
		return [
			{
				key: `${kind}-${contract.id}`,
				kind,
				id: contract.id,
				client: contactName(contract.contact),
				phone: contract.contact.phone ?? null,
				vehicle,
				time: kind === "departure" ? contract.pickupTime : contract.returnTime,
				day: kind === "departure" ? contract.startDate : contract.endDate,
			},
		];
	};

	const lateItems: TodayItem[] = late.data.rows.map((row) => ({
		key: `late-${row.id}`,
		kind: "late",
		id: row.id,
		client: contactName(row.contact),
		phone: row.contact.phone ?? null,
		vehicle: row.vehicle,
		time: row.returnTime,
		day: row.endDate,
	}));
	const timed = [
		...departures.flatMap((contract) => fromPlanning(contract, "departure")),
		...returns.flatMap((contract) => fromPlanning(contract, "return")),
	].sort((a, b) => (a.time ?? "99:99").localeCompare(b.time ?? "99:99"));
	const items = [...lateItems, ...timed];

	return (
		<section
			aria-labelledby="home-today"
			className="flex min-w-0 flex-col gap-4 md:rounded-xl md:bg-card md:p-6"
		>
			<header className="flex items-center justify-between gap-4">
				<h2 id="home-today" className="font-semibold text-xl leading-8">
					{t.home.aujourdhui}
				</h2>
				{lateItems.length > 0 ? (
					<StatusIndicator
						tone="error"
						icon={WarningAlt}
						label={t.home.nRetards(lateItems.length)}
					/>
				) : null}
			</header>
			{items.length === 0 ? (
				<p className="rounded-xl bg-card p-4 text-muted-foreground md:p-0">
					{t.home.aucunMouvement}
				</p>
			) : (
				<ul className="flex flex-col gap-2 md:gap-0">
					{items.map((item) => (
						<TodayRow
							key={item.key}
							item={item}
							onOpen={() => openRecord({ kind: "rentalContract", id: item.id })}
						/>
					))}
				</ul>
			)}
		</section>
	);
}

function TodayRow({ item, onOpen }: { item: TodayItem; onOpen: () => void }) {
	const late = item.kind === "late";
	const name = vehicleName(item.vehicle);
	const phone = telLink(item.phone);
	const action =
		item.kind === "departure"
			? t.home.preparerLeDepart
			: item.kind === "return"
				? t.home.preparerLeRetour
				: t.home.enregistrerLeRetour;

	return (
		<li className="flex flex-col gap-4 rounded-xl bg-card p-4 md:rounded-none md:border-border md:border-t md:px-0 md:py-4 md:last:pb-0">
			<button
				type="button"
				onClick={onOpen}
				className="flex min-w-0 items-center gap-4 rounded-lg text-left outline-hidden focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-ring focus-visible:outline-offset-2"
			>
				<VehicleImage
					vehicle={item.vehicle}
					name={name}
					size="row"
					sizes="88px"
				/>
				<span className="flex min-w-0 flex-1 flex-col">
					<span className="truncate font-semibold">{item.client}</span>
					<span className="truncate text-muted-foreground text-xs leading-4">
						{name}
					</span>
				</span>
				<span className="flex shrink-0 flex-col items-end">
					<span
						className={cn(
							"font-numeric font-semibold text-base leading-6",
							late && "text-status-error",
						)}
					>
						{late ? <LocalDay date={item.day} /> : (item.time ?? "—")}
					</span>
					<span
						className={cn(
							"text-xs leading-4",
							late ? "text-status-error" : "text-muted-foreground",
						)}
					>
						{late
							? t.home.retourAttendu
							: item.kind === "departure"
								? t.home.depart
								: t.home.retour}
					</span>
				</span>
			</button>
			<div className="flex flex-wrap gap-2 md:hidden">
				{late && phone ? (
					<Button
						asChild
						variant="secondary"
						className="min-w-0 flex-1 basis-32"
					>
						<a href={phone}>
							<Icon icon={Phone} data-icon="inline-start" />
							{t.home.appeler}
						</a>
					</Button>
				) : null}
				<Button
					variant="ink"
					className="min-w-0 flex-1 basis-48"
					onClick={onOpen}
				>
					{action}
				</Button>
			</div>
		</li>
	);
}
