"use client";

import Add from "@carbon/icons-react/es/Add";
import Chat from "@carbon/icons-react/es/Chat";
import Checkmark from "@carbon/icons-react/es/Checkmark";
import CheckmarkOutline from "@carbon/icons-react/es/CheckmarkOutline";
import DocumentBlank from "@carbon/icons-react/es/DocumentBlank";
import Identification from "@carbon/icons-react/es/Identification";
import Phone from "@carbon/icons-react/es/Phone";
import Upload from "@carbon/icons-react/es/Upload";
import WarningAlt from "@carbon/icons-react/es/WarningAlt";
import { Alert, AlertDescription, AlertTitle } from "@crm/ui/components/alert";
import { Avatar, AvatarFallback, AvatarImage } from "@crm/ui/components/avatar";
import { Button } from "@crm/ui/components/button";
import { Icon } from "@crm/ui/components/icon";
import { Skeleton } from "@crm/ui/components/skeleton";
import { Spinner } from "@crm/ui/components/spinner";
import { StatusIndicator } from "@crm/ui/components/status-indicator";
import {
	Tabs,
	TabsContent,
	TabsList,
	TabsTrigger,
} from "@crm/ui/components/tabs";
import { VehicleImage } from "@crm/ui/components/vehicle-image";
import { initialsFromName } from "@crm/ui/lib/format";
import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { type ReactNode, useId, useState } from "react";
import { AgentPanel } from "@/components/crm/agent-panel";
import { ClientStatusIndicator } from "@/components/crm/client-status";
import { contactName } from "@/components/crm/contact-name";
import {
	ContactDocuments,
	useDocumentUpload,
} from "@/components/crm/record-sheet/contact-documents";
import { ContactOverview } from "@/components/crm/record-sheet/contact-sheet";
import { RecordActions } from "@/components/crm/record-sheet/record-actions";
import { MoneyAmount } from "@/components/crm/record-sheet/record-parts";
import { useOpenRecord } from "@/components/crm/record-sheet/record-stack";
import { RentalStatusIndicator } from "@/components/crm/rental-status";
import { Timeline } from "@/components/crm/timeline/timeline";
import { LocalDay } from "@/components/local-date-time";
import {
	PIECES,
	type Piece,
	type PieceState,
	pieceStates,
} from "@/lib/contact-pieces";
import { ENRICHMENT_POLL_MS, isEnriching } from "@/lib/enrichment-status";
import { t } from "@/lib/i18n";
import { useTRPC } from "@/lib/trpc/client";
import type { RouterOutputs } from "@/lib/trpc/types";
import { useWorkspaceUrl } from "@/lib/use-workspace-url";
import { telLink, whatsappLink } from "@/lib/whatsapp";

type Contact = RouterOutputs["contacts"]["byId"];

const PIECE_STATUS: Record<
	PieceState,
	{
		tone: "success" | "info" | "warning" | "neutral";
		icon: typeof Checkmark;
		label: string;
	}
> = {
	received: { tone: "success", icon: Checkmark, label: t.contactPage.recu },
	numberOnly: {
		tone: "info",
		icon: CheckmarkOutline,
		label: t.contactPage.numeroVerifiePhotoAbsente,
	},
	missing: { tone: "warning", icon: WarningAlt, label: t.contactPage.manquant },
	optional: {
		tone: "neutral",
		icon: DocumentBlank,
		label: t.contactPage.facultatif,
	},
};

function maskedNumber(contact: Contact, piece: Piece): string | null {
	if (piece === "ID_CARD") return contact.identityDocumentNumber ?? null;
	if (piece === "DRIVERS_LICENSE") return contact.licenseNumber ?? null;
	return null;
}

const UPCOMING = new Set(["DRAFT", "RESERVED"]);
const OPEN = new Set([
	"DRAFT",
	"RESERVED",
	"ACTIVE",
	"LATE",
	"RETURN_CHECK",
	"DISPUTE",
]);

