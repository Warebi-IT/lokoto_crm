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
		input: complete ? { from, to } : {},
		complete,
		days: complete ? stayDays(from, to) : 0,
		query: complete ? `?from=${from}&to=${to}` : "",
	};
}

export const STAY_FROM_ID = "depart";

export function StayPicker() {
	const { from, to, setStay } = useStay();
	const toId = useId();
	const today = toDay(new Date());
	const dayAfter = (value: string) => {
		const [year = 0, month = 1, day = 1] = value.split("-").map(Number);
		return toDay(new Date(year, month - 1, day + 1));
	};

	return (
		<div className="grid grid-cols-2 gap-2 sm:gap-4">
			<Field>
				<FieldLabel htmlFor={STAY_FROM_ID}>{t.publicPage.depart}</FieldLabel>
				<DatePicker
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
				<FieldLabel htmlFor={toId}>{t.publicPage.retour}</FieldLabel>
				<DatePicker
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
				<Button asChild variant="outline" size="lg">
					<a href={call}>
						<Icon icon={Phone} data-icon="inline-start" />
						{t.publicPage.appeler}
					</a>
				</Button>
			) : null}
			{whatsapp ? (
				<Button asChild variant="outline" size="lg">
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
			<span className="relative flex size-16 shrink-0 overflow-hidden rounded-lg border bg-card">
				<Image
					src={agency.logo}
					alt=""
					fill
					sizes="64px"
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
			className="flex size-16 shrink-0 items-center justify-center rounded-lg bg-muted font-semibold text-xl"
		>
			{initialsFromName(agency.name)}
		</span>
	);
}

function AgencyHeader({ agency }: { agency: PublicAgency }) {
	const place = [agency.district, agency.city].filter(Boolean).join(", ");

	return (
		<header className="flex flex-col gap-4 pt-6 pb-4">
			<div className="flex items-start gap-4">
				<AgencyMark agency={agency} />
				<div className="flex min-w-0 flex-col gap-1">
					<h1 className="break-words font-semibold text-display">
						{agency.name}
					</h1>
					{place ? (
						<p className="text-base text-muted-foreground">{place}</p>
					) : null}
					{agency.openingHours ? (
						<p className="whitespace-pre-line text-muted-foreground text-sm">
							{t.publicPage.horaires} : {agency.openingHours}
						</p>
					) : null}
				</div>
			</div>
			<AgencyContact phone={agency.phone} />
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
			<footer className="mx-auto w-full max-w-6xl px-4 pt-4 pb-safe-footer text-muted-foreground text-sm sm:px-6">
				{t.publicPage.propulsePar}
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
		<section className="flex flex-col gap-4 rounded-xl border bg-card p-4 md:p-6">
			<h2 className="font-semibold text-xl leading-8">{title}</h2>
			{children}
			{actions ? <div className="flex flex-wrap gap-2">{actions}</div> : null}
		</section>
	);
}
