"use client";

import { DatePicker } from "@crm/ui/components/date-picker";
import { Field, FieldLabel } from "@crm/ui/components/field";
import { toDay } from "@crm/ui/lib/format";
import { useQueryStates } from "nuqs";
import { type ReactNode, useId } from "react";
import { t } from "@/lib/i18n";
import { stayParsers } from "@/lib/public-booking-params";
import type { RouterOutputs } from "@/lib/trpc/types";

export type PublicAgency = RouterOutputs["publicBooking"]["agency"]["agency"];

export function useStay() {
	const [{ from, to }, setStay] = useQueryStates(stayParsers);
	const complete = from !== "" && to !== "" && from < to;

	return {
		from,
		to,
		setStay,
		input: complete ? { from, to } : {},
		complete,
		query: complete ? `?from=${from}&to=${to}` : "",
	};
}

export function StayPicker() {
	const { from, to, setStay } = useStay();
	const fromId = useId();
	const toId = useId();
	const today = toDay(new Date());
	const dayAfter = (value: string) => {
		const [year = 0, month = 1, day = 1] = value.split("-").map(Number);
		return toDay(new Date(year, month - 1, day + 1));
	};

	return (
		<div className="flex flex-col gap-3 sm:flex-row">
			<Field>
				<FieldLabel htmlFor={fromId}>{t.publicPage.depart}</FieldLabel>
				<DatePicker
					id={fromId}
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

export function PublicShell({
	agency,
	children,
}: {
	agency?: PublicAgency;
	children: ReactNode;
}) {
	const place = [agency?.address, agency?.district, agency?.city]
		.filter(Boolean)
		.join(", ");

	return (
		<main className="mx-auto flex w-full max-w-3xl flex-col gap-6 p-4 sm:p-6">
			{agency ? (
				<header className="flex flex-col gap-1 border-b pb-4">
					<h1 className="font-semibold text-2xl">{agency.name}</h1>
					{place ? <p className="text-muted-foreground">{place}</p> : null}
					{agency.phone ? (
						<p className="text-muted-foreground">
							{t.publicPage.telephone} :{" "}
							<a className="underline" href={`tel:${agency.phone}`}>
								{agency.phone}
							</a>
						</p>
					) : null}
					{agency.openingHours ? (
						<p className="whitespace-pre-line text-muted-foreground">
							{t.publicPage.horaires} : {agency.openingHours}
						</p>
					) : null}
				</header>
			) : null}
			{children}
		</main>
	);
}
