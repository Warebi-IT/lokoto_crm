"use client";

import ArrowLeft from "@carbon/icons-react/es/ArrowLeft";
import {
	AlertDialog,
	AlertDialogAction,
	AlertDialogCancel,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogFooter,
	AlertDialogHeader,
	AlertDialogTitle,
} from "@crm/ui/components/alert-dialog";
import { Button } from "@crm/ui/components/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFlowBody,
	DialogFlowFooter,
	DialogFlowHeader,
	DialogTitle,
} from "@crm/ui/components/dialog";
import {
	Field,
	FieldError,
	FieldGroup,
	FieldLabel,
} from "@crm/ui/components/field";
import { Icon } from "@crm/ui/components/icon";
import { Input } from "@crm/ui/components/input";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@crm/ui/components/select";
import { SignaturePad } from "@crm/ui/components/signature-pad";
import { StatusIndicator } from "@crm/ui/components/status-indicator";
import { Step, type StepState, Steps } from "@crm/ui/components/steps";
import { Switch } from "@crm/ui/components/switch";
import { formatMoney, parseAmount } from "@crm/ui/lib/format";
import { useMutation, useQuery } from "@tanstack/react-query";
import { type ComponentProps, type ReactNode, useId, useState } from "react";
import { toast } from "sonner";
import { contactName } from "@/components/crm/contact-name";
import { useOpenRecord } from "@/components/crm/record-sheet/record-stack";
import { t } from "@/lib/i18n";
import { useCrmCache } from "@/lib/trpc/cache";
import { useTRPC } from "@/lib/trpc/client";
import type { RouterOutputs } from "@/lib/trpc/types";
import { usePermission } from "@/lib/use-permission";
import { type Damage, DamageFields } from "./contract-lifecycle";

type RentalContract = RouterOutputs["rentalContracts"]["byId"];
type FuelLevel = NonNullable<RentalContract["fuelLevelAtPickup"]>;

const FUEL_LEVELS: { value: FuelLevel; label: string }[] = [
	{ value: "FULL", label: t.contractSheet.plein },
	{ value: "THREE_QUARTER", label: "3/4" },
	{ value: "HALF", label: t.contractSheet.moitie },
	{ value: "QUARTER", label: "1/4" },
	{ value: "EMPTY", label: t.contractSheet.vide },
];

const FUEL_RANK: Record<FuelLevel, number> = {
	EMPTY: 0,
	QUARTER: 1,
	HALF: 2,
	THREE_QUARTER: 3,
	FULL: 4,
};

export function fuelLabel(level: FuelLevel | null | undefined): string {
	return (
		FUEL_LEVELS.find((option) => option.value === level)?.label ??
		t.handover.nonRenseigne
	);
}

function formatKm(value: number): string {
	return value.toLocaleString("fr-FR");
}

export function NextContractAction({
	contract,
	onOpenPayments,
	buttonProps,
}: {
	contract: RentalContract;
	onOpenPayments: () => void;
	buttonProps?: Pick<ComponentProps<typeof Button>, "variant" | "className">;
}) {
	const trpc = useTRPC();
	const cache = useCrmCache();
	const mayDepart = usePermission("contract.checkOut");
	const mayReturn = usePermission("contract.checkIn");
	const [open, setOpen] = useState<"departure" | "return" | null>(null);

	const setStatus = useMutation(
		trpc.rentalContracts.setStatus.mutationOptions({
			onSuccess: async (_, variables) => {
				await cache.rentalContract(contract.id);
				toast.success(
					variables.status === "COMPLETED"
						? t.handover.contratCloture
						: t.handover.reservationConfirmee,
				);
			},
			onError: (error) => toast.error(error.message),
		}),
	);

	if (contract.status === "DRAFT") {
		return (
			<Button
				{...buttonProps}
				pending={setStatus.isPending}
				onClick={() =>
					setStatus.mutate({ id: contract.id, status: "RESERVED" })
				}
			>
				{t.handover.confirmer}
			</Button>
		);
	}

	if (contract.status === "RETURN_CHECK") {
		return (
			<Button
				{...buttonProps}
				pending={setStatus.isPending}
				onClick={() =>
					setStatus.mutate({ id: contract.id, status: "COMPLETED" })
				}
			>
				{t.handover.cloturer}
			</Button>
		);
	}

	if (contract.status === "RESERVED" && mayDepart) {
		return (
			<>
				<Button {...buttonProps} onClick={() => setOpen("departure")}>
					{t.handover.enregistrerLeDepart}
				</Button>
				{open === "departure" ? (
					<DepartureDialog
						contract={contract}
						onClose={() => setOpen(null)}
						onOpenPayments={() => {
							setOpen(null);
							onOpenPayments();
						}}
					/>
				) : null}
			</>
		);
	}

	if (
		(contract.status === "ACTIVE" || contract.status === "LATE") &&
		mayReturn
	) {
		return (
			<>
				<Button {...buttonProps} onClick={() => setOpen("return")}>
					{t.handover.enregistrerLeRetour}
				</Button>
				{open === "return" ? (
					<ReturnDialog contract={contract} onClose={() => setOpen(null)} />
				) : null}
			</>
		);
	}

	return null;
}

