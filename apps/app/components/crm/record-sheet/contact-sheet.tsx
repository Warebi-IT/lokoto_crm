"use client";
import type { FieldValueJson } from "@crm/db/fields";
import {
	Accordion,
	AccordionContent,
	AccordionItem,
	AccordionTrigger,
} from "@crm/ui/components/accordion";
import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";
import { contactName } from "@/components/crm/contact-name";
import { FieldsCog, RecordFields } from "@/components/crm/fields/record-fields";
import {
	InlineField,
	InlineSelectField,
	savingValue,
} from "@/components/crm/inline-field";
import {
	DetailSheetBody,
	DetailSheetProperties,
	DetailSheetProperty,
	DetailSheetProse,
	DetailSheetSection,
} from "@/components/detail-sheet";
import { LocalDateTime, LocalRelativeDate } from "@/components/local-date-time";
import { t } from "@/lib/i18n";
import { savingField } from "@/lib/pending-field";
import { useCrmCache } from "@/lib/trpc/cache";
import { useTRPC } from "@/lib/trpc/client";
import type { RouterOutputs } from "@/lib/trpc/types";
import { ClientIdentity, ClientNotices } from "./client-identity";

type Contact = RouterOutputs["contacts"]["byId"];

const DATE_OPTIONS: Intl.DateTimeFormatOptions = {
	month: "short",
	day: "numeric",
	year: "numeric",
};

const GENDER_OPTIONS = [
	{ value: "H", label: t.contactSheet.homme },
	{ value: "F", label: t.contactSheet.femme },
] as const;

const _RENTAL_CONTRACT_COLUMNS = [
	{
		id: "vehicle",
		header: t.contactSheet.vehicule,
		width: "w-[26%]",
		className: "pl-6",
	},
	{ id: "role", header: t.contactSheet.role, width: "w-[16%]" },
	{ id: "status", header: t.contactSheet.statut, width: "w-[18%]" },
	{
		id: "amount",
		header: t.contactSheet.montant,
		width: "w-[16%]",
		align: "right" as const,
	},
	{ id: "dates", header: t.contactSheet.dates, width: "w-[24%]" },
];

export function ContactOverview({ contact }: { contact: Contact }) {
	const trpc = useTRPC();
	const cache = useCrmCache();

	const update = useMutation(
		trpc.contacts.update.mutationOptions({
			onSuccess: () => cache.contact(contact.id, { settle: "record" }),
			onError: (error) => toast.error(error.message),
		}),
	);

	const saveFields = (fields: Record<string, FieldValueJson>) =>
		update.mutate({ id: contact.id, data: { fields } });

	const isSavingField = savingValue(update);

	const save = (data: Record<string, string | null>) =>
		update.mutate({ id: contact.id, data });

	const isSaving = savingField(update);

	return (
		<DetailSheetBody>
			<ClientNotices contact={contact} />

			<DetailSheetSection
				title={t.contactSheet.details}
				action={<FieldsCog kind="contact" />}
			>
				<DetailSheetProperties>
					<InlineField
						label={t.contactSheet.prenom}
						value={contact.firstName}
						saving={isSaving("firstName")}
						onSave={(firstName) => firstName && save({ firstName })}
					/>
					<InlineField
						label={t.contactSheet.nom}
						value={contact.lastName}
						saving={isSaving("lastName")}
						onSave={(lastName) => save({ lastName })}
					/>
					<InlineSelectField
						label={t.contactSheet.sexe}
						value={contact.gender}
						options={[...GENDER_OPTIONS]}
						saving={isSaving("gender")}
						onSave={(gender) => save({ gender })}
					/>
					<InlineField
						label={t.contactSheet.eMail}
						value={contact.email}
						type="email"
						saving={isSaving("email")}
						onSave={(email) => save({ email })}
					/>
					<InlineField
						label={t.contactSheet.telephone}
						value={contact.phone}
						type="tel"
						saving={isSaving("phone")}
						onSave={(phone) => save({ phone })}
					/>
					<RecordFields
						fields={contact.fields}
						saving={isSavingField}
						onSave={saveFields}
					/>
				</DetailSheetProperties>
			</DetailSheetSection>

			<ClientIdentity contact={contact} />

			{contact.brief ? <Background brief={contact.brief} /> : null}

			<WeKnowThem
				relationship={contact.relationship}
				contactName={contactName(contact)}
			/>
		</DetailSheetBody>
	);
}