export function ContactFile({ contactId }: { contactId: string }) {
	const trpc = useTRPC();
	const query = useQuery({
		...trpc.contacts.byId.queryOptions({ id: contactId }),
		refetchInterval: (current) => {
			const record = current.state.data;
			return record && isEnriching(record.enrichmentStatus, record.queued)
				? ENRICHMENT_POLL_MS
				: false;
		},
	});
	const contact = query.data;

	if (query.error) {
		return (
			<p className="rounded-xl bg-card p-6 text-muted-foreground">
				{query.error.message}
			</p>
		);
	}

	if (!contact) {
		return (
			<div className="flex flex-col gap-6">
				<Skeleton className="h-64 rounded-xl" />
				<Skeleton className="h-48 rounded-xl" />
			</div>
		);
	}

	return (
		<div className="flex min-w-0 flex-col gap-6">
			{contact.status === "SUSPENDED" ? (
				<Alert variant="critical">
					<AlertTitle>{t.clients.suspendu}</AlertTitle>
					<AlertDescription>
						{contact.suspensionReason ?? t.clients.aucunMotif}
					</AlertDescription>
				</Alert>
			) : null}
			<ContactHero contact={contact} />
			<ContactPieces contact={contact} />
			<ContactRentals contact={contact} />
			<ContactDetails contact={contact} />
		</div>
	);
}

function ContactHero({ contact }: { contact: Contact }) {
	const workspaceUrl = useWorkspaceUrl();
	const name = contactName(contact);
	const call = telLink(contact.phone);
	const whatsapp = whatsappLink(contact.phone);
	const ownContracts = contact.rentalContracts.filter(
		(contract) => contract.role === "PRIMARY",
	);
	const counted = ownContracts.filter(
		(contract) => contract.status !== "CANCELLED",
	);
	const ids = ownContracts
		.filter((contract) => OPEN.has(contract.status))
		.slice(0, 100)
		.map((contract) => contract.id);
	const trpc = useTRPC();
	const balances = useQuery({
		...trpc.invoices.balances.queryOptions({ rentalContractIds: ids }),
		enabled: ids.length > 0,
	});
	const remaining = Object.values(balances.data ?? {});
	const currency = remaining[0]?.currency;
	const sameCurrency = remaining.every((row) => row.currency === currency);
	const remainingCents = remaining.reduce(
		(sum, row) => sum + row.balanceCents,
		0,
	);

	return (
		<section className="flex min-w-0 flex-col gap-6 rounded-xl bg-panel p-6 text-panel-foreground md:p-8">
			<div className="flex min-w-0 flex-wrap items-center gap-4 md:gap-6">
				<Avatar size="hero">
					{contact.imageUrl ? (
						<AvatarImage src={contact.imageUrl} alt="" />
					) : null}
					<AvatarFallback tone="primary">
						{initialsFromName(name)}
					</AvatarFallback>
				</Avatar>
				<div className="flex min-w-0 flex-1 flex-col gap-1">
					<h2 className="wrap-break-word font-semibold text-display leading-10">
						{name}
					</h2>
					{contact.phone ? (
						<span className="font-numeric text-base">{contact.phone}</span>
					) : null}
				</div>
				<span className="flex shrink-0 items-center gap-2">
					<ClientStatusIndicator
						status={contact.status}
						verification={contact.verification}
					/>
					<RecordActions
						record={{ kind: "contact", id: contact.id }}
						name={name}
						consequence={t.contactSheet.deleteWarning(contact.email)}
					/>
				</span>
			</div>
			<div className="flex flex-wrap gap-2">
				{contact.status === "SUSPENDED" ? null : (
					<Button asChild variant="ink">
						<Link
							href={workspaceUrl(
								`/rental-contracts?new=true&client=${contact.id}`,
							)}
						>
							<Icon icon={Add} data-icon="inline-start" />
							{t.contactPage.reserver}
						</Link>
					</Button>
				)}
				{call ? (
					<Button asChild variant="inverse">
						<a href={call}>
							<Icon icon={Phone} data-icon="inline-start" />
							{t.contactPage.appeler}
						</a>
					</Button>
				) : null}
				{whatsapp ? (
					<Button asChild variant="inverse">
						<a href={whatsapp} target="_blank" rel="noreferrer noopener">
							<Icon icon={Chat} data-icon="inline-start" />
							{t.contactPage.whatsapp}
						</a>
					</Button>
				) : null}
			</div>
			<dl className="grid grid-cols-2 gap-4 md:grid-cols-3">
				<Stat
					value={String(counted.length)}
					label={t.contactPage.locations(counted.length)}
				/>
				<Stat
					value={String(contact.noShowCount)}
					label={t.contactPage.absences(contact.noShowCount)}
				/>
				{remaining.length > 0 && sameCurrency && currency ? (
					<Stat
						value={
							<MoneyAmount amountCents={remainingCents} currency={currency} />
						}
						label={t.contactPage.resteAPayer}
					/>
				) : null}
			</dl>
		</section>
	);
}