function HandoverDialog({
	title,
	description,
	dirty,
	onClose,
	steps,
	children,
	footer,
}: {
	title: string;
	description: string;
	dirty: boolean;
	onClose: () => void;
	steps: ReactNode;
	children: ReactNode;
	footer: ReactNode;
}) {
	const [confirming, setConfirming] = useState(false);

	const requestClose = () => {
		if (dirty) setConfirming(true);
		else onClose();
	};

	return (
		<>
			<Dialog open onOpenChange={(next) => (next ? null : requestClose())}>
				<DialogContent
					size="flow"
					onInteractOutside={(event) => {
						if (dirty) event.preventDefault();
					}}
				>
					<DialogFlowHeader>
						<DialogTitle>{title}</DialogTitle>
						<DialogDescription>{description}</DialogDescription>
					</DialogFlowHeader>
					<DialogFlowBody className="md:grid md:grid-cols-[12rem_minmax(0,1fr)] md:gap-8">
						<nav aria-label={title} className="max-md:hidden">
							{steps}
						</nav>
						<div className="flex min-w-0 flex-col gap-6">{children}</div>
					</DialogFlowBody>
					<DialogFlowFooter>{footer}</DialogFlowFooter>
				</DialogContent>
			</Dialog>

			<AlertDialog open={confirming} onOpenChange={setConfirming}>
				<AlertDialogContent>
					<AlertDialogHeader>
						<AlertDialogTitle>{t.handover.quitterTitre}</AlertDialogTitle>
						<AlertDialogDescription>
							{t.handover.quitterDescription}
						</AlertDialogDescription>
					</AlertDialogHeader>
					<AlertDialogFooter>
						<AlertDialogCancel>
							{t.handover.continuerLaSaisie}
						</AlertDialogCancel>
						<AlertDialogAction
							variant="destructive"
							onClick={() => {
								setConfirming(false);
								onClose();
							}}
						>
							{t.handover.quitter}
						</AlertDialogAction>
					</AlertDialogFooter>
				</AlertDialogContent>
			</AlertDialog>
		</>
	);
}

type StepDefinition = {
	key: string;
	label: string;
	state: StepState;
	note?: string;
};

function StepList({
	steps,
	current,
	onSelect,
}: {
	steps: StepDefinition[];
	current: number;
	onSelect: (index: number) => void;
}) {
	return (
		<Steps>
			{steps.map((step, index) => (
				<Step
					key={step.key}
					index={index + 1}
					label={step.label}
					note={step.note}
					state={
						index === current && step.state !== "blocked"
							? "current"
							: step.state
					}
					stateLabel={
						t.handover.etat[index === current ? "current" : step.state]
					}
					onSelect={() => onSelect(index)}
				/>
			))}
		</Steps>
	);
}

function StepHeading({
	index,
	total,
	label,
}: {
	index: number;
	total: number;
	label: string;
}) {
	return (
		<div className="flex flex-col gap-1">
			<p className="text-muted-foreground text-xs leading-4">
				{t.handover.etapeSur(index + 1, total)}
			</p>
			<h3 className="font-semibold text-base leading-6">{label}</h3>
		</div>
	);
}

function Blocker({ children }: { children: ReactNode }) {
	return (
		<div
			role="status"
			className="flex flex-col gap-1 rounded-md bg-status-error-surface px-4 py-2 text-sm text-status-error leading-6"
		>
			<span className="font-semibold">{t.handover.bloque}</span>
			<span>{children}</span>
		</div>
	);
}