function Background({ brief }: { brief: NonNullable<Contact["brief"]> }) {
	const sections = brief.sections;
	const previous = sections.previousRoles ?? [];

	const lines = [
		{ label: t.contactSheet.fonctionActuelle, value: sections.currentRole },
		{ label: t.contactSheet.anciennete, value: sections.tenure },
		{ label: t.contactSheet.seniorite, value: sections.seniority },
		{ label: t.contactSheet.fonction, value: sections.function },
		{ label: t.contactSheet.localisation, value: sections.location },
	].filter((line) => Boolean(line.value));

	return (
		<DetailSheetSection
			title={t.contactSheet.profil}
			action={
				<span className="text-muted-foreground text-xs">
					{brief.sourceUrl ? (
						<a
							href={brief.sourceUrl}
							target="_blank"
							rel="noreferrer noopener"
							className="underline-offset-2 hover:underline"
						>
							{t.contactSheet.source}
						</a>
					) : null}
					{brief.sourceUrl ? " · " : null}
					<LocalDateTime date={brief.refreshedAt} options={DATE_OPTIONS} />
				</span>
			}
		>
			<DetailSheetProse>{brief.narrative}</DetailSheetProse>

			<DetailSheetProperties>
				{lines.map((line) => (
					<DetailSheetProperty key={line.label} label={line.label}>
						{line.value}
					</DetailSheetProperty>
				))}

				{previous.length > 0 ? (
					<DetailSheetProperty
						label={t.contactSheet.experiencesPrecedentes}
						wide
					>
						<PreviousRoles roles={previous} />
					</DetailSheetProperty>
				) : null}
			</DetailSheetProperties>
		</DetailSheetSection>
	);
}

function PreviousRoles({ roles }: { roles: string[] }) {
	return (
		<Accordion type="single" collapsible>
			<AccordionItem value="previous">
				<AccordionTrigger variant="subtle">
					{roles.length === 1
						? t.contactSheet.n1Poste
						: t.contactSheet.positions(roles.length)}
				</AccordionTrigger>
				<AccordionContent>
					<ul className="space-y-1">
						{roles.map((role) => (
							<li key={role}>{role}</li>
						))}
					</ul>
				</AccordionContent>
			</AccordionItem>
		</Accordion>
	);
}

function WeKnowThem({
	relationship,
	contactName: name,
}: {
	relationship: Contact["relationship"];
	contactName: string;
}) {
	const { emails, meetings, lastReplyAt, nextMeeting } = relationship;

	if (emails === 0 && meetings === 0) return null;

	const first = name.split(" ")[0] ?? name;

	return (
		<DetailSheetSection title={t.contactSheet.historiqueClient}>
			<DetailSheetProperties>
				{emails > 0 ? (
					<DetailSheetProperty label={t.contactSheet.eMails}>
						<span className="font-numeric">{emails}</span>
						<span className="text-muted-foreground">
							{" · "}
							{lastReplyAt ? (
								<>
									{t.contactSheet.derniereReponse}{" "}
									<LocalRelativeDate date={lastReplyAt} />
								</>
							) : (
								t.contactSheet.neverReplied(first)
							)}
						</span>
					</DetailSheetProperty>
				) : null}

				{meetings > 0 ? (
					<DetailSheetProperty label={t.contactSheet.rendezVous}>
						<span className="font-numeric">{meetings}</span>
					</DetailSheetProperty>
				) : null}

				{nextMeeting ? (
					<DetailSheetProperty label={t.contactSheet.prochainRendezVous} wide>
						{nextMeeting.title ?? t.contactSheet.rendezVous}
						<span className="text-muted-foreground">
							{" · "}
							<LocalDateTime
								date={nextMeeting.startsAt}
								options={DATE_OPTIONS}
							/>
						</span>
					</DetailSheetProperty>
				) : null}
			</DetailSheetProperties>
		</DetailSheetSection>
	);
}