function Stat({ value, label }: { value: ReactNode; label: string }) {
	return (
		<div className="flex min-w-0 flex-col">
			<dt className="order-last text-muted-foreground text-xs leading-4">
				{label}
			</dt>
			<dd className="wrap-break-word font-numeric font-semibold text-xl leading-8">
				{value}
			</dd>
		</div>
	);
}

function ContactPieces({ contact }: { contact: Contact }) {
	const states = pieceStates(contact);
	const missing = PIECES.filter((piece) => states[piece] === "missing");
	const numberOnly = PIECES.some((piece) => states[piece] === "numberOnly");
	const departing = contact.rentalContracts.some(
		(contract) => contract.role === "PRIMARY" && UPCOMING.has(contract.status),
	);
	const blocking =
		departing && contact.verification !== "VERIFIED" ? missing[0] : undefined;
	const summary =
		missing.length > 0
			? blocking
				? t.contactPage.pieceManquante(t.contactPage.pieces[blocking])
				: t.contactPage.piecesManquantes(missing.length)
			: numberOnly
				? t.contactPage.dossierNumerosVerifies
				: t.contactPage.dossierComplet;

	return (
		<section
			aria-labelledby="contact-pieces"
			className="flex min-w-0 flex-col gap-4 rounded-xl bg-card p-4 md:p-6"
		>
			<div className="flex flex-wrap items-start justify-between gap-4">
				<div className="flex min-w-0 flex-col gap-1">
					<h2 id="contact-pieces" className="font-semibold text-xl leading-8">
						{t.contactPage.dossier}
					</h2>
					<p className="text-muted-foreground">{summary}</p>
				</div>
				{blocking ? (
					<AddPieceButton contactId={contact.id} type={blocking} />
				) : null}
			</div>
			<ul className="grid gap-2 sm:grid-cols-3">
				{PIECES.map((piece) => {
					const status = PIECE_STATUS[states[piece]];
					const masked = maskedNumber(contact, piece);
					return (
						<li
							key={piece}
							className="flex min-w-0 flex-col gap-4 rounded-xl bg-panel p-4 text-panel-foreground"
						>
							<span className="flex flex-wrap items-center justify-between gap-2">
								<Icon
									icon={Identification}
									className="size-6 text-muted-foreground"
								/>
								<StatusIndicator
									tone={status.tone}
									icon={status.icon}
									label={status.label}
									wrap
								/>
							</span>
							<span className="flex min-w-0 flex-col">
								<span className="font-medium">
									{t.contactPage.pieces[piece]}
								</span>
								{masked ? (
									<span className="truncate font-numeric text-muted-foreground text-xs leading-4">
										{t.contactPage.finitPar(masked)}
									</span>
								) : null}
							</span>
						</li>
					);
				})}
			</ul>
		</section>
	);
}

function AddPieceButton({
	contactId,
	type,
}: {
	contactId: string;
	type: string;
}) {
	const inputId = useId();
	const upload = useDocumentUpload(contactId, type);
	const label = t.contactPage.ajouter(
		t.contactPage.pieces[type as keyof typeof t.contactPage.pieces],
	);

	return (
		<>
			<input
				id={inputId}
				type="file"
				accept="image/jpeg,image/png,image/webp,application/pdf"
				className="sr-only"
				tabIndex={-1}
				onChange={(event) => {
					const file = event.target.files?.[0];
					if (file) upload.mutate(file);
					event.target.value = "";
				}}
			/>
			<Button asChild disabled={upload.isPending}>
				<label htmlFor={inputId} className="cursor-pointer">
					{upload.isPending ? (
						<Spinner data-icon="inline-start" />
					) : (
						<Icon icon={Upload} data-icon="inline-start" />
					)}
					{label}
				</label>
			</Button>
		</>
	);
}

