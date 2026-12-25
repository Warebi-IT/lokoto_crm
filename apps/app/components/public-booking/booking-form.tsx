"use client";

import { Button } from "@crm/ui/components/button";
import { Checkbox } from "@crm/ui/components/checkbox";
import { Field, FieldGroup, FieldLabel } from "@crm/ui/components/field";
import { Input } from "@crm/ui/components/input";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@crm/ui/components/select";
import { Spinner } from "@crm/ui/components/spinner";
import { Textarea } from "@crm/ui/components/textarea";
import { formatMoney } from "@crm/ui/lib/format";
import { useMutation, useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useParams } from "next/navigation";
import { parseAsString, useQueryState } from "nuqs";
import { useId, useState } from "react";
import { t } from "@/lib/i18n";
import { useTRPC } from "@/lib/trpc/client";
import { PublicShell, StayPicker, useStay } from "./shared";
import { VehicleCard } from "./vehicle-card";

type Place = "AGENCY" | "AIRPORT";

const EMPTY = {
	firstName: "",
	lastName: "",
	phone: "",
	email: "",
	pickupTime: "",
	returnTime: "",
	flightNumber: "",
	note: "",
	company: "",
};

const TEXT_FIELDS = [
	{
		key: "firstName",
		label: t.publicPage.prenom,
		type: "text",
		fill: "given-name",
	},
	{
		key: "lastName",
		label: t.publicPage.nom,
		type: "text",
		fill: "family-name",
	},
	{ key: "phone", label: t.publicPage.telephone, type: "tel", fill: "tel" },
	{ key: "email", label: t.publicPage.email, type: "email", fill: "email" },
	{
		key: "pickupTime",
		label: t.publicPage.heureDepart,
		type: "time",
		fill: "off",
	},
	{
		key: "returnTime",
		label: t.publicPage.heureRetour,
		type: "time",
		fill: "off",
	},
] as const;

