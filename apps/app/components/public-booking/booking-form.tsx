"use client";

import ArrowLeft from "@carbon/icons-react/es/ArrowLeft";
import Copy from "@carbon/icons-react/es/Copy";
import { Button } from "@crm/ui/components/button";
import { Checkbox } from "@crm/ui/components/checkbox";
import { ChoiceCard, ChoiceCards } from "@crm/ui/components/choice-cards";
import { Field, FieldGroup, FieldLabel } from "@crm/ui/components/field";
import { Icon } from "@crm/ui/components/icon";
import { Input } from "@crm/ui/components/input";
import { Skeleton } from "@crm/ui/components/skeleton";
import { Textarea } from "@crm/ui/components/textarea";
import { VehicleImage } from "@crm/ui/components/vehicle-image";
import { formatMoney } from "@crm/ui/lib/format";
import { useMutation, useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useParams } from "next/navigation";
import { parseAsString, useQueryState } from "nuqs";
import { type ReactNode, useId, useState } from "react";
import { toast } from "sonner";
import { LocalDay } from "@/components/local-date-time";
import { t } from "@/lib/i18n";
import { useTRPC } from "@/lib/trpc/client";
import {
	AgencyContact,
	PublicMessage,
	PublicShell,
	StayPicker,
	stayDays,
	useStay,
} from "./shared";
import { depositLabel, vehicleName, vehicleSummary } from "./vehicle-card";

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

const CONTACT_FIELDS = [
	{
		key: "firstName",
		label: t.publicPage.prenom,
		type: "text",
		fill: "given-name",
		mode: "text",
		required: true,
	},
	{
		key: "lastName",
		label: t.publicPage.nom,
		type: "text",
		fill: "family-name",
		mode: "text",
		required: true,
	},
	{
		key: "phone",
		label: t.publicPage.telephone,
		type: "tel",
		fill: "tel",
		mode: "tel",
		required: true,
	},
	{
		key: "email",
		label: t.publicPage.email,
		type: "email",
		fill: "email",
		mode: "email",
		required: false,
	},
] as const;

function FormSection({
	title,
	children,
}: {
	title: string;
	children: ReactNode;
}) {
	return (
		<fieldset className="flex flex-col gap-4">
			<legend className="pb-4 font-semibold text-xl leading-8">{title}</legend>
			{children}
		</fieldset>
	);
}

