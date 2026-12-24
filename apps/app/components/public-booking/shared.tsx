"use client";

import { Field, FieldLabel } from "@crm/ui/components/field";
import { Input } from "@crm/ui/components/input";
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
	const today = new Date().toISOString().slice(0, 10);

	return (
		<div className="flex flex-col gap-3 sm:flex-row">
			<Field>
				<FieldLabel htmlFor={fromId}>{t.publicPage.depart}</FieldLabel>
				<Input
					id={fromId}
					type="date"
					min={today}
					value={from}
					onChange={(event) => void setStay({ from: event.target.value })}
				/>
			</Field>
			<Field>
				<FieldLabel htmlFor={toId}>{t.publicPage.retour}</FieldLabel>
				<Input
					id={toId}
					type="date"
					min={from || today}
					value={to}
					onChange={(event) => void setStay({ to: event.target.value })}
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