function Done({ children }: { children: ReactNode }) {
	return <StatusIndicator tone="success" label={children} />;
}

function FlowNavigation({
	current,
	total,
	onMove,
	final,
}: {
	current: number;
	total: number;
	onMove: (index: number) => void;
	final: ReactNode;
}) {
	return (
		<>
			<Button
				variant="ghost"
				disabled={current === 0}
				onClick={() => onMove(current - 1)}
			>
				<Icon icon={ArrowLeft} data-icon="inline-start" />
				{t.handover.precedent}
			</Button>
			{current < total - 1 ? (
				<Button variant="outline" onClick={() => onMove(current + 1)}>
					{t.handover.continuer}
				</Button>
			) : (
				final
			)}
		</>
	);
}

function clientBlocker(
	client: RouterOutputs["contacts"]["byId"] | undefined,
	endDate: string,
): string | null {
	if (!client) return null;
	if (client.status === "SUSPENDED") {
		return t.handover.clientSuspendu(client.suspensionReason ?? "");
	}
	if (!client.licenseExpiresAt) return t.handover.permisAbsent;
	if (client.licenseExpiresAt.slice(0, 10) <= endDate.slice(0, 10)) {
		return t.handover.permisExpire;
	}
	if (client.verification !== "VERIFIED") return t.handover.clientNonVerifie;
	return null;
}

const DEPARTURE_PHOTOS = 4;

