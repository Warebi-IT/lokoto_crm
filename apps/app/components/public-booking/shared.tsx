"use client";

import Chat from "@carbon/icons-react/es/Chat";
import Phone from "@carbon/icons-react/es/Phone";
import { Button } from "@crm/ui/components/button";
import { DatePicker } from "@crm/ui/components/date-picker";
import { Field, FieldLabel } from "@crm/ui/components/field";
import { Icon } from "@crm/ui/components/icon";
import { initialsFromName, toDay } from "@crm/ui/lib/format";
import Image from "next/image";
import { useQueryStates } from "nuqs";
import { type ReactNode, useId } from "react";
import { t } from "@/lib/i18n";
import { isOptimizedImage } from "@/lib/image-host";
import { stayParsers } from "@/lib/public-booking-params";
import { stayInput } from "@/lib/public-stay";
import type { RouterOutputs } from "@/lib/trpc/types";
import { telLink, whatsappLink } from "@/lib/whatsapp";

export type PublicAgency = RouterOutputs["publicBooking"]["agency"]["agency"];

export function stayDays(from: string, to: string): number {
	return Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000);
}

export function useStay() {
	const [{ from, to }, setStay] = useQueryStates(stayParsers);
	const complete = from !== "" && to !== "" && from < to;

	return {
		from,
		to,
		setStay,
		input: stayInput(from, to),
		complete,
		days: complete ? stayDays(from, to) : 0,
		query: complete ? `?from=${from}&to=${to}` : "",
	};
}

export const STAY_FROM_ID = "depart";

export function StayPicker({ onPrimary = false }: { onPrimary?: boolean }) {
	const { from, to, setStay } = useStay();
	const toId = useId();
	const today = toDay(new Date());
	const dayAfter = (value: string) => {
		const [year = 0, month = 1, day = 1] = value.split("-").map(Number);
		return toDay(new Date(year, month - 1, day + 1));
	};

	return (
		<div
			data-on-primary={onPrimary || undefined}
			className="grid grid-cols-2 gap-2 data-on-primary:grid-cols-1 sm:gap-4 data-on-primary:sm:grid-cols-2 data-on-primary:lg:grid-cols-1"
		>
			<Field>
				<FieldLabel
					htmlFor={STAY_FROM_ID}
					data-on-primary={onPrimary || undefined}
					className="data-on-primary:text-primary-foreground"
				>
					{onPrimary ? t.publicPage.departCourt : t.publicPage.depart}
				</FieldLabel>
				<DatePicker
					short
					id={STAY_FROM_ID}
					min={today}
					value={from}
					onChange={(next) =>
						void setStay(
							to !== "" && next !== "" && to <= next
								? { from: next, to: "" }
								: { from: next },
						)
					}
				/>
			</Field>
			<Field>
				<FieldLabel
					htmlFor={toId}
					data-on-primary={onPrimary || undefined}
					className="data-on-primary:text-primary-foreground"
				>
					{onPrimary ? t.publicPage.retourCourt : t.publicPage.retour}
				</FieldLabel>
				<DatePicker
					short
					id={toId}
					min={from ? dayAfter(from) : dayAfter(today)}
					value={to}
					onChange={(next) => void setStay({ to: next })}
				/>
			</Field>
		</div>
	);
}

export function StickyStay({ children }: { children?: ReactNode }) {
	return (
		<section
			aria-label={t.publicPage.vosDates}
			className="sticky top-0 z-20 -mx-4 border-b bg-background px-4 py-2 sm:-mx-6 sm:px-6"
		>
			<div className="flex flex-col gap-2">
				<StayPicker />
				{children}
			</div>
		</section>
	);
}

export function focusStay() {
	const input = document.getElementById(STAY_FROM_ID);
	input?.scrollIntoView({ block: "center" });
	input?.focus();
}

export function AgencyContact({ phone }: { phone: string | null | undefined }) {
	const call = telLink(phone);
	const whatsapp = whatsappLink(phone);
	if (!call && !whatsapp) return null;

	return (
		<div className="flex flex-wrap gap-2">
			{call ? (
				<Button asChild variant="secondary">
					<a href={call}>
						<Icon icon={Phone} data-icon="inline-start" />
						{t.publicPage.appeler}
					</a>
				</Button>
			) : null}
			{whatsapp ? (
				<Button asChild variant="ink">
					<a href={whatsapp} target="_blank" rel="noreferrer">
						<Icon icon={Chat} data-icon="inline-start" />
						{t.publicPage.whatsapp}
					</a>
				</Button>
			) : null}
		</div>
	);
}

function AgencyMark({ agency }: { agency: PublicAgency }) {
	if (agency.logo) {
		return (
			<span className="relative flex size-12 shrink-0 overflow-hidden rounded-lg bg-card">
				<Image
					src={agency.logo}
					alt=""
					fill
					sizes="48px"
					priority
					unoptimized={!isOptimizedImage(agency.logo)}
					className="object-contain"
				/>
			</span>
		);
	}

	return (
		<span
			aria-hidden="true"
			className="flex size-12 shrink-0 items-center justify-center rounded-lg bg-ink font-semibold text-ink-foreground text-sm"
		>
			{initialsFromName(agency.name)}
		</span>
	);
}

function AgencyHeader({ agency }: { agency: PublicAgency }) {
	const place = [agency.district, agency.city].filter(Boolean).join(", ");

	return (
		<header className="mt-4 flex flex-wrap items-center justify-between gap-4 rounded-xl bg-card p-2 pr-4 md:mt-4 md:p-2">
			<div className="flex min-w-0 items-center gap-4">
				<AgencyMark agency={agency} />
				<div className="flex min-w-0 flex-col">
					<p className="wrap-break-word font-semibold text-base leading-6">
						{agency.name}
					</p>
					{place ? (
						<p className="text-muted-foreground text-xs leading-4">{place}</p>
					) : null}
				</div>
			</div>
			<div className="flex flex-wrap items-center gap-4">
				{agency.openingHours ? (
					<p className="max-w-xs whitespace-pre-line text-muted-foreground text-sm">
						{agency.openingHours}
					</p>
				) : null}
				<AgencyContact phone={agency.phone} />
			</div>
		</header>
	);
}

export function PublicShell({
	agency,
	children,
}: {
	agency?: PublicAgency;
	children: ReactNode;
}) {
	return (
		<div className="theme-light flex min-h-svh flex-col bg-background text-base text-foreground">
			<main
				id="contenu"
				className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 px-4 pb-12 sm:px-6 md:pb-16"
			>
				{agency ? <AgencyHeader agency={agency} /> : <div className="pt-6" />}
				{children}
			</main>
			<footer className="mx-auto flex w-full max-w-6xl flex-wrap justify-between gap-4 px-4 pt-4 pb-safe-footer text-muted-foreground text-sm sm:px-6">
				{agency ? (
					<span>
						{[agency.name, agency.address, agency.district, agency.city]
							.filter(Boolean)
							.join(", ")}
					</span>
				) : (
					<span />
				)}
				<span>{t.publicPage.propulsePar}</span>
			</footer>
		</div>
	);
}

export function PublicMessage({
	title,
	children,
	actions,
}: {
	title: string;
	children?: ReactNode;
	actions?: ReactNode;
}) {
	return (
		<section className="flex flex-col gap-4 rounded-xl bg-card p-4 md:p-6">
			<h2 className="font-semibold text-xl leading-8">{title}</h2>
			{children}
			{actions ? <div className="flex flex-wrap gap-2">{actions}</div> : null}
		</section>
	);
}