function SummaryRow({ label, value }: { label: string; value: ReactNode }) {
	return (
		<div className="flex justify-between gap-4">
			<dt className="text-muted-foreground">{label}</dt>
			<dd className="text-right font-numeric">{value}</dd>
		</div>
	);
}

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
		placeholderData: (previous) => previous,
		retry: false,
	});
	const send = useMutation(trpc.publicBooking.request.mutationOptions());
	const data = query.data;

	const airport = pickupPlace === "AIRPORT" || returnPlace === "AIRPORT";
	const money = (cents: number) =>
		formatMoney(cents, data?.vehicle.currency ?? "XOF");
	const fee = data?.agency.airportDeliveryFeeCents ?? 0;
	const airportOffered = fee === 0 || data?.vehicle.currency === "XOF";
	const driverCents =
		data && withDriver && stay.complete
			? data.vehicle.driverDailyCents * stayDays(stay.from, stay.to)
			: 0;
	const total =
		data && data.vehicle.estimateCents !== null
			? data.vehicle.estimateCents + driverCents + (airport ? fee : 0)
			: null;

	if (send.data) {
		return (
			<Confirmation
				code={send.data.trackingCode}
				agency={data?.agency}
				vehicle={data ? vehicleName(data.vehicle) : ""}
				from={stay.from}
				to={stay.to}
				total={total === null ? null : money(total)}
				slug={slug}
			/>
		);
	}

	if (ready && query.isPending) {
		return (
			<PublicShell>
				<Skeleton className="h-24 w-full" />
				<Skeleton className="h-64 w-full" />
			</PublicShell>
		);
	}

	if (ready && !data && query.error) {
		return (
			<PublicShell>
				<PublicMessage
					title={
						query.error.data ? query.error.message : t.publicPage.erreurReseau
					}
					actions={
						<Button asChild variant="outline" size="lg">
							<Link href={`/a/${slug}`}>{t.publicPage.retourCatalogue}</Link>
						</Button>
					}
				/>
			</PublicShell>
		);
	}

	const set = (key: keyof typeof EMPTY) => (value: string) =>
		setValues((current) => ({ ...current, [key]: value }));
	const places = [
		{
			key: "pickup",
			label: t.publicPage.ouRecuperer,
			value: pickupPlace,
			change: setPickupPlace,
		},
		{
			key: "return",
			label: t.publicPage.ouRendre,
			value: returnPlace,
			change: setReturnPlace,
		},
	];
	const agencyPlace = [data?.agency.district, t.publicPage.gratuit]
		.filter(Boolean)
		.join(", ");
	const airportPlace =
		fee > 0 ? t.publicPage.supplement(money(fee)) : t.publicPage.gratuit;
	const unavailable = data?.available === false;
	const sendError = send.error
		? send.error.data
			? send.error.message
			: t.publicPage.erreurReseau
		: null;

	const submitBlock = (
		<div className="flex flex-col gap-2">
			<p className="text-muted-foreground text-sm">
				{t.publicPage.aucunPaiement}
			</p>
			<Button
				type="submit"
				form={`${id}-form`}
				size="lg"
				pending={send.isPending}
				disabled={!ready || unavailable || !consent}
			>
				{t.publicPage.envoyer}
			</Button>
		</div>
	);

	const summary = (
		<section
			aria-labelledby={`${id}-summary`}
			className="flex flex-col gap-4 rounded-xl bg-card p-4"
		>
			<h2 id={`${id}-summary`} className="font-semibold">
				{t.publicPage.recapitulatif}
			</h2>
			{data ? (
				<div className="flex items-center gap-4">
					<VehicleImage
						vehicle={data.vehicle}
						name={vehicleName(data.vehicle)}
						size="row"
						sizes="96px"
					/>
					<p className="font-medium">{vehicleName(data.vehicle)}</p>
				</div>
			) : null}
			<dl className="flex flex-col gap-2 text-sm">
				{stay.complete ? (
					<SummaryRow
						label={t.publicPage.dates}
						value={
							<>
								<LocalDay date={stay.from} /> – <LocalDay date={stay.to} />
							</>
						}
					/>
				) : null}
				{data && data.vehicle.estimateCents !== null ? (
					<SummaryRow
						label={t.publicPage.pourNJours(stay.days)}
						value={money(data.vehicle.estimateCents)}
					/>
				) : null}
				{driverCents > 0 ? (
					<SummaryRow
						label={t.publicPage.avecChauffeur}
						value={money(driverCents)}
					/>
				) : null}
				{airport && fee > 0 ? (
					<SummaryRow
						label={t.publicPage.livraisonAeroport}
						value={money(fee)}
					/>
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
			{data ? (
				<p className="text-muted-foreground text-sm">
					{depositLabel(data.vehicle)}
				</p>
			) : null}
		</section>
	);

	return (
		<PublicShell agency={data?.agency}>
			<div className="flex items-center gap-2">
				<Button asChild variant="chip" size="icon">
					<Link
						href={`/a/${slug}${stay.query}`}
						aria-label={t.publicPage.retourCatalogue}
					>
						<Icon icon={ArrowLeft} />
					</Link>
				</Button>
				<h1 className="font-semibold">{t.publicPage.formulaire}</h1>
			</div>

			<div className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1fr)_22rem]">
				<form
					id={`${id}-form`}
					className="flex max-w-160 flex-col gap-12"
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
					<section
						aria-label={t.publicPage.etapeDates}
						className="flex flex-col gap-4 rounded-xl bg-panel p-4 text-panel-foreground md:p-6"
					>
						{data ? (
							<>
								<VehicleImage
									vehicle={data.vehicle}
									name={vehicleName(data.vehicle)}
									size="bare"
									priority
									sizes="(min-width: 1024px) 640px, 100vw"
								/>
								<div className="flex flex-col gap-1">
									<h2 className="wrap-break-word font-semibold text-display">
										{vehicleName(data.vehicle)}
									</h2>
									<p className="text-muted-foreground">
										{vehicleSummary(data.vehicle)}
									</p>
								</div>
							</>
						) : null}
						<StayPicker />
						{!ready ? (
							<p className="text-muted-foreground text-sm">
								{t.publicPage.choisirVehicule}
							</p>
						) : null}
						{unavailable ? (
							<p role="alert" className="text-sm text-status-error">
								{t.publicPage.pasLibre}
							</p>
						) : null}
					</section>

					<FormSection title={t.publicPage.etapeHeures}>
						<div className="grid grid-cols-2 gap-2 sm:gap-4">
							<Field>
								<FieldLabel htmlFor={`${id}-pickupTime`}>
									{t.publicPage.heureDepart}
								</FieldLabel>
								<Input
									id={`${id}-pickupTime`}
									type="time"
									autoComplete="off"
									value={values.pickupTime}
									onChange={(event) => set("pickupTime")(event.target.value)}
								/>
							</Field>
							<Field>
								<FieldLabel htmlFor={`${id}-returnTime`}>
									{t.publicPage.heureRetour}
								</FieldLabel>
								<Input
									id={`${id}-returnTime`}
									type="time"
									autoComplete="off"
									value={values.returnTime}
									onChange={(event) => set("returnTime")(event.target.value)}
								/>
							</Field>
						</div>
					</FormSection>

					{places.map((place) => (
						<FormSection key={place.key} title={place.label}>
							<ChoiceCards
								aria-label={place.label}
								value={place.value}
								onValueChange={(next) => place.change(next as Place)}
							>
								<ChoiceCard
									value="AGENCY"
									title={t.publicPage.agence}
									description={agencyPlace}
								/>
								{airportOffered ? (
									<ChoiceCard
										value="AIRPORT"
										title={t.publicPage.aeroport}
										description={airportPlace}
									/>
								) : null}
							</ChoiceCards>
						</FormSection>
					))}

					{airport ? (
						<Field>
							<FieldLabel htmlFor={`${id}-flight`}>
								{t.publicPage.vol}
							</FieldLabel>
							<Input
								id={`${id}-flight`}
								required
								autoComplete="off"
								autoCapitalize="characters"
								value={values.flightNumber}
								onChange={(event) => set("flightNumber")(event.target.value)}
							/>
						</Field>
					) : null}

					<FormSection title={t.publicPage.etapeChauffeur}>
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
					</FormSection>

					<FormSection title={t.publicPage.etapeCoordonnees}>
						<FieldGroup>
							{CONTACT_FIELDS.map((field) => (
								<Field key={field.key}>
									<FieldLabel htmlFor={`${id}-${field.key}`}>
										{field.label}
									</FieldLabel>
									<Input
										id={`${id}-${field.key}`}
										type={field.type}
										inputMode={field.mode}
										autoComplete={field.fill}
										required={field.required}
										value={values[field.key]}
										onChange={(event) => set(field.key)(event.target.value)}
									/>
								</Field>
							))}
						</FieldGroup>
						<p className="text-muted-foreground text-sm">
							{t.publicPage.piecesAuComptoir}
						</p>
					</FormSection>

					<FormSection title={t.publicPage.etapeNote}>
						<Field>
							<FieldLabel htmlFor={`${id}-note`}>
								{t.publicPage.note}
							</FieldLabel>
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
					</FormSection>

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

					{sendError ? (
						<p role="alert" className="text-sm text-status-error">
							{sendError}
						</p>
					) : null}
					<div className="max-lg:hidden">{submitBlock}</div>
				</form>

				<aside className="hidden flex-col gap-4 lg:sticky lg:top-4 lg:flex lg:self-start">
					{summary}
				</aside>
			</div>

			<div className="h-48 lg:hidden" aria-hidden="true" />
			<div className="fixed inset-x-0 bottom-0 z-30 flex flex-col gap-2 rounded-t-xl bg-card px-4 pt-4 pb-safe-footer lg:hidden">
				{total === null || !data ? null : (
					<div className="flex items-end justify-between gap-4">
						<div className="flex min-w-0 flex-col">
							<span className="text-muted-foreground text-xs leading-4">
								{t.publicPage.pourNJours(stay.days)}
							</span>
							<span className="wrap-break-word font-numeric font-semibold text-2xl leading-8">
								{money(total)}
							</span>
						</div>
						<span className="max-w-40 text-right text-muted-foreground text-xs leading-4">
							{depositLabel(data.vehicle)}
						</span>
					</div>
				)}
				<Button
					type="submit"
					form={`${id}-form`}
					size="lg"
					pending={send.isPending}
					disabled={!ready || unavailable || !consent}
				>
					{t.publicPage.envoyer}
				</Button>
				<p className="text-center text-muted-foreground text-xs leading-4">
					{t.publicPage.aucunPaiement}
				</p>
			</div>
		</PublicShell>
	);
}