function DepartureDialog({
	contract,
	onClose,
	onOpenPayments,
}: {
	contract: RentalContract;
	onClose: () => void;
	onOpenPayments: () => void;
}) {
	const trpc = useTRPC();
	const cache = useCrmCache();
	const openRecord = useOpenRecord();
	const odometerId = useId();
	const fuelId = useId();
	const nameId = useId();
	const photosId = useId();
	const [current, setCurrent] = useState(0);
	const [photoUrls, setPhotoUrls] = useState<string[]>([]);
	const [odometer, setOdometer] = useState("");
	const [fuelLevel, setFuelLevel] = useState<FuelLevel>("FULL");
	const [touched, setTouched] = useState(false);
	const [signerName, setSignerName] = useState(() =>
		contactName(contract.contact),
	);
	const [signature, setSignature] = useState<string | null>(null);
	const [serverError, setServerError] = useState<string | null>(null);

	const client = useQuery(
		trpc.contacts.byId.queryOptions({ id: contract.contact.id }),
	);
	const workspace = useQuery(trpc.workspace.get.queryOptions());
	const photosRequired = workspace.data?.fileStorage === true;
	const photosReady = !photosRequired || photoUrls.length >= DEPARTURE_PHOTOS;
	const uploadPhotos = useMutation({
		mutationFn: async (files: FileList) => {
			const body = new FormData();
			for (const file of Array.from(files)) body.append("files", file);
			const response = await fetch("/api/inspections/photos", {
				method: "POST",
				body,
			});
			if (!response.ok) throw new Error(t.contractSheet.photosEchec);
			const result = (await response.json()) as { urls: string[] };
			return result.urls;
		},
		onSuccess: (urls) => setPhotoUrls((current) => [...current, ...urls]),
		onError: (error: Error) => toast.error(error.message),
	});

	const sign = useMutation(
		trpc.rentalContracts.sign.mutationOptions({
			onSuccess: async () => {
				await cache.rentalContract(contract.id);
				toast.success(t.handover.contratSigne);
			},
			onError: (error) => toast.error(error.message),
		}),
	);

	const depart = useMutation(
		trpc.vehicleInspections.create.mutationOptions({
			onSuccess: async () => {
				await cache.rentalContract(contract.id);
				toast.success(t.handover.departEnregistre);
				onClose();
			},
			onError: (error) => setServerError(error.message),
		}),
	);

	const clientIssue = clientBlocker(client.data, contract.endDate);
	const depositDue = contract.depositAmountCents ?? 0;
	const depositMissing = contract.depositWaivedReason
		? 0
		: Math.max(0, depositDue - contract.depositHeldCents);
	const odometerValue = Number(odometer);
	const odometerValid =
		odometer.trim() !== "" &&
		Number.isInteger(odometerValue) &&
		odometerValue >= 0;

	const steps: StepDefinition[] = [
		{
			key: "client",
			label: t.handover.etapes.client,
			state: client.isPending ? "todo" : clientIssue ? "blocked" : "done",
			note: clientIssue ?? undefined,
		},
		{
			key: "deposit",
			label: t.handover.etapes.caution,
			state: depositMissing > 0 ? "blocked" : "done",
			note:
				depositMissing > 0
					? t.handover.cautionManquante(
							formatMoney(depositMissing, contract.depositCurrency),
						)
					: undefined,
		},
		{
			key: "vehicle",
			label: t.handover.etapes.vehicule,
			state: odometerValid && photosReady ? "done" : "todo",
			note: photosReady
				? undefined
				: t.handover.photosManquantes(photoUrls.length, DEPARTURE_PHOTOS),
		},
		{
			key: "signature",
			label: t.handover.etapes.signature,
			state: contract.signedAt ? "done" : "todo",
			note: contract.signedAt ? undefined : t.handover.nonSigne,
		},
	];

	const blocked = steps.some((step) => step.state === "blocked");
	const ready = !blocked && odometerValid && photosReady && !client.isPending;
	const dirty = odometer.trim() !== "" || signature !== null;
	const step = steps[current] ?? steps[0];

	const submit = () => {
		setTouched(true);
		setServerError(null);
		if (!odometerValid || !photosReady) {
			setCurrent(2);
			return;
		}
		depart.mutate({
			rentalContractId: contract.id,
			type: "CHECK_OUT",
			odometer: odometerValue,
			fuelLevel,
			photoUrls,
		});
	};

	return (
		<HandoverDialog
			title={t.handover.departTitre}
			description={`${contactName(contract.contact)} · ${contract.vehicle.make} ${contract.vehicle.model} · ${contract.vehicle.plateNumber}`}
			dirty={dirty}
			onClose={onClose}
			steps={<StepList steps={steps} current={current} onSelect={setCurrent} />}
			footer={
				<FlowNavigation
					current={current}
					total={steps.length}
					onMove={setCurrent}
					final={
						<Button
							pending={depart.isPending}
							disabled={!ready}
							onClick={submit}
						>
							{t.handover.enregistrerLeDepart}
						</Button>
					}
				/>
			}
		>
			<StepHeading
				index={current}
				total={steps.length}
				label={step?.label ?? ""}
			/>

			{current === 0 ? (
				<div className="flex flex-col gap-4">
					<p className="font-medium text-base leading-6">
						{contactName(contract.contact)}
					</p>
					{clientIssue ? (
						<Blocker>{clientIssue}</Blocker>
					) : client.data ? (
						<Done>{t.handover.clientVerifie}</Done>
					) : null}
					<p className="text-muted-foreground text-sm">
						{t.handover.conducteursVerifies}
					</p>
					<Button
						variant="outline"
						className="self-start"
						onClick={() =>
							openRecord({ kind: "contact", id: contract.contact.id })
						}
					>
						{t.handover.ouvrirFicheClient}
					</Button>
				</div>
			) : null}

			{current === 1 ? (
				<div className="flex flex-col gap-4">
					<dl className="grid grid-cols-2 gap-4 text-sm">
						<div className="flex flex-col gap-1">
							<dt className="text-muted-foreground">
								{t.handover.cautionDemandee}
							</dt>
							<dd className="font-numeric font-semibold">
								{formatMoney(depositDue, contract.depositCurrency)}
							</dd>
						</div>
						<div className="flex flex-col gap-1">
							<dt className="text-muted-foreground">
								{t.handover.cautionEncaisseeMontant}
							</dt>
							<dd className="font-numeric font-semibold">
								{formatMoney(
									contract.depositHeldCents,
									contract.depositCurrency,
								)}
							</dd>
						</div>
					</dl>
					{contract.depositWaivedReason ? (
						<Done>
							{t.handover.cautionDerogation(contract.depositWaivedReason)}
						</Done>
					) : depositDue === 0 ? (
						<Done>{t.handover.cautionAucune}</Done>
					) : depositMissing > 0 ? (
						<>
							<Blocker>{steps[1]?.note}</Blocker>
							<Button
								variant="outline"
								className="self-start"
								onClick={onOpenPayments}
							>
								{t.handover.allerAuxPaiements}
							</Button>
						</>
					) : (
						<Done>{t.handover.cautionEncaissee}</Done>
					)}
				</div>
			) : null}

			{current === 2 ? (
				<FieldGroup>
					<p className="text-muted-foreground text-sm">
						{t.handover.vehiculeAide}
					</p>
					<Field data-invalid={touched && !odometerValid ? true : undefined}>
						<FieldLabel htmlFor={odometerId}>
							{t.handover.kilometrage} ({t.handover.km})
						</FieldLabel>
						<Input
							id={odometerId}
							value={odometer}
							inputMode="numeric"
							autoComplete="off"
							aria-invalid={touched && !odometerValid ? true : undefined}
							onChange={(event) =>
								setOdometer(event.target.value.replace(/\D/g, ""))
							}
							onBlur={() => setTouched(true)}
						/>
						{touched && !odometerValid ? (
							<FieldError>{t.handover.kilometrageRequis}</FieldError>
						) : null}
					</Field>
					<Field>
						<FieldLabel htmlFor={fuelId}>{t.handover.carburant}</FieldLabel>
						<Select
							value={fuelLevel}
							onValueChange={(next) => setFuelLevel(next as FuelLevel)}
						>
							<SelectTrigger id={fuelId} className="w-full">
								<SelectValue />
							</SelectTrigger>
							<SelectContent>
								{FUEL_LEVELS.map((option) => (
									<SelectItem key={option.value} value={option.value}>
										{option.label}
									</SelectItem>
								))}
							</SelectContent>
						</Select>
					</Field>
					{photosRequired ? (
						<Field>
							<FieldLabel htmlFor={photosId}>
								{t.contractSheet.photosDepart(
									photoUrls.length,
									DEPARTURE_PHOTOS,
								)}
							</FieldLabel>
							<Input
								id={photosId}
								type="file"
								accept="image/jpeg,image/png"
								capture="environment"
								multiple
								disabled={uploadPhotos.isPending}
								onChange={(event) => {
									if (event.target.files?.length) {
										uploadPhotos.mutate(event.target.files);
									}
									event.target.value = "";
								}}
							/>
						</Field>
					) : (
						<p className="text-muted-foreground text-xs">
							{t.handover.photosAbsentes}
						</p>
					)}
				</FieldGroup>
			) : null}

			{current === 3 ? (
				contract.signedAt ? (
					<Done>{t.handover.signe(contract.signerName ?? "")}</Done>
				) : (
					<FieldGroup>
						<Field>
							<FieldLabel htmlFor={nameId}>
								{t.handover.nomSignataire}
							</FieldLabel>
							<Input
								id={nameId}
								value={signerName}
								autoComplete="name"
								onChange={(event) => setSignerName(event.target.value)}
							/>
						</Field>
						<SignaturePad
							label={t.handover.zoneSignature}
							clearLabel={t.handover.effacer}
							onChange={setSignature}
							action={
								<Button
									variant="outline"
									pending={sign.isPending}
									disabled={signature === null || signerName.trim() === ""}
									onClick={() => {
										if (signature === null) return;
										sign.mutate({ id: contract.id, signerName, signature });
									}}
								>
									{t.handover.signer}
								</Button>
							}
						/>
					</FieldGroup>
				)
			) : null}

			{current === steps.length - 1 && serverError ? (
				<Blocker>{serverError}</Blocker>
			) : null}
			{current === steps.length - 1 && !serverError && blocked ? (
				<Blocker>
					{steps
						.filter((item) => item.state === "blocked")
						.map((item) => item.note)
						.join(" ")}
				</Blocker>
			) : null}
		</HandoverDialog>
	);
}

