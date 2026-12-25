"use client";

import ArrowLeft from "@carbon/icons-react/es/ArrowLeft";
import Camera from "@carbon/icons-react/es/Camera";
import Chat from "@carbon/icons-react/es/Chat";
import DocumentSigned from "@carbon/icons-react/es/DocumentSigned";
import Phone from "@carbon/icons-react/es/Phone";
import { Button } from "@crm/ui/components/button";
import { Icon } from "@crm/ui/components/icon";
import {
	type ProgressStep,
	ProgressSteps,
} from "@crm/ui/components/progress-steps";
import { Skeleton } from "@crm/ui/components/skeleton";
import { StatusIndicator } from "@crm/ui/components/status-indicator";
import {
	StrongCard,
	StrongCardActions,
	StrongCardTag,
	StrongCardText,
	StrongCardTitle,
} from "@crm/ui/components/strong-card";
import {
	Tabs,
	TabsContent,
	TabsList,
	TabsTrigger,
} from "@crm/ui/components/tabs";
import { VehicleImage } from "@crm/ui/components/vehicle-image";
import { dayInAppZone, formatMoney } from "@crm/ui/lib/format";
import { useMutation, useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { type ReactNode, type RefObject, useRef, useState } from "react";
import { toast } from "sonner";
import { AgentPanel } from "@/components/crm/agent-panel";
import { contactName } from "@/components/crm/contact-name";
import { ContractBilling } from "@/components/crm/record-sheet/contract-billing";
import {
	fuelLabel,
	NextContractAction,
} from "@/components/crm/record-sheet/contract-handover";
import { PLACE_OPTIONS } from "@/components/crm/record-sheet/contract-lifecycle";
import { RecordActions } from "@/components/crm/record-sheet/record-actions";
import { useOpenRecord } from "@/components/crm/record-sheet/record-stack";
import {
	ContractDrivers,
	ContractIncidents,
	ContractInspections,
	ContractOverview,
	ContractPayments,
	depositLabel,
	depositTone,
} from "@/components/crm/record-sheet/rental-contract-sheet";
import { RentalStatusIndicator } from "@/components/crm/rental-status";
import {
	RentalStatusMenu,
	useCancelContract,
} from "@/components/crm/status-change";
import { Timeline } from "@/components/crm/timeline/timeline";
import { LocalDateTime, LocalDay } from "@/components/local-date-time";
import { downloadBase64 } from "@/lib/download";
import { t } from "@/lib/i18n";
import { useTRPC } from "@/lib/trpc/client";
import type { RouterOutputs } from "@/lib/trpc/types";
import { usePermission } from "@/lib/use-permission";
import { useWorkspaceUrl } from "@/lib/use-workspace-url";
import { telLink, whatsappLink } from "@/lib/whatsapp";

type RentalContract = RouterOutputs["rentalContracts"]["byId"];

const DAY_MS = 86_400_000;
const SHORT_DAY = { day: "numeric", month: "short" } as const;
const SHORT_DATE_TIME = {
	day: "numeric",
	month: "short",
	hour: "2-digit",
	minute: "2-digit",
} as const;

function dayNumber(iso: string): number {
	return Date.parse(iso.slice(0, 10));
}

function stayDays(contract: RentalContract): number {
	return Math.max(
		1,
		Math.round(
			(dayNumber(contract.endDate) - dayNumber(contract.startDate)) / DAY_MS,
		),
	);
}

function currentDay(contract: RentalContract): number {
	const total = stayDays(contract);
	const today = Date.parse(dayInAppZone());
	return Math.min(
		total,
		Math.max(
			1,
			Math.round((today - dayNumber(contract.startDate)) / DAY_MS) + 1,
		),
	);
}

function placeLabel(value: string | null | undefined): string {
	return PLACE_OPTIONS.find((option) => option.value === value)?.label ?? "";
}

function stageOf(status: RentalContract["status"]): number {
	switch (status) {
		case "DRAFT":
			return 0;
		case "RESERVED":
			return 1;
		case "ACTIVE":
		case "LATE":
			return 2;
		case "RETURN_CHECK":
		case "DISPUTE":
			return 3;
		default:
			return 5;
	}
}

function contractSteps(contract: RentalContract): ProgressStep[] {
	const stage = stageOf(contract.status);
	const state = (index: number): ProgressStep["state"] =>
		index < stage ? "done" : index === stage ? "current" : "upcoming";
	return [
		{
			key: "confirm",
			label:
				stage === 0
					? t.contractPage.etapes.aConfirmer
					: t.contractPage.etapes.confirme,
			note: <LocalDay date={contract.createdAt} />,
			state: state(0),
		},
		{
			key: "departure",
			label: t.contractPage.etapes.depart,
			note: <LocalDay date={contract.actualPickupAt ?? contract.startDate} />,
			state: state(1),
		},
		{
			key: "rental",
			label: t.contractPage.etapes.enCours,
			note:
				stage === 2
					? t.contractPage.jourSur(currentDay(contract), stayDays(contract))
					: t.contractPage.jours(stayDays(contract)),
			state: state(2),
		},
		{
			key: "return",
			label: t.contractPage.etapes.retour,
			note: contract.actualReturnAt ? (
				<LocalDay date={contract.actualReturnAt} />
			) : (
				(contract.returnTime ?? <LocalDay date={contract.endDate} />)
			),
			state: state(3),
		},
		{
			key: "close",
			label: t.contractPage.etapes.cloture,
			note: t.contractPage.facture,
			state: stage === 5 ? "done" : "upcoming",
		},
	];
}

export function RentalContractPage({ contractId }: { contractId: string }) {
	const trpc = useTRPC();
	const workspaceUrl = useWorkspaceUrl();
	const query = useQuery(
		trpc.rentalContracts.byId.queryOptions({ id: contractId }),
	);
	const contract = query.data;
	const [tab, setTab] = useState("overview");
	const detailsRef = useRef<HTMLDivElement>(null);

	const showTab = (next: string) => {
		setTab(next);
		detailsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
	};

	return (
		<div className="flex flex-col gap-6 pb-32 lg:pb-0">
			<Link
				href={workspaceUrl("/rental-contracts")}
				className="inline-flex min-h-12 w-fit items-center gap-2 rounded-full font-medium outline-hidden focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-ring focus-visible:outline-offset-2"
			>
				<Icon icon={ArrowLeft} className="size-4" />
				{t.contractPage.tousLesContrats}
			</Link>
			{query.error ? (
				<p className="rounded-xl bg-card p-6 text-muted-foreground">
					{t.contractPage.introuvable}
				</p>
			) : !contract ? (
				<div className="grid gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,3fr)]">
					<Skeleton className="h-72 rounded-xl" />
					<Skeleton className="h-72 rounded-xl" />
				</div>
			) : (
				<ContractLayout
					contract={contract}
					onShowTab={showTab}
					tab={tab}
					onTabChange={setTab}
					detailsRef={detailsRef}
				/>
			)}
		</div>
	);
}

function ContractLayout({
	contract,
	onShowTab,
	tab,
	onTabChange,
	detailsRef,
}: {
	contract: RentalContract;
	onShowTab: (tab: string) => void;
	tab: string;
	onTabChange: (tab: string) => void;
	detailsRef: RefObject<HTMLDivElement | null>;
}) {
	return (
		<div className="grid items-start gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,3fr)]">
			<div className="flex min-w-0 flex-col gap-6">
				<ContractHero contract={contract} />
				<section className="rounded-xl bg-card p-4 md:p-6">
					<ProgressSteps
						steps={contractSteps(contract)}
						label={t.contractPage.avancement}
						doneLabel={t.contractPage.fait}
					/>
				</section>
				<div className="lg:hidden">
					<MoneyCard contract={contract} onShowTab={onShowTab} />
				</div>
				<ContractFacts contract={contract} />
				<div className="flex flex-col gap-6">
					<ContractDocuments contract={contract} onShowTab={onShowTab} />
					<section className="flex min-w-0 flex-col gap-4 rounded-xl bg-card p-4 md:p-6">
						<h2 className="font-semibold text-xl leading-8">
							{t.contractPage.historique}
						</h2>
						<div className="max-h-96 overflow-y-auto">
							<Timeline anchor={{ rentalContractId: contract.id }} />
						</div>
					</section>
				</div>
				<div ref={detailsRef} className="scroll-mt-8">
					<ContractDetails
						contract={contract}
						tab={tab}
						onTabChange={onTabChange}
					/>
				</div>
			</div>
			<aside className="flex min-w-0 flex-col gap-6 lg:sticky lg:top-0">
				<NextStepCard contract={contract} onShowTab={onShowTab} />
				<div className="hidden lg:block">
					<MoneyCard contract={contract} onShowTab={onShowTab} />
				</div>
			</aside>
		</div>
	);
}

function ContractHero({ contract }: { contract: RentalContract }) {
	const openRecord = useOpenRecord();
	const client = contactName(contract.contact);
	const vehicle = `${contract.vehicle.make} ${contract.vehicle.model}`;
	const phone = telLink(contract.contact.phone);
	const whatsapp = whatsappLink(contract.contact.phone);

	return (
		<section className="relative flex min-w-0 flex-col gap-4 overflow-hidden rounded-xl bg-panel p-6 text-panel-foreground md:flex-row md:items-center md:p-8">
			<div className="order-2 flex min-w-0 flex-1 flex-col gap-4 md:order-1">
				<div className="flex flex-col gap-2">
					<span className="flex">
						<RentalStatusIndicator status={contract.status} />
					</span>
					<h1 className="wrap-break-word font-semibold text-display md:text-hero">
						<button
							type="button"
							onClick={() =>
								openRecord({ kind: "contact", id: contract.contact.id })
							}
							className="rounded-lg text-left outline-hidden hover:underline focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-ring focus-visible:outline-offset-2"
						>
							{client}
						</button>
					</h1>
					<p className="wrap-break-word text-base">
						{vehicle}, {contract.vehicle.plateNumber}
					</p>
				</div>
				<div className="flex flex-wrap items-center gap-2">
					{phone ? (
						<Button asChild variant="chip" className="flex-1 md:flex-none">
							<a href={phone}>
								<Icon icon={Phone} data-icon="inline-start" />
								{t.contractPage.appeler}
							</a>
						</Button>
					) : null}
					{whatsapp ? (
						<Button asChild variant="chip" className="flex-1 md:flex-none">
							<a href={whatsapp} target="_blank" rel="noreferrer">
								<Icon icon={Chat} data-icon="inline-start" />
								{t.contractPage.whatsapp}
							</a>
						</Button>
					) : null}
					<RentalStatusMenu
						contractId={contract.id}
						status={contract.status}
						variant="control"
					/>
					<RecordActions
						record={{ kind: "rentalContract", id: contract.id }}
						name={vehicle}
						consequence={t.contractSheet.sesPaiementsIncidentsEtatsDesLieux}
					/>
				</div>
			</div>
			<div className="order-1 w-full max-w-72 self-center md:order-2 md:w-2/5">
				<VehicleImage
					vehicle={contract.vehicle}
					name={vehicle}
					size="bare"
					priority
					sizes="(min-width: 768px) 320px, 70vw"
				/>
			</div>
		</section>
	);
}

function NextStepCard({
	contract,
	onShowTab,
}: {
	contract: RentalContract;
	onShowTab: (tab: string) => void;
}) {
	const mayCloseDispute = usePermission("contract.closeDispute");
	const cancel = useCancelContract();
	const today = dayInAppZone();
	const status = contract.status;

	if (status === "COMPLETED" || status === "CANCELLED") {
		return (
			<StrongCard tone="quiet" decorated={false}>
				<StrongCardTitle className="md:text-2xl">
					{status === "COMPLETED"
						? t.contractPage.termine
						: t.contractPage.annule}
				</StrongCardTitle>
				{status === "CANCELLED" && contract.cancelledAt ? (
					<StrongCardText>
						<LocalDay date={contract.cancelledAt} />
						{contract.cancelledReason ? ` · ${contract.cancelledReason}` : ""}
					</StrongCardText>
				) : null}
			</StrongCard>
		);
	}

	const actionProps = { variant: "inverse" as const, className: "w-full" };
	let title: ReactNode;
	let text: string;
	let actions: ReactNode = (
		<NextContractAction
			contract={contract}
			onOpenPayments={() => onShowTab("payments")}
			buttonProps={actionProps}
		/>
	);

	if (status === "DRAFT") {
		title = t.contractPage.demandeATraiter;
		text = t.contractPage.demandeTexte;
		actions = (
			<>
				<NextContractAction
					contract={contract}
					onOpenPayments={() => onShowTab("payments")}
					buttonProps={{ variant: "inverse", className: "flex-1" }}
				/>
				<Button
					variant="ink"
					className="flex-1"
					onClick={() => cancel(contract.id)}
				>
					{t.contractPage.refuser}
				</Button>
			</>
		);
	} else if (status === "RESERVED") {
		title = (
			<>
				{t.contractPage.departPrevu} <LocalDay date={contract.startDate} />
				{contract.pickupTime ? ` à ${contract.pickupTime}` : ""}
			</>
		);
		text = t.contractPage.departTexte;
	} else if (status === "ACTIVE") {
		title =
			contract.endDate.slice(0, 10) === today && contract.returnTime ? (
				t.contractPage.retourCeSoir(contract.returnTime)
			) : (
				<>
					{t.contractPage.retourAttendu} <LocalDay date={contract.endDate} />
					{contract.returnTime ? ` à ${contract.returnTime}` : ""}
				</>
			);
		text = t.contractPage.retourTexte;
	} else if (status === "LATE") {
		title = (
			<>
				{t.contractPage.enRetardDepuis} <LocalDay date={contract.endDate} />
			</>
		);
		text = t.contractPage.retourTexte;
	} else if (status === "RETURN_CHECK") {
		title = t.contractPage.retourAVerifier;
		text = t.contractPage.retourAVerifierTexte;
	} else {
		title = t.contractPage.litige;
		text = mayCloseDispute
			? t.contractPage.litigeTexte
			: t.contractPage.litigeGerant;
		actions = mayCloseDispute ? (
			<Button {...actionProps} onClick={() => onShowTab("overview")}>
				{t.contractPage.clore}
			</Button>
		) : null;
	}

	return (
		<>
			<StrongCard className="max-lg:hidden">
				<StrongCardTag>{t.contractPage.prochaineEtape}</StrongCardTag>
				<StrongCardTitle className="md:text-2xl">{title}</StrongCardTitle>
				<StrongCardText>{text}</StrongCardText>
				{actions ? (
					<StrongCardActions className="flex-nowrap">
						{actions}
					</StrongCardActions>
				) : null}
			</StrongCard>
			<div className="fixed inset-x-0 bottom-16 z-30 flex flex-col gap-4 rounded-t-xl bg-primary p-4 pb-4 text-primary-foreground md:bottom-0 md:left-28 lg:hidden">
				<p className="font-semibold text-base leading-6">{title}</p>
				{actions ? <div className="flex gap-2">{actions}</div> : null}
			</div>
		</>
	);
}

function MoneyCard({
	contract,
	onShowTab,
}: {
	contract: RentalContract;
	onShowTab: (tab: string) => void;
}) {
	const trpc = useTRPC();
	const billing = useQuery(
		trpc.invoices.forContract.queryOptions({ rentalContractId: contract.id }),
	);
	const data = billing.data;

	if (!data) return <Skeleton className="h-72 rounded-xl" />;

	const money = (cents: number) => formatMoney(cents, data.currency);
	const share =
		data.dueCents > 0
			? Math.min(100, Math.round((data.paidCents / data.dueCents) * 100))
			: 100;
	const rows = [
		{ label: t.contractPage.total, value: money(data.dueCents) },
		{ label: t.contractPage.dejaPaye, value: money(data.paidCents) },
		{
			label: t.contractPage.caution,
			value: (
				<StatusIndicator
					tone={depositTone(contract.depositStatus)}
					label={depositLabel(contract.depositStatus)}
				/>
			),
		},
	];

	return (
		<section
			aria-labelledby="money-title"
			className="flex min-w-0 flex-col gap-4 rounded-xl bg-card p-4 md:p-6"
		>
			<div className="flex min-w-0 flex-col gap-1">
				<h2 id="money-title" className="text-muted-foreground">
					{t.contractPage.resteAPayer}
				</h2>
				<p className="min-w-0 wrap-break-word font-numeric font-semibold text-figure">
					{money(data.balanceCents)}
				</p>
			</div>
			<progress
				value={share}
				max={100}
				aria-label={t.contractPage.dejaPaye}
				className="h-2 w-full overflow-hidden rounded-full bg-panel [&::-moz-progress-bar]:bg-primary [&::-webkit-progress-bar]:bg-panel [&::-webkit-progress-value]:bg-primary"
			/>
			<dl className="flex flex-col">
				{rows.map((row) => (
					<div
						key={row.label}
						className="flex min-w-0 flex-wrap items-center justify-between gap-x-4 gap-y-1 border-border border-t py-2"
					>
						<dt className="text-muted-foreground">{row.label}</dt>
						<dd className="font-numeric font-semibold">{row.value}</dd>
					</div>
				))}
			</dl>
			{data.balanceCents > 0 ? (
				<Button variant="ink" onClick={() => onShowTab("payments")}>
					{t.contractPage.encaisser(money(data.balanceCents))}
				</Button>
			) : (
				<StatusIndicator tone="success" label={t.contractPage.solde} />
			)}
		</section>
	);
}

function Fact({
	label,
	value,
	detail,
}: {
	label: string;
	value: ReactNode;
	detail?: ReactNode;
}) {
	return (
		<div className="flex min-w-0 flex-col">
			<dt className="text-muted-foreground text-xs leading-4">{label}</dt>
			<dd className="flex min-w-0 flex-col">
				<span className="wrap-break-word font-numeric font-semibold text-base leading-6">
					{value}
				</span>
				{detail ? (
					<span className="text-muted-foreground">{detail}</span>
				) : null}
			</dd>
		</div>
	);
}

function ContractFacts({ contract }: { contract: RentalContract }) {
	const km = contract.mileageAtPickup;
	return (
		<section className="rounded-xl bg-card p-4 md:p-6">
			<dl className="grid grid-cols-2 gap-4 md:grid-cols-4">
				<Fact
					label={t.contractPage.faitsDepart}
					value={
						contract.actualPickupAt ? (
							<LocalDateTime
								date={contract.actualPickupAt}
								options={SHORT_DATE_TIME}
							/>
						) : (
							<>
								<LocalDateTime date={contract.startDate} options={SHORT_DAY} />
								{contract.pickupTime ? `, ${contract.pickupTime}` : ""}
							</>
						)
					}
					detail={placeLabel(contract.pickupPlace)}
				/>
				<Fact
					label={t.contractPage.faitsRetour}
					value={
						contract.actualReturnAt ? (
							<LocalDateTime
								date={contract.actualReturnAt}
								options={SHORT_DATE_TIME}
							/>
						) : (
							<>
								<LocalDateTime date={contract.endDate} options={SHORT_DAY} />
								{contract.returnTime ? `, ${contract.returnTime}` : ""}
							</>
						)
					}
					detail={placeLabel(contract.returnPlace)}
				/>
				<Fact
					label={t.contractPage.compteur}
					value={km === null ? "—" : `${km.toLocaleString("fr-FR")} km`}
					detail={
						contract.mileageIncludedPerDay
							? t.contractPage.kmInclus(contract.mileageIncludedPerDay)
							: undefined
					}
				/>
				<Fact
					label={t.contractPage.carburant}
					value={
						contract.fuelLevelAtPickup
							? fuelLabel(contract.fuelLevelAtPickup)
							: "—"
					}
				/>
			</dl>
		</section>
	);
}

function DocumentRow({
	icon,
	title,
	detail,
	action,
}: {
	icon: typeof Camera;
	title: string;
	detail: ReactNode;
	action: ReactNode;
}) {
	return (
		<li className="flex min-w-0 items-center gap-4 py-2">
			<span
				aria-hidden="true"
				className="flex size-12 shrink-0 items-center justify-center rounded-lg bg-panel text-primary-text"
			>
				<Icon icon={icon} className="size-6" />
			</span>
			<span className="flex min-w-0 flex-1 flex-col">
				<span className="truncate font-medium">{title}</span>
				<span className="text-muted-foreground text-xs leading-4">
					{detail}
				</span>
			</span>
			<span className="shrink-0">{action}</span>
		</li>
	);
}

function ContractDocuments({
	contract,
	onShowTab,
}: {
	contract: RentalContract;
	onShowTab: (tab: string) => void;
}) {
	const trpc = useTRPC();
	const pdf = useMutation(
		trpc.rentalContracts.pdf.mutationOptions({
			onSuccess: (file) => downloadBase64(file.fileName, file.base64),
			onError: (error) => toast.error(error.message),
		}),
	);
	const departed = contract.mileageAtPickup !== null;
	const returned = contract.mileageAtReturn !== null;

	return (
		<section className="flex min-w-0 flex-col gap-4 rounded-xl bg-card p-4 md:p-6">
			<h2 className="font-semibold text-xl leading-8">
				{t.contractPage.documents}
			</h2>
			<ul className="flex flex-col">
				<DocumentRow
					icon={DocumentSigned}
					title={t.contractPage.contratSigne}
					detail={
						contract.signedAt
							? t.contractPage.signeLe(contract.signerName ?? "")
							: t.contractPage.nonSigne
					}
					action={
						<Button
							variant="secondary"
							size="sm"
							pending={pdf.isPending}
							onClick={() => pdf.mutate({ id: contract.id })}
						>
							{t.contractPage.telecharger}
						</Button>
					}
				/>
				<DocumentRow
					icon={Camera}
					title={t.contractPage.etatDepart}
					detail={
						departed
							? t.contractPage.kmEtCarburant(
									(contract.mileageAtPickup ?? 0).toLocaleString("fr-FR"),
									fuelLabel(contract.fuelLevelAtPickup),
								)
							: t.contractPage.aFaire
					}
					action={
						departed ? (
							<Button
								variant="secondary"
								size="sm"
								onClick={() => onShowTab("inspections")}
							>
								{t.contractPage.voir}
							</Button>
						) : (
							<StatusIndicator tone="neutral" label={t.contractPage.aFaire} />
						)
					}
				/>
				<DocumentRow
					icon={Camera}
					title={t.contractPage.etatRetour}
					detail={
						returned
							? t.contractPage.kmEtCarburant(
									(contract.mileageAtReturn ?? 0).toLocaleString("fr-FR"),
									fuelLabel(contract.fuelLevelAtReturn),
								)
							: t.contractPage.aFaire
					}
					action={
						returned ? (
							<Button
								variant="secondary"
								size="sm"
								onClick={() => onShowTab("inspections")}
							>
								{t.contractPage.voir}
							</Button>
						) : (
							<StatusIndicator tone="neutral" label={t.contractPage.aFaire} />
						)
					}
				/>
			</ul>
		</section>
	);
}

function ContractDetails({
	contract,
	tab,
	onTabChange,
}: {
	contract: RentalContract;
	tab: string;
	onTabChange: (tab: string) => void;
}) {
	const [addingDriver, setAddingDriver] = useState(false);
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
			label: t.contractSheet.vueDEnsemble,
			content: <ContractOverview contract={contract} />,
		},
		{
			value: "payments",
			label: t.contractSheet.paiements,
			content: <ContractPayments contract={contract} />,
		},
		{
			value: "inspections",
			label: t.contractSheet.etatsDesLieux,
			content: <ContractInspections contract={contract} />,
		},
		{
			value: "billing",
			label: t.billing.facture,
			content: <ContractBilling contract={contract} />,
		},
		{
			value: "drivers",
			label: t.contractSheet.conducteurs,
			content: (
				<ContractDrivers
					contract={contract}
					adding={addingDriver}
					onAdd={() => setAddingDriver(true)}
					onDone={() => setAddingDriver(false)}
				/>
			),
		},
		{
			value: "incidents",
			label: t.contractSheet.incidents,
			content: (
				<ContractIncidents
					contractId={contract.id}
					vehicleId={contract.vehicle.id}
					depositCurrency={contract.depositCurrency}
				/>
			),
		},
		{
			value: "agent",
			label: t.contractSheet.agent,
			content: (
				<AgentPanel record={{ kind: "rentalContract", id: contract.id }} />
			),
			keepMounted: true,
		},
	];

	return (
		<section
			aria-labelledby="contract-details"
			className="flex min-w-0 flex-col gap-4 rounded-xl bg-card p-4 md:p-6"
		>
			<h2 id="contract-details" className="font-semibold text-xl leading-8">
				{t.contractPage.details}
			</h2>
			<Tabs value={tab} onValueChange={onTabChange} className="min-w-0">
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