function Confirmation({
	code,
	agency,
	vehicle,
	from,
	to,
	total,
	slug,
}: {
	code: string;
	agency: Parameters<typeof PublicShell>[0]["agency"];
	vehicle: string;
	from: string;
	to: string;
	total: string | null;
	slug: string;
}) {
	return (
		<PublicShell agency={agency}>
			<section className="flex max-w-160 flex-col gap-8">
				<div className="flex flex-col gap-2">
					<h2 className="font-semibold text-display">{t.publicPage.envoyee}</h2>
					<p className="text-muted-foreground">{t.publicPage.aucunPaiement}</p>
				</div>

				<div className="flex flex-col gap-2 rounded-xl bg-card p-4">
					<p className="text-muted-foreground text-sm">{t.publicPage.code}</p>
					<div className="flex flex-wrap items-center gap-4">
						<p className="font-numeric font-semibold text-display tracking-normal">
							{code}
						</p>
						<Button
							variant="outline"
							size="lg"
							onClick={() => {
								navigator.clipboard
									.writeText(code)
									.then(() => toast.success(t.publicPage.copie))
									.catch(() => toast.error(t.publicPage.copieImpossible));
							}}
						>
							<Icon icon={Copy} data-icon="inline-start" />
							{t.publicPage.copier}
						</Button>
					</div>
					<p className="text-sm">{t.publicPage.conservez}</p>
				</div>

				<div className="flex flex-col gap-2">
					<h3 className="font-semibold text-xl leading-8">
						{t.publicPage.etEnsuite}
					</h3>
					<ol className="flex list-decimal flex-col gap-2 pl-6">
						{t.publicPage.etapesSuite.map((line) => (
							<li key={line}>{line}</li>
						))}
					</ol>
				</div>

				<dl className="flex flex-col gap-2 rounded-xl bg-card p-4 text-sm">
					<SummaryRow label={t.publicPage.vehicule} value={vehicle} />
					{from && to ? (
						<SummaryRow
							label={t.publicPage.dates}
							value={
								<>
									<LocalDay date={from} /> – <LocalDay date={to} />
								</>
							}
						/>
					) : null}
					{total ? (
						<SummaryRow label={t.publicPage.total} value={total} />
					) : null}
				</dl>

				{agency ? (
					<div className="flex flex-col gap-2">
						<h3 className="font-semibold">{t.publicPage.contacterLAgence}</h3>
						<AgencyContact phone={agency.phone} />
					</div>
				) : null}

				<Button asChild variant="ghost" size="lg" className="self-start">
					<Link href={`/a/${slug}`}>{t.publicPage.retourCatalogue}</Link>
				</Button>
			</section>
		</PublicShell>
	);
}
