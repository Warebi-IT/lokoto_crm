"use client";

import ArrowRight from "@carbon/icons-react/es/ArrowRight";
import { Icon } from "@crm/ui/components/icon";
import { Skeleton } from "@crm/ui/components/skeleton";
import { StatusIndicator } from "@crm/ui/components/status-indicator";
import { VehicleImage } from "@crm/ui/components/vehicle-image";
import {
	APP_LOCALE,
	APP_TIME_ZONE,
	formatMoney,
	formatPercent,
} from "@crm/ui/lib/format";
import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import type { ReactNode } from "react";
import { useOpenRecord } from "@/components/crm/record-sheet/record-stack";
import { LocalDateTime } from "@/components/local-date-time";
import { t } from "@/lib/i18n";
import { useTRPC } from "@/lib/trpc/client";
import { useWorkspaceUrl } from "@/lib/use-workspace-url";
import { type ExpiringItem, useHomeData } from "./home-data";

const SHORT_DAY = { day: "numeric", month: "short" } as const;
const SHOWN = 3;

function SectionLink({
	href,
	children,
}: {
	href: string;
	children: ReactNode;
}) {
	return (
		<Link
			href={href}
			className="inline-flex min-h-12 shrink-0 items-center gap-2 rounded-full font-medium text-primary-text outline-hidden focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-ring focus-visible:outline-offset-2"
		>
			{children}
			<Icon icon={ArrowRight} className="size-4" />
		</Link>
	);
}

export function HomePapers() {
	const { expiring } = useHomeData();
	const openRecord = useOpenRecord();
	const workspaceUrl = useWorkspaceUrl();

	if (!expiring.data) return <Skeleton className="min-h-72 rounded-xl" />;

	const items = expiring.data.slice(0, SHOWN);

	return (
		<section
			aria-labelledby="home-papers"
			className="flex min-w-0 flex-col gap-4 rounded-xl bg-card p-4 md:p-6"
		>
			<header className="flex flex-wrap items-center justify-between gap-x-4">
				<h2 id="home-papers" className="font-semibold text-xl leading-8">
					{t.home.papiers}
				</h2>
				{expiring.data.length > 0 ? (
					<SectionLink href={workspaceUrl("/vehicles")}>
						{t.home.voirLes(expiring.data.length)}
					</SectionLink>
				) : null}
			</header>
			{items.length === 0 ? (
				<p className="text-muted-foreground">{t.home.aucunPapier}</p>
			) : (
				<ul className="flex flex-col">
					{items.map((item) => (
						<li key={`${item.vehicleId}-${item.field}`}>
							<button
								type="button"
								onClick={() =>
									openRecord({ kind: "vehicle", id: item.vehicleId })
								}
								className="flex w-full min-w-0 items-center gap-4 rounded-lg py-2 text-left outline-hidden focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-ring focus-visible:outline-offset-2"
							>
								<VehicleImage
									vehicle={item.visual}
									name={item.name}
									size="row"
									sizes="88px"
									className="w-16 sm:w-22"
								/>
								<span className="flex min-w-0 flex-1 flex-col">
									<span className="truncate font-medium">{item.name}</span>
									<span className="truncate text-muted-foreground text-xs leading-4">
										{t.fleet.echeance[item.field]}
									</span>
									<span className="mt-1 flex sm:hidden">
										<Expiry item={item} />
									</span>
								</span>
								<span className="hidden shrink-0 sm:flex">
									<Expiry item={item} />
								</span>
							</button>
						</li>
					))}
				</ul>
			)}
		</section>
	);
}

function Expiry({ item }: { item: ExpiringItem }) {
	return (
		<StatusIndicator
			tone={item.expired ? "error" : "warning"}
			label={
				<>
					{item.expired ? `${t.home.echueLe} ` : null}
					<LocalDateTime date={item.expiresAt} options={SHORT_DAY} />
				</>
			}
		/>
	);
}

function monthName(): string {
	return new Intl.DateTimeFormat(APP_LOCALE, {
		timeZone: APP_TIME_ZONE,
		month: "long",
	}).format(new Date());
}

export function HomeMonth() {
	const trpc = useTRPC();
	const workspaceUrl = useWorkspaceUrl();
	const kpis = useQuery(trpc.dashboard.kpis.queryOptions({ period: "month" }));
	const month = monthName();

	if (!kpis.data) return <Skeleton className="min-h-72 rounded-xl" />;

	const data = kpis.data;
	const money = (cents: number) => formatMoney(cents, data.currency);
	const rows = [
		{ label: t.home.facture, value: money(data.billedCents) },
		{ label: t.home.resteAEncaisser, value: money(data.unpaid.cents) },
		{
			label: t.home.occupation,
			value:
				data.occupancy.rate === null ? "—" : formatPercent(data.occupancy.rate),
		},
	];

	return (
		<section
			aria-labelledby="home-month"
			className="flex min-w-0 flex-col gap-4 rounded-xl bg-card p-4 md:p-6"
		>
			<header className="flex items-center justify-between gap-4">
				<h2
					id="home-month"
					className="font-semibold text-xl leading-8"
					suppressHydrationWarning
				>
					{month.charAt(0).toUpperCase() + month.slice(1)}
				</h2>
				<SectionLink href={workspaceUrl("/finance")}>
					{t.home.voirLesFinances}
				</SectionLink>
			</header>
			<div className="flex min-w-0 flex-col gap-1">
				<p className="min-w-0 wrap-break-word font-numeric font-semibold text-figure md:text-figure-lg">
					{money(data.collectedCents)}
				</p>
				<p className="text-muted-foreground" suppressHydrationWarning>
					{t.home.encaissesDepuis(month)}
				</p>
			</div>
			<dl className="flex flex-col">
				{rows.map((row) => (
					<div
						key={row.label}
						className="flex min-w-0 flex-wrap items-baseline justify-between gap-x-4 border-border border-t py-2"
					>
						<dt className="text-muted-foreground">{row.label}</dt>
						<dd className="font-numeric font-semibold">{row.value}</dd>
					</div>
				))}
			</dl>
		</section>
	);
}