export function BookingForm() {
	const trpc = useTRPC();
	const { slug } = useParams<{ slug: string }>();
	const stay = useStay();
	const [vehicleId] = useQueryState("vehicule", parseAsString.withDefault(""));
	const id = useId();
	const [values, setValues] = useState(EMPTY);
	const [pickupPlace, setPickupPlace] = useState<Place>("AGENCY");
	const [returnPlace, setReturnPlace] = useState<Place>("AGENCY");
	const [withDriver, setWithDriver] = useState(false);
	const [consent, setConsent] = useState(false);
	const ready = stay.complete && vehicleId !== "";
	const query = useQuery({
		...trpc.publicBooking.vehicle.queryOptions({
			slug,
			vehicleId,
			...stay.input,
		}),
		enabled: ready,
		retry: false,
	});
	const send = useMutation(trpc.publicBooking.request.mutationOptions());

	if (send.data) {
		return (
			<PublicShell agency={query.data?.agency}>
				<h2 className="font-semibold text-lg">{t.publicPage.envoyee}</h2>
				<p>{t.publicPage.code}</p>
				<p className="font-mono text-2xl">{send.data.trackingCode}</p>
				<p className="text-muted-foreground">{t.publicPage.conservez}</p>
				<Button asChild variant="outline" className="self-start">
					<Link href={`/a/${slug}`}>{t.publicPage.retourCatalogue}</Link>
				</Button>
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

	const airport = pickupPlace === "AIRPORT" || returnPlace === "AIRPORT";
	const money = (cents: number) =>
		formatMoney(cents, data?.vehicle.currency ?? "XOF");
	const fee = data?.agency.airportDeliveryFeeCents ?? 0;
	const airportOffered = fee === 0 || data?.vehicle.currency === "XOF";
	const total =
		data && data.vehicle.estimateCents !== null
			? data.vehicle.estimateCents +
				(withDriver
					? data.vehicle.driverDailyCents *
						((Date.parse(stay.to) - Date.parse(stay.from)) / 86_400_000)
					: 0) +
				(airport ? fee : 0)
			: null;
	const set = (key: keyof typeof EMPTY) => (value: string) =>
		setValues((current) => ({ ...current, [key]: value }));
	const places = [
		{
			key: "pickup",
			label: t.publicPage.lieuDepart,
			value: pickupPlace,
			change: setPickupPlace,
		},
		{
			key: "return",
			label: t.publicPage.lieuRetour,
			value: returnPlace,
			change: setReturnPlace,
		},
	];

	return (
		<PublicShell agency={data?.agency}>
			<Button asChild variant="link" className="self-start">
				<Link href={`/a/${slug}${stay.query}`}>
					{t.publicPage.retourCatalogue}
				</Link>
			</Button>
			<h2 className="font-semibold text-lg">{t.publicPage.formulaire}</h2>
			<StayPicker />
			{!ready ? (
				<p className="text-muted-foreground">{t.publicPage.choisirVehicule}</p>
			) : null}
			{query.error ? (
				<p className="text-destructive">{query.error.message}</p>
			) : null}
			{data ? <VehicleCard vehicle={data.vehicle} /> : null}
			{data && data.available === false ? (
				<p className="text-destructive">{t.publicPage.pasLibre}</p>
			) : null}

			<form
				onSubmit={(event) => {
					event.preventDefault();
					send.mutate({
						slug,
						vehicleId,
						from: stay.from,
						to: stay.to,
						firstName: values.firstName,
						lastName: values.lastName,
						phone: values.phone,
						email: values.email.trim() || undefined,
						pickupTime: values.pickupTime || undefined,
						returnTime: values.returnTime || undefined,
						pickupPlace,
						returnPlace,
						flightNumber: airport ? values.flightNumber : undefined,
						withDriver,
						consent: true,
						note: values.note.trim() || undefined,
						company: values.company || undefined,
					});
				}}
			>
				<FieldGroup>
					{TEXT_FIELDS.map((field) => (
						<Field key={field.key}>
							<FieldLabel htmlFor={`${id}-${field.key}`}>
								{field.label}
							</FieldLabel>
							<Input
								id={`${id}-${field.key}`}
								type={field.type}
								autoComplete={field.fill}
								required={
									field.key === "firstName" ||
									field.key === "lastName" ||
									field.key === "phone"
								}
								value={values[field.key]}
								onChange={(event) => set(field.key)(event.target.value)}
							/>
						</Field>
					))}

					{places.map((place) => (
						<Field key={place.key}>
							<FieldLabel htmlFor={`${id}-${place.key}`}>
								{place.label}
							</FieldLabel>
							<Select
								value={place.value}
								onValueChange={(next) => place.change(next as Place)}
							>
								<SelectTrigger id={`${id}-${place.key}`} className="w-full">
									<SelectValue />
								</SelectTrigger>
								<SelectContent>
									<SelectItem value="AGENCY">{t.publicPage.agence}</SelectItem>
									{airportOffered ? (
										<SelectItem value="AIRPORT">
											{t.publicPage.aeroport}
										</SelectItem>
									) : null}
								</SelectContent>
							</Select>
						</Field>
					))}

					{airport ? (
						<Field>
							<FieldLabel htmlFor={`${id}-flight`}>
								{t.publicPage.vol}
							</FieldLabel>
							<Input
								id={`${id}-flight`}
								required
								value={values.flightNumber}
								onChange={(event) => set("flightNumber")(event.target.value)}
							/>
							{fee > 0 ? (
								<p className="text-muted-foreground text-sm">
									{t.publicPage.fraisAeroport(money(fee))}
								</p>
							) : null}
						</Field>
					) : null}

					<Field orientation="horizontal">
						<Checkbox
							id={`${id}-driver`}
							checked={withDriver}
							onCheckedChange={(checked) => setWithDriver(checked === true)}
						/>
						<FieldLabel htmlFor={`${id}-driver`}>
							{t.publicPage.chauffeur}
							{data && data.vehicle.driverDailyCents > 0
								? ` (${t.publicPage.chauffeurPrix(money(data.vehicle.driverDailyCents))})`
								: null}
						</FieldLabel>
					</Field>

					<Field>
						<FieldLabel htmlFor={`${id}-note`}>{t.publicPage.note}</FieldLabel>
						<Textarea
							id={`${id}-note`}
							maxLength={500}
							value={values.note}
							onChange={(event) => set("note")(event.target.value)}
						/>
					</Field>

					<Field orientation="horizontal">
						<Checkbox
							id={`${id}-consent`}
							checked={consent}
							onCheckedChange={(checked) => setConsent(checked === true)}
						/>
						<FieldLabel htmlFor={`${id}-consent`}>
							{t.publicPage.consentement}
						</FieldLabel>
					</Field>

					<div aria-hidden className="sr-only">
						<label htmlFor={`${id}-company`}>{t.publicPage.piegeLibelle}</label>
						<input
							id={`${id}-company`}
							tabIndex={-1}
							autoComplete="off"
							value={values.company}
							onChange={(event) => set("company")(event.target.value)}
						/>
					</div>

					{total === null ? null : (
						<p className="font-medium">{t.publicPage.estime(money(total))}</p>
					)}
					<p className="text-muted-foreground text-sm">
						{t.publicPage.aucunPaiement}
					</p>
					{send.error ? (
						<p className="text-destructive">{send.error.message}</p>
					) : null}
					<Button
						type="submit"
						className="self-start"
						disabled={!ready || !consent || send.isPending}
					>
						{send.isPending ? <Spinner data-icon="inline-start" /> : null}
						{t.publicPage.envoyer}
					</Button>
				</FieldGroup>
			</form>
		</PublicShell>
	);
}