function ReturnDialog({
	contract,
	onClose,
}: {
	contract: RentalContract;
	onClose: () => void;
}) {
	const trpc = useTRPC();
	const cache = useCrmCache();
	const odometerId = useId();
	const fuelId = useId();
	const damageId = useId();
	const [current, setCurrent] = useState(0);
	const [odometer, setOdometer] = useState("");
	const [fuelLevel, setFuelLevel] = useState<FuelLevel>("FULL");
	const [touched, setTouched] = useState(false);
	const [damaged, setDamaged] = useState(false);
	const [damage, setDamage] = useState<Damage>({
		description: "",
		estimate: "",
	});
	const [serverError, setServerError] = useState<string | null>(null);

	const inspections = useQuery(
		trpc.vehicleInspections.listByContract.queryOptions({
			rentalContractId: contract.id,
		}),
	);
	const checkOut = inspections.data?.find((row) => row.type === "CHECK_OUT");

	const save = useMutation(
		trpc.vehicleInspections.create.mutationOptions({
			onSuccess: async () => {
				await cache.rentalContract(contract.id);
				toast.success(t.handover.retourEnregistre);
				onClose();
			},
			onError: (error) => setServerError(error.message),
		}),
	);

	const departureKm = contract.mileageAtPickup ?? checkOut?.odometer ?? null;
	const departureFuel =
		contract.fuelLevelAtPickup ??
		(checkOut?.fuelLevel as FuelLevel | undefined) ??
		null;
	const odometerValue = Number(odometer);
	const odometerEntered =
		odometer.trim() !== "" && Number.isInteger(odometerValue);
	const belowDeparture =
		odometerEntered && departureKm !== null && odometerValue < departureKm;
	const odometerValid = odometerEntered && !belowDeparture;
	const estimate = parseAmount(damage.estimate);
	const damageValid =
		!damaged ||
		(damage.description.trim() !== "" &&
			Number.isFinite(estimate) &&
			estimate >= 0);

	const steps: StepDefinition[] = [
		{
			key: "readings",
			label: t.handover.etapes.releves,
			state: belowDeparture ? "blocked" : odometerValid ? "done" : "todo",
			note: belowDeparture ? t.handover.kmInferieur : undefined,
		},
		{
			key: "damage",
			label: t.handover.etapes.degats,
			state: damageValid ? (damaged ? "done" : "todo") : "blocked",
			note: damageValid ? undefined : t.handover.dommageIncomplet,
		},
		{
			key: "compare",
			label: t.handover.etapes.comparaison,
			state: "todo",
		},
	];

	const dirty = odometer.trim() !== "" || damaged;
	const step = steps[current] ?? steps[0];

	const submit = () => {
		setTouched(true);
		setServerError(null);
		if (!odometerValid) {
			setCurrent(0);
			return;
		}
		if (!damageValid) {
			setCurrent(1);
			return;
		}
		save.mutate({
			rentalContractId: contract.id,
			type: "CHECK_IN",
			odometer: odometerValue,
			fuelLevel,
			damageNotes: damaged ? damage.description : undefined,
			damageEstimateCents: damaged ? Math.round(estimate) * 100 : undefined,
		});
	};

	const kmGap =
		odometerEntered && departureKm !== null
			? odometerValue - departureKm
			: null;
	const fuelGap =
		departureFuel !== null
			? FUEL_RANK[departureFuel] - FUEL_RANK[fuelLevel]
			: null;

	const rows = [
		{
			key: "km",
			label: t.handover.kilometrage,
			departure:
				departureKm === null
					? t.handover.nonRenseigne
					: `${formatKm(departureKm)} ${t.handover.km}`,
			back: odometerEntered
				? `${formatKm(odometerValue)} ${t.handover.km}`
				: t.handover.nonRenseigne,
			gap:
				kmGap === null ? null : kmGap < 0 ? (
					<StatusIndicator tone="error" label={t.handover.kmInferieur} />
				) : (
					<span className="font-numeric font-semibold">
						{t.handover.kmParcourus(formatKm(kmGap))}
					</span>
				),
		},
		{
			key: "fuel",
			label: t.handover.carburant,
			departure: fuelLabel(departureFuel),
			back: fuelLabel(fuelLevel),
			gap:
				fuelGap === null ? null : fuelGap > 0 ? (
					<StatusIndicator
						tone="warning"
						label={t.handover.carburantManquant(fuelGap)}
						wrap
					/>
				) : fuelGap < 0 ? (
					<span>{t.handover.carburantPlus}</span>
				) : (
					<span className="text-muted-foreground">
						{t.handover.carburantIdentique}
					</span>
				),
		},
		{
			key: "damage",
			label: t.handover.degats,
			departure: checkOut?.damageNotes || t.handover.aucunDegat,
			back: damaged
				? damage.description || t.handover.nonRenseigne
				: t.handover.aucunDegat,
			gap: damaged ? (
				<StatusIndicator tone="error" label={t.handover.nouveauDommage} wrap />
			) : null,
		},
	];

	const comparison = (
		<div className="flex flex-col gap-2">
			<div className="hidden grid-cols-4 gap-4 border-b pb-2 text-muted-foreground text-xs leading-4 md:grid">
				<span>{t.handover.mesure}</span>
				<span>{t.handover.depart}</span>
				<span>{t.handover.retour}</span>
				<span>{t.handover.ecart}</span>
			</div>
			{rows.map((row) => (
				<div
					key={row.key}
					className="grid grid-cols-3 gap-x-4 gap-y-1 border-b py-2 text-sm leading-6 last:border-b-0 md:grid-cols-4"
				>
					<span className="col-span-3 font-medium md:col-span-1">
						{row.label}
					</span>
					<span className="flex flex-col">
						<span className="text-muted-foreground text-xs md:hidden">
							{t.handover.depart}
						</span>
						<span className="font-numeric break-words">{row.departure}</span>
					</span>
					<span className="flex flex-col">
						<span className="text-muted-foreground text-xs md:hidden">
							{t.handover.retour}
						</span>
						<span className="font-numeric break-words">{row.back}</span>
					</span>
					<span className="flex flex-col">
						<span className="text-muted-foreground text-xs md:hidden">
							{t.handover.ecart}
						</span>
						<span>{row.gap ?? "–"}</span>
					</span>
				</div>
			))}
		</div>
	);

	return (
		<HandoverDialog
			title={t.handover.retourTitre}
			description={`${contactName(contract.contact)} · ${contract.vehicle.make} ${contract.vehicle.model} · ${contract.vehicle.plateNumber}`}
			dirty={dirty}
			onClose={onClose}
			steps={<StepList steps={steps} current={current} onSelect={setCurrent} />}
			footer={
				<FlowNavigation
					current={current}
					total={steps.length}
					onMove={setCurrent}
					final={
						<Button
							pending={save.isPending}
							disabled={!odometerValid || !damageValid}
							onClick={submit}
						>
							{t.handover.enregistrerLeRetour}
						</Button>
					}
				/>
			}
		>
			<StepHeading
				index={current}
				total={steps.length}
				label={step?.label ?? ""}
			/>

			{current === 0 ? (
				<FieldGroup>
					<Field data-invalid={touched && !odometerValid ? true : undefined}>
						<FieldLabel htmlFor={odometerId}>
							{t.handover.kilometrage} ({t.handover.km})
						</FieldLabel>
						<Input
							id={odometerId}
							value={odometer}
							inputMode="numeric"
							autoComplete="off"
							aria-invalid={touched && !odometerValid ? true : undefined}
							onChange={(event) =>
								setOdometer(event.target.value.replace(/\D/g, ""))
							}
							onBlur={() => setTouched(true)}
						/>
						<p className="text-muted-foreground text-sm">
							{t.handover.depart} :{" "}
							<span className="font-numeric">
								{departureKm === null
									? t.handover.nonRenseigne
									: `${formatKm(departureKm)} ${t.handover.km}`}
							</span>
						</p>
						{touched && !odometerValid ? (
							<FieldError>
								{belowDeparture
									? t.handover.kmInferieurAuDepart
									: t.handover.kilometrageRequis}
							</FieldError>
						) : null}
					</Field>
					<Field>
						<FieldLabel htmlFor={fuelId}>{t.handover.carburant}</FieldLabel>
						<Select
							value={fuelLevel}
							onValueChange={(next) => setFuelLevel(next as FuelLevel)}
						>
							<SelectTrigger id={fuelId} className="w-full">
								<SelectValue />
							</SelectTrigger>
							<SelectContent>
								{FUEL_LEVELS.map((option) => (
									<SelectItem key={option.value} value={option.value}>
										{option.label}
									</SelectItem>
								))}
							</SelectContent>
						</Select>
						<p className="text-muted-foreground text-sm">
							{t.handover.depart} : {fuelLabel(departureFuel)}
						</p>
					</Field>
				</FieldGroup>
			) : null}

			{current === 1 ? (
				<FieldGroup>
					<p className="text-muted-foreground text-sm">
						{t.handover.depart} :{" "}
						{checkOut?.damageNotes || t.handover.aucunDegat}
					</p>
					<Field orientation="horizontal">
						<Switch
							id={damageId}
							checked={damaged}
							onCheckedChange={setDamaged}
						/>
						<FieldLabel htmlFor={damageId}>
							{t.handover.dommageConstate}
						</FieldLabel>
					</Field>
					{damaged ? (
						<DamageFields damage={damage} onChange={setDamage} />
					) : null}
				</FieldGroup>
			) : null}

			{current === 2 ? comparison : null}

			{current === steps.length - 1 && serverError ? (
				<Blocker>{serverError}</Blocker>
			) : null}
		</HandoverDialog>
	);
}