function ContactRentals({ contact }: { contact: Contact }) {
	const openRecord = useOpenRecord();

	return (
		<section
			aria-labelledby="contact-rentals"
			className="flex min-w-0 flex-col gap-2 rounded-xl bg-card p-4 md:p-6"
		>
			<h2 id="contact-rentals" className="font-semibold text-xl leading-8">
				{t.contactPage.historique}
			</h2>
			{contact.rentalContracts.length === 0 ? (
				<p className="text-muted-foreground">{t.contactPage.aucuneLocation}</p>
			) : (
				<ul className="flex flex-col">
					{contact.rentalContracts.map((contract) => {
						const name = `${contract.vehicle.make} ${contract.vehicle.model}`;
						return (
							<li
								key={`${contract.id}-${contract.role}`}
								className="border-border border-t first:border-t-0"
							>
								<button
									type="button"
									onClick={() =>
										openRecord({ kind: "rentalContract", id: contract.id })
									}
									className="flex w-full min-w-0 items-center gap-4 rounded-lg py-4 text-left outline-hidden hover:bg-muted/50 focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-ring focus-visible:outline-offset-2"
								>
									<VehicleImage
										vehicle={contract.vehicle}
										name={name}
										decorative
										size="row"
									/>
									<span className="flex min-w-0 flex-1 flex-col">
										<span className="truncate font-medium">{name}</span>
										<span className="truncate text-muted-foreground text-xs leading-4">
											<LocalDay date={contract.startDate} /> –{" "}
											<LocalDay date={contract.endDate} />
											{contract.role === "PRIMARY"
												? ""
												: ` · ${t.contactSheet.conducteurAdditionnel}`}
										</span>
									</span>
									<span className="hidden sm:flex">
										<RentalStatusIndicator status={contract.status} />
									</span>
									<span className="shrink-0 text-right font-numeric font-semibold">
										<MoneyAmount
											amountCents={contract.totalAmountCents}
											currency={contract.currency}
										/>
									</span>
								</button>
							</li>
						);
					})}
				</ul>
			)}
		</section>
	);
}

function ContactDetails({ contact }: { contact: Contact }) {
	const [tab, setTab] = useState("overview");
	const [opened, setOpened] = useState(() => new Set([tab]));
	if (!opened.has(tab)) setOpened(new Set([...opened, tab]));

	const sections: {
		value: string;
		label: string;
		content: ReactNode;
		keepMounted?: boolean;
	}[] = [
		{
			value: "overview",
			label: t.contactSheet.vueDEnsemble,
			content: <ContactOverview contact={contact} />,
		},
		{
			value: "documents",
			label: t.contactSheet.documents,
			content: <ContactDocuments contact={contact} />,
		},
		{
			value: "activity",
			label: t.contactSheet.activite,
			content: <Timeline anchor={{ contactId: contact.id }} />,
		},
		{
			value: "agent",
			label: t.contactSheet.assistant,
			content: <AgentPanel record={{ kind: "contact", id: contact.id }} />,
			keepMounted: true,
		},
	];

	return (
		<section
			aria-labelledby="contact-details"
			className="flex min-w-0 flex-col gap-4 rounded-xl bg-card p-4 md:p-6"
		>
			<h2 id="contact-details" className="font-semibold text-xl leading-8">
				{t.contactPage.details}
			</h2>
			<Tabs value={tab} onValueChange={setTab} className="min-w-0">
				<div className="-mx-4 overflow-x-auto px-4 md:mx-0 md:overflow-visible md:px-0">
					<TabsList variant="wrap">
						{sections.map((section) => (
							<TabsTrigger key={section.value} value={section.value}>
								{section.label}
							</TabsTrigger>
						))}
					</TabsList>
				</div>
				{sections.map((section) => (
					<TabsContent
						key={section.value}
						value={section.value}
						forceMount={
							section.keepMounted && opened.has(section.value)
								? true
								: undefined
						}
						className="min-w-0 pt-4 data-[state=inactive]:hidden"
					>
						{section.content}
					</TabsContent>
				))}
			</Tabs>
		</section>
	);
}
