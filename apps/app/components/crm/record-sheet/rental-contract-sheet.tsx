"use client";

import Add from "@carbon/icons-react/es/Add";
import Calendar from "@carbon/icons-react/es/Calendar";
import Close from "@carbon/icons-react/es/Close";
import Currency from "@carbon/icons-react/es/Currency";
import Edit from "@carbon/icons-react/es/Edit";
import OverflowMenuVertical from "@carbon/icons-react/es/OverflowMenuVertical";
import PiggyBank from "@carbon/icons-react/es/PiggyBank";
import TrashCan from "@carbon/icons-react/es/TrashCan";
import UserAvatar from "@carbon/icons-react/es/UserAvatar";
import UserMultiple from "@carbon/icons-react/es/UserMultiple";
import Wallet from "@carbon/icons-react/es/Wallet";
import Warning from "@carbon/icons-react/es/Warning";
import { normalizeCurrency } from "@crm/db/currency";
import type { FieldValueJson } from "@crm/db/fields";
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
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@crm/ui/components/dialog";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuTrigger,
} from "@crm/ui/components/dropdown-menu";
import { EmptyCellValue } from "@crm/ui/components/empty-cell";
import { Field, FieldLabel } from "@crm/ui/components/field";
import { Icon } from "@crm/ui/components/icon";
import { Input } from "@crm/ui/components/input";
import { PersonAvatar } from "@crm/ui/components/person-avatar";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@crm/ui/components/select";
import {
	SimpleTable,
	type SimpleTableColumn,
	SimpleTableRow,
} from "@crm/ui/components/simple-table";
import { StatusIndicator } from "@crm/ui/components/status-indicator";
import { Switch } from "@crm/ui/components/switch";
import { TableCell } from "@crm/ui/components/table";
import { Textarea } from "@crm/ui/components/textarea";
import {
	Tooltip,
	TooltipContent,
	TooltipTrigger,
} from "@crm/ui/components/tooltip";
import { formatMoney, parseAmount } from "@crm/ui/lib/format";
import { cn } from "@crm/ui/lib/utils";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useId, useState } from "react";
import { toast } from "sonner";
import { AgentPanel } from "@/components/crm/agent-panel";
import { contactName } from "@/components/crm/contact-name";
import { FieldsCog, RecordFields } from "@/components/crm/fields/record-fields";
import {
	InlineDateField,
	InlineField,
	InlineTextArea,
	savingValue,
} from "@/components/crm/inline-field";
import { OwnerCell } from "@/components/crm/owner-cell";
import { RentalStatusMenu } from "@/components/crm/status-change";
import { StatusStepper } from "@/components/crm/status-stepper";
import { Timeline } from "@/components/crm/timeline/timeline";
import type { DamageAnnotationDraft } from "@/components/crm/vehicle-damage/vehicle-damage-editor";
import { VehicleDamageEditor } from "@/components/crm/vehicle-damage/vehicle-damage-editor";
import {
	DetailSheetBody,
	DetailSheetEmpty,
	DetailSheetProperties,
	DetailSheetProperty,
	DetailSheetSection,
	DetailSheetStat,
	DetailSheetStats,
	type DetailSheetTab,
	PROPERTY_LABEL,
	PROPERTY_ROW,
} from "@/components/detail-sheet";
import { LocalDateTime, LocalDay } from "@/components/local-date-time";
import { t } from "@/lib/i18n";
import { savingField } from "@/lib/pending-field";
import { reportedAmount } from "@/lib/reported-money";
import { useCrmCache } from "@/lib/trpc/cache";
import { useTRPC } from "@/lib/trpc/client";
import type { RouterOutputs } from "@/lib/trpc/types";
import { uploadErrorMessage } from "@/lib/upload-error";
import { usePermission } from "@/lib/use-permission";
import { ContractBilling } from "./contract-billing";
import { NextContractAction } from "./contract-handover";
import {
	type Damage,
	DamageFields,
	DeliverySection,
	DepositWaiver,
	DisputeSection,
} from "./contract-lifecycle";
import { QuickAddForm } from "./quick-add";
import { AttachDriver } from "./quick-add-rental";
import { RecordActions } from "./record-actions";
import { AddRow, MoneyAmount, RecordSheetFrame } from "./record-parts";
import { useOpenRecord, useRecordSheetView } from "./record-stack";

type RentalContract = RouterOutputs["rentalContracts"]["byId"];
type ContractIncidentRow = {
	id: string;
	type: string;
	description: string;
	insuranceStatus: string;
};

const FUEL_OPTIONS = [
	{ value: "FULL", label: t.contractSheet.plein },
	{ value: "THREE_QUARTER", label: "3/4" },
	{ value: "HALF", label: t.contractSheet.moitie },
	{ value: "QUARTER", label: "1/4" },
	{ value: "EMPTY", label: t.contractSheet.vide },
];

const PAYMENT_TYPE_OPTIONS = [
	{ value: "RENTAL_FEE", label: t.contractSheet.location },
	{ value: "DEPOSIT", label: t.contractSheet.caution },
	{ value: "DEPOSIT_REFUND", label: t.contractSheet.remboursementDeCaution },
	{ value: "EXTRA_FEE", label: t.contractSheet.fraisSupplementaires },
	{ value: "PENALTY", label: t.contractSheet.penalite },
	{ value: "MAINTENANCE_CHARGE", label: t.contractSheet.fraisDEntretien },
];

const PAYMENT_METHOD_OPTIONS = [
	{ value: "CASH", label: t.contractSheet.especes },
	{ value: "WAVE", label: t.contractSheet.wave },
	{ value: "ORANGE_MONEY", label: t.contractSheet.orangeMoney },
	{ value: "CARD", label: t.contractSheet.carteBancaire },
	{ value: "BANK_TRANSFER", label: t.contractSheet.virementBancaire },
];

const PAYMENT_STATUS_OPTIONS = [
	{ value: "PENDING", label: t.contractSheet.enAttente },
	{ value: "COMPLETED", label: t.contractSheet.encaisse },
	{ value: "FAILED", label: t.contractSheet.echoue },
	{ value: "REFUNDED", label: t.contractSheet.rembourse },
];

const DRIVER_COLUMNS: SimpleTableColumn[] = [
	{
		id: "name",
		header: t.contractSheet.nom,
		width: "w-[36%]",
		className: "pl-6",
	},
	{ id: "role", header: t.contractSheet.role, width: "w-[28%]" },
	{ id: "remove", srLabel: t.contractSheet.retirer, width: "w-10" },
];

const PAYMENT_COLUMNS: SimpleTableColumn[] = [
	{ id: "type", header: t.contractSheet.type, width: "w-[20%]" },
	{ id: "method", header: t.contractSheet.mode, width: "w-[18%]" },
	{
		id: "amount",
		header: t.contractSheet.montant,
		width: "w-[16%]",
		align: "right" as const,
	},
	{ id: "when", header: t.contractSheet.date, width: "w-[18%]" },
	{ id: "status", header: t.contractSheet.statut, width: "w-[18%]" },
	{ id: "actions", srLabel: t.contractSheet.actions, width: "w-10" },
];

const INCIDENT_COLUMNS: SimpleTableColumn[] = [
	{
		id: "type",
		header: t.contractSheet.type,
		width: "w-[16%]",
		className: "pl-6",
	},
	{ id: "description", header: t.contractSheet.description, width: "w-[40%]" },
	{ id: "insurance", header: t.contractSheet.assurance, width: "w-[18%]" },
];

const DATE_OPTIONS: Intl.DateTimeFormatOptions = {
	month: "short",
	day: "numeric",
	year: "numeric",
};

function depositTone(status: RentalContract["depositStatus"]) {
	if (status === "RETURNED") return "success" as const;
	if (status === "PARTIALLY_RETURNED") return "warning" as const;
	if (status === "FORFEITED") return "error" as const;
	return "neutral" as const;
}

function depositLabel(status: RentalContract["depositStatus"]) {
	return {
		HELD: t.contractSheet.retenue,
		PARTIALLY_RETURNED: t.contractSheet.partiellementRemboursee,
		RETURNED: t.contractSheet.remboursee,
		FORFEITED: t.contractSheet.perdue,
	}[status];
}

function depositRetainedCents(contract: RentalContract): number {
	if (contract.depositStatus === "HELD") return 0;
	const due = contract.depositAmountCents ?? 0;
	if (contract.depositReturnedAmountCents === null) return due;
	return Math.max(0, due - contract.depositReturnedAmountCents);
}

function isOutgoingPayment(type: string): boolean {
	return type === "DEPOSIT_REFUND";
}

function paymentStatusTone(status: string) {
	if (status === "COMPLETED") return "success" as const;
	if (status === "FAILED") return "error" as const;
	if (status === "REFUNDED") return "info" as const;
	return "neutral" as const;
}

export function RentalContractSheet({ contractId }: { contractId: string }) {
	const trpc = useTRPC();
	const openRecord = useOpenRecord();
	const {
		tab,
		setTab,
		form: adding,
		setForm: setAdding,
	} = useRecordSheetView("overview");

	const query = useQuery(
		trpc.rentalContracts.byId.queryOptions({ id: contractId }),
	);
	const contract = query.data;
	const billing = useQuery({
		...trpc.invoices.forContract.queryOptions({ rentalContractId: contractId }),
		enabled: Boolean(contract),
	});

	const tabs: DetailSheetTab[] = contract
		? [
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
					value: "activity",
					label: t.contractSheet.activite,
					content: <Timeline anchor={{ rentalContractId: contract.id }} />,
				},
				{
					value: "drivers",
					label: t.contractSheet.conducteurs,
					count: contract.drivers.length,
					content: (
						<ContractDrivers
							contract={contract}
							adding={adding === "driver"}
							onAdd={() => setAdding("driver")}
							onDone={() => setAdding(null)}
						/>
					),
				},
				{
					value: "incidents",
					label: t.contractSheet.incidents,
					destructive: true,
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
			]
		: [];

	return (
		<RecordSheetFrame
			loading={query.isPending}
			error={query.error?.message ?? null}
			title={
				contract
					? `${contract.vehicle.make} ${contract.vehicle.model}`
					: t.contractSheet.contratDeLocation
			}
			description={
				contract ? (
					<button
						type="button"
						onClick={() =>
							openRecord({ kind: "contact", id: contract.contact.id })
						}
						className="text-foreground underline-offset-2 hover:underline"
					>
						{contactName(contract.contact)}
					</button>
				) : undefined
			}
			actions={
				contract ? (
					<>
						<NextContractAction
							contract={contract}
							onOpenPayments={() => setTab("payments")}
						/>
						<RentalStatusMenu
							contractId={contract.id}
							status={contract.status}
							variant="control"
						/>
						<RecordActions
							record={{ kind: "rentalContract", id: contract.id }}
							name={`${contract.vehicle.make} ${contract.vehicle.model}`}
							consequence={t.contractSheet.sesPaiementsIncidentsEtatsDesLieux}
						/>
					</>
				) : null
			}
			stats={
				contract ? (
					<DetailSheetStats>
						<DetailSheetStat label={t.handover.soldeRestantDu} icon={Currency}>
							{billing.data ? (
								<span className="font-numeric font-semibold">
									{formatMoney(
										billing.data.balanceCents,
										billing.data.currency,
									)}
								</span>
							) : (
								<EmptyCellValue />
							)}
						</DetailSheetStat>
						<DetailSheetStat label={t.contractSheet.total} icon={Wallet}>
							<MoneyAmount
								{...reportedAmount(
									contract,
									contract.totalAmountCents ?? 0,
									contract.currency,
								)}
							/>
						</DetailSheetStat>
						<DetailSheetStat label={t.contractSheet.caution} icon={PiggyBank}>
							<StatusIndicator
								tone={depositTone(contract.depositStatus)}
								label={depositLabel(contract.depositStatus)}
								className="text-primary-foreground"
							/>
						</DetailSheetStat>
						<DetailSheetStat label={t.contractSheet.dates} icon={Calendar}>
							<span className="text-primary-foreground/80">
								<LocalDay date={contract.startDate} /> –{" "}
								<LocalDay date={contract.endDate} />
							</span>
						</DetailSheetStat>
						<DetailSheetStat label={t.contractSheet.vendeur} icon={UserAvatar}>
							<OwnerCell owner={contract.owner} />
						</DetailSheetStat>
					</DetailSheetStats>
				) : null
			}
			note={
				contract?.isLate ? (
					<StatusIndicator tone="error" label={t.contractSheet.enRetard} />
				) : null
			}
			tabs={tabs}
			tab={tab}
			onTabChange={setTab}
		/>
	);
}

type MileageTier = { kilometers: number | null; pricePerKmCents: number };
type MileageTierDraft = MileageTier & { localId: string };

function MileageTiers({
	rules,
	currency,
	saving,
	onSave,
}: {
	rules: MileageTier[];
	currency: string;
	saving: boolean;
	onSave: (rules: MileageTier[]) => void;
}) {
	const [tiers, setTiers] = useState<MileageTierDraft[]>(() =>
		rules.map((rule) => ({ ...rule, localId: crypto.randomUUID() })),
	);

	const commit = (next: MileageTierDraft[]) => {
		setTiers(next);
		onSave(next.map(({ localId: _localId, ...rule }) => rule));
	};

	const updateTier = (localId: string, patch: Partial<MileageTier>) => {
		commit(
			tiers.map((tier) =>
				tier.localId === localId ? { ...tier, ...patch } : tier,
			),
		);
	};

	const removeTier = (localId: string) => {
		commit(tiers.filter((tier) => tier.localId !== localId));
	};

	const addTier = () => {
		if (tiers.length === 0) {
			commit([
				{ localId: crypto.randomUUID(), kilometers: null, pricePerKmCents: 0 },
			]);
			return;
		}
		const last = tiers[tiers.length - 1];
		const previousBound =
			tiers.length > 1 ? tiers[tiers.length - 2]?.kilometers : null;
		commit([
			...tiers.slice(0, -1),
			{
				localId: crypto.randomUUID(),
				kilometers: (previousBound ?? 0) + 50,
				pricePerKmCents: last?.pricePerKmCents ?? 0,
			},
			{ localId: crypto.randomUUID(), kilometers: null, pricePerKmCents: 0 },
		]);
	};

	return (
		<div className="space-y-2">
			{tiers.length === 0 ? (
				<p className="text-muted-foreground text-xs">
					{t.contractSheet.aucuneTrancheLeTarifKilometriqueSimple}
				</p>
			) : (
				<div className="space-y-2">
					{tiers.map((tier, index) => {
						const isLast = index === tiers.length - 1;
						return (
							<div key={tier.localId} className="flex items-center gap-2">
								{isLast ? (
									<span className="w-28 shrink-0 text-muted-foreground text-xs">
										{t.contractSheet.auDela}
									</span>
								) : (
									<span className="flex shrink-0 items-center gap-2 text-muted-foreground text-xs">
										{t.contractSheet.jusquA}
										<Input
											type="number"
											inputMode="numeric"
											min={1}
											defaultValue={tier.kilometers ?? ""}
											className="h-7 max-w-16 px-2 text-xs"
											onBlur={(event) => {
												const value = Number.parseInt(event.target.value, 10);
												if (Number.isFinite(value) && value > 0) {
													updateTier(tier.localId, { kilometers: value });
												}
											}}
										/>
										{t.contractSheet.km}
									</span>
								)}
								<Input
									type="number"
									inputMode="decimal"
									min={0}
									step="0.01"
									defaultValue={tier.pricePerKmCents / 100}
									className="h-7 max-w-20 px-2 text-xs"
									onBlur={(event) => {
										const value = parseAmount(event.target.value);
										if (Number.isFinite(value) && value >= 0) {
											updateTier(tier.localId, {
												pricePerKmCents: Math.round(value * 100),
											});
										}
									}}
								/>
								<span className="shrink-0 text-muted-foreground text-xs">
									{currency}
									{t.contractSheet.km2}
								</span>
								<Button
									variant="ghost"
									size="icon-xs"
									disabled={saving}
									onClick={() => removeTier(tier.localId)}
								>
									<Icon icon={TrashCan} />
									<span className="sr-only">
										{t.contractSheet.supprimerCetteTranche}
									</span>
								</Button>
							</div>
						);
					})}
				</div>
			)}
			<Button variant="outline" size="xs" disabled={saving} onClick={addTier}>
				<Icon icon={Add} data-icon="inline-start" />
				{t.contractSheet.ajouterUneTranche}
			</Button>
		</div>
	);
}

function daysBetween(start: string, end: string): number {
	const diff = new Date(end).getTime() - new Date(start).getTime();
	return Math.max(1, Math.ceil(diff / (24 * 60 * 60 * 1000)));
}

function ContractCostSummary({
	contract,
	currency,
}: {
	contract: RentalContract;
	currency: string;
}) {
	const days = daysBetween(contract.startDate, contract.endDate);
	const rentalAmountCents = (contract.pricePerDayCents ?? 0) * days;
	const extraMileageAmountCents = contract.extraMileageAmountCents;
	const depositSettled = contract.depositStatus !== "HELD";
	const retainedDepositCents = depositRetainedCents(contract);

	const Line = ({
		label,
		amountCents,
		muted = true,
	}: {
		label: string;
		amountCents: number;
		muted?: boolean;
	}) => (
		<div className="flex items-center justify-between gap-4 text-sm">
			<span className={muted ? "text-muted-foreground" : "font-medium"}>
				{label}
			</span>
			<span className={cn("font-numeric", !muted && "font-medium")}>
				{formatMoney(amountCents, currency)}
			</span>
		</div>
	);

	return (
		<div className="space-y-2">
			<Line
				label={t.contractSheet.rentalLine(
					days,
					formatMoney(contract.pricePerDayCents ?? 0, currency),
				)}
				amountCents={rentalAmountCents}
			/>
			{extraMileageAmountCents !== null && extraMileageAmountCents !== 0 ? (
				<Line
					label={t.contractSheet.kilometrageSupplementaire}
					amountCents={extraMileageAmountCents}
				/>
			) : null}
			{contract.driverDailySupplementCents > 0 ? (
				<Line
					label={t.bookings.supplementChauffeur}
					amountCents={contract.driverDailySupplementCents * days}
				/>
			) : null}
			{contract.deliveryFeeCents > 0 ? (
				<Line
					label={t.bookings.fraisLivraison}
					amountCents={contract.deliveryFeeCents}
				/>
			) : null}
			{contract.lateFeeCents > 0 ? (
				<Line
					label={t.bookings.penaliteRetard(contract.lateDays)}
					amountCents={contract.lateFeeCents}
				/>
			) : null}
			{contract.damageAmountCents ? (
				<Line
					label={t.bookings.degats}
					amountCents={contract.damageAmountCents}
				/>
			) : null}
			{retainedDepositCents > 0 && contract.damageAmountCents === null ? (
				<Line
					label={t.contractSheet.cautionRetenue}
					amountCents={retainedDepositCents}
				/>
			) : null}
			<div className="border-t pt-2">
				<Line
					label={t.contractSheet.total}
					amountCents={contract.totalAmountCents ?? 0}
					muted={false}
				/>
			</div>
			{!depositSettled && extraMileageAmountCents === null ? (
				<p className="pt-1 text-muted-foreground text-xs">
					{t.contractSheet.leKilometrageSupplementaireEtLaCaution}
				</p>
			) : null}
			<div className="flex items-center justify-between gap-4 border-t pt-2 text-xs">
				<span className="text-muted-foreground">
					{t.contractSheet.caution2}
					{depositLabel(contract.depositStatus)})
				</span>
				<span className="font-numeric text-muted-foreground">
					{formatMoney(
						contract.depositAmountCents ?? 0,
						contract.depositCurrency,
					)}
				</span>
			</div>
			{depositSettled && retainedDepositCents > 0 ? (
				<div className="flex items-center justify-between gap-4 text-xs">
					<span className="text-muted-foreground">
						{t.contractSheet.dontRetenu}
					</span>
					<span className="font-numeric text-muted-foreground">
						{formatMoney(retainedDepositCents, contract.depositCurrency)}
					</span>
				</div>
			) : null}
		</div>
	);
}

function ContractOverview({ contract }: { contract: RentalContract }) {
	const trpc = useTRPC();
	const cache = useCrmCache();

	const update = useMutation(
		trpc.rentalContracts.update.mutationOptions({
			onSuccess: () => cache.rentalContract(contract.id, { settle: "record" }),
			onError: (error) => toast.error(error.message),
		}),
	);

	const setDeposit = useMutation(
		trpc.rentalContracts.setDepositStatus.mutationOptions({
			onSuccess: () => cache.rentalContract(contract.id),
			onError: (error) => toast.error(error.message),
		}),
	);

	const maySetTariff = usePermission("tariff.write");
	const saveFields = (fields: Record<string, FieldValueJson>) =>
		update.mutate({ id: contract.id, data: { fields } });

	const isSavingField = savingValue(update);
	const isSaving = savingField(update);

	const save = (data: Parameters<typeof update.mutate>[0]["data"]) =>
		update.mutate({ id: contract.id, data });

	const currency = normalizeCurrency(contract.currency) || contract.currency;

	return (
		<DetailSheetBody>
			<DetailSheetSection title={t.contractSheet.statut}>
				<StatusStepper contractId={contract.id} status={contract.status} />

				{contract.cancelledReason ? (
					<DetailSheetProperties>
						<DetailSheetProperty label={t.contractSheet.annuleLe}>
							{contract.cancelledAt ? (
								<LocalDateTime
									date={contract.cancelledAt}
									options={DATE_OPTIONS}
								/>
							) : (
								<EmptyCellValue />
							)}
						</DetailSheetProperty>
						<DetailSheetProperty label={t.contractSheet.motif} wide>
							{contract.cancelledReason}
						</DetailSheetProperty>
					</DetailSheetProperties>
				) : null}
			</DetailSheetSection>

			<div className="flex flex-col border-b lg:flex-row lg:items-stretch">
				<DetailSheetSection
					title={t.contractSheet.details}
					action={<FieldsCog kind="rentalContract" />}
					className="max-lg:border-b border-b-0 lg:flex-1 lg:border-r"
				>
					<DetailSheetProperties>
						<div className={cn(PROPERTY_ROW, "items-center")}>
							<span className={PROPERTY_LABEL}>{t.contractSheet.depart}</span>
							<div className="flex min-w-0 items-center gap-2">
								<InlineDateField
									label={t.contractSheet.dateDeDepart}
									value={contract.startDate}
									saving={isSaving("startDate")}
									onSave={(next) => next && save({ startDate: next })}
									className="max-w-40"
									size="lg"
									bare
								/>
								<InlineField
									label={t.contractSheet.heureDeDepart}
									value={contract.pickupTime}
									type="time"
									placeholder="09:00"
									saving={isSaving("pickupTime")}
									onSave={(next) => save({ pickupTime: next || null })}
									className="max-w-24"
									bare
								/>
							</div>
						</div>
						<div className={cn(PROPERTY_ROW, "items-center")}>
							<span className={PROPERTY_LABEL}>{t.contractSheet.retour}</span>
							<div className="flex min-w-0 items-center gap-2">
								<InlineDateField
									label={t.contractSheet.dateDeRetour}
									value={contract.endDate}
									saving={isSaving("endDate")}
									onSave={(next) => next && save({ endDate: next })}
									className="max-w-40"
									size="lg"
									bare
								/>
								<InlineField
									label={t.contractSheet.heureDeRetour}
									value={contract.returnTime}
									type="time"
									placeholder="18:00"
									saving={isSaving("returnTime")}
									onSave={(next) => save({ returnTime: next || null })}
									className="max-w-24"
									bare
								/>
							</div>
						</div>
						<fieldset disabled={!maySetTariff} className="contents">
							<InlineField
								label={t.contractSheet.prixParJour}
								value={String((contract.pricePerDayCents ?? 0) / 100)}
								saving={isSaving("pricePerDayCents")}
								onSave={(next) => {
									const parsed = parseAmount(next);
									if (!Number.isFinite(parsed) || parsed < 0) {
										toast.error(t.contractSheet.lePrixDoitEtreUnNombre);
										return;
									}
									save({ pricePerDayCents: Math.round(parsed * 100) });
								}}
								render={(value) =>
									formatMoney(Math.round(parseAmount(value) * 100), currency)
								}
								className="max-w-32"
							/>
							<InlineField
								label={t.contractSheet.kilometresInclusJour}
								value={
									contract.mileageIncludedPerDay === null
										? null
										: String(contract.mileageIncludedPerDay)
								}
								saving={isSaving("mileageIncludedPerDay")}
								onSave={(next) =>
									save({ mileageIncludedPerDay: next ? Number(next) : null })
								}
								render={(value) => t.contractSheet.kilometres(value)}
								className="max-w-28"
							/>
						</fieldset>
						<RecordFields
							fields={contract.fields}
							saving={isSavingField}
							onSave={saveFields}
						/>
					</DetailSheetProperties>
				</DetailSheetSection>

				<DetailSheetSection
					title={t.contractSheet.recapitulatif}
					className="border-b-0 lg:w-80 lg:shrink-0"
				>
					<ContractCostSummary contract={contract} currency={currency} />
				</DetailSheetSection>
			</div>

			<DisputeSection contract={contract} />

			<DeliverySection contract={contract} />

			<DetailSheetSection title={t.contractSheet.kilometrageSupplementaire}>
				<DetailSheetProperties>
					<DetailSheetProperty label={t.contractSheet.montantCalcule}>
						{contract.extraMileageAmountCents === null
							? t.contractSheet.aCalculerALaRestitution
							: formatMoney(contract.extraMileageAmountCents, currency)}
					</DetailSheetProperty>
				</DetailSheetProperties>
				<fieldset disabled={!maySetTariff} className="contents">
					<MileageTiers
						rules={contract.mileagePricingRules}
						currency={currency}
						saving={isSaving("mileagePricingRules")}
						onSave={(mileagePricingRules) => save({ mileagePricingRules })}
					/>
				</fieldset>
			</DetailSheetSection>

			<DetailSheetSection title={t.contractSheet.caution}>
				<DetailSheetProperties>
					<DetailSheetProperty label={t.contractSheet.montantRetenu}>
						{formatMoney(
							contract.depositAmountCents ?? 0,
							contract.depositCurrency,
						)}
					</DetailSheetProperty>
					<DetailSheetProperty label={t.contractSheet.mode}>
						{contract.depositMethod}
					</DetailSheetProperty>
					<DetailSheetProperty label={t.contractSheet.statut}>
						{depositLabel(contract.depositStatus)}
					</DetailSheetProperty>
					{contract.depositReturnedAmountCents !== null ? (
						<DetailSheetProperty label={t.contractSheet.rembourse}>
							{formatMoney(
								contract.depositReturnedAmountCents,
								contract.depositCurrency,
							)}
						</DetailSheetProperty>
					) : null}
				</DetailSheetProperties>

				<DepositWaiver contract={contract} />

				{contract.depositStatus === "HELD" && contract.status !== "DISPUTE" ? (
					<DepositSettleForm
						depositAmountCents={contract.depositAmountCents ?? 0}
						currency={contract.depositCurrency}
						pending={setDeposit.isPending}
						onSettle={(status, amountCents) =>
							setDeposit.mutate({
								id: contract.id,
								depositStatus: status,
								depositReturnedAmountCents: amountCents,
							})
						}
					/>
				) : null}
			</DetailSheetSection>

			<DetailSheetSection title={t.contractSheet.notes}>
				<InlineTextArea
					label={t.contractSheet.notes}
					value={contract.notes}
					placeholder={
						t.contractSheet.ajoutezTouteInformationUtileConcernantCette
					}
					saving={isSaving("notes")}
					onSave={(notes) => save({ notes })}
				/>
			</DetailSheetSection>
		</DetailSheetBody>
	);
}

function DepositSettleForm({
	depositAmountCents,
	currency,
	pending,
	onSettle,
}: {
	depositAmountCents: number;
	currency: string;
	pending: boolean;
	onSettle: (
		status: "PARTIALLY_RETURNED" | "RETURNED" | "FORFEITED",
		amountCents: number | null,
	) => void;
}) {
	const [amount, setAmount] = useState(String(depositAmountCents / 100));

	return (
		<div className="flex flex-wrap items-end gap-2 pt-4">
			<Field className="w-32">
				<FieldLabel>{t.contractSheet.restitutionDe}</FieldLabel>
				<Input
					value={amount}
					onChange={(event) => setAmount(event.target.value)}
					inputMode="decimal"
				/>
			</Field>
			<Button
				variant="outline"
				size="sm"
				disabled={pending}
				onClick={() => {
					const parsed = parseAmount(amount);
					if (!Number.isFinite(parsed) || parsed < 0) {
						toast.error(t.contractSheet.saisissezUnMontant);
						return;
					}
					const cents = Math.round(parsed * 100);
					onSettle(
						cents >= depositAmountCents ? "RETURNED" : "PARTIALLY_RETURNED",
						cents,
					);
				}}
			>
				{t.contractSheet.restituer}{" "}
				{formatMoney(Math.round(parseAmount(amount) * 100) || 0, currency)}
			</Button>
			<Button
				variant="outline"
				size="sm"
				disabled={pending}
				onClick={() => onSettle("FORFEITED", null)}
			>
				{t.contractSheet.retenirLaCaution}
			</Button>
		</div>
	);
}

function ContractDrivers({
	contract,
	adding,
	onAdd,
	onDone,
}: {
	contract: RentalContract;
	adding: boolean;
	onAdd: () => void;
	onDone: () => void;
}) {
	const trpc = useTRPC();
	const cache = useCrmCache();
	const openRecord = useOpenRecord();

	const detach = useMutation(
		trpc.rentalContracts.detachDriver.mutationOptions({
			onSuccess: () => cache.rentalContract(contract.id, { settle: "record" }),
			onError: (error) => toast.error(error.message),
		}),
	);

	const form = adding ? (
		<AttachDriver contractId={contract.id} onDone={onDone} />
	) : null;

	if (contract.drivers.length === 0) {
		return (
			<>
				{form}
				{adding ? null : (
					<DetailSheetEmpty
						icon={UserMultiple}
						title={t.contractSheet.aucunConducteur}
						description={t.contractSheet.ajoutezLeClientEtToutePersonne}
						action={
							<Button variant="outline" size="sm" onClick={onAdd}>
								<Icon icon={Add} data-icon="inline-start" />
								{t.contractSheet.ajouterUnConducteur}
							</Button>
						}
					/>
				)}
			</>
		);
	}

	return (
		<>
			{form}
			<SimpleTable variant="panel" columns={DRIVER_COLUMNS}>
				{contract.drivers.map((driver) => (
					<SimpleTableRow
						key={driver.id}
						clickable
						onClick={() => openRecord({ kind: "contact", id: driver.id })}
					>
						<TableCell className="truncate py-2 pr-4 pl-6 font-medium">
							<span className="flex min-w-0 items-center gap-2">
								<PersonAvatar
									src={driver.imageUrl}
									name={contactName(driver)}
									email={driver.email}
									size="sm"
								/>
								<span className="truncate">{contactName(driver)}</span>
							</span>
						</TableCell>
						<TableCell className="truncate px-4 py-2 text-muted-foreground">
							{driver.role === "PRIMARY"
								? t.contractSheet.client
								: t.contractSheet.conducteurAdditionnel}
						</TableCell>
						<TableCell className="px-4 py-2">
							{driver.role === "PRIMARY" ? null : (
								<Tooltip>
									<TooltipTrigger asChild>
										<Button
											variant="ghost"
											size="icon-xs"
											disabled={detach.isPending}
											onClick={(event) => {
												event.stopPropagation();
												detach.mutate({
													contractId: contract.id,
													contactId: driver.id,
												});
											}}
										>
											<Icon icon={Close} />
											<span className="sr-only">
												{t.contractSheet.retirer} {contactName(driver)}{" "}
												{t.contractSheet.deCeContrat}
											</span>
										</Button>
									</TooltipTrigger>
									<TooltipContent>
										{t.contractSheet.retirerDeCeContrat}
									</TooltipContent>
								</Tooltip>
							)}
						</TableCell>
					</SimpleTableRow>
				))}

				<AddRow
					label={t.contractSheet.ajouterUnConducteur}
					columns={DRIVER_COLUMNS.length}
					onClick={onAdd}
				/>
			</SimpleTable>
		</>
	);
}

function ContractPayments({ contract }: { contract: RentalContract }) {
	const trpc = useTRPC();
	const [adding, setAdding] = useState(false);

	const payments = useQuery(
		trpc.payments.listByContract.queryOptions({
			rentalContractId: contract.id,
		}),
	);

	const rows = payments.data ?? [];
	const completedPayments = rows.filter(
		(payment) => payment.status === "COMPLETED",
	);
	const rentalPaidCents = completedPayments
		.filter(
			(payment) =>
				payment.type === "RENTAL_FEE" &&
				normalizeCurrency(payment.currency) ===
					normalizeCurrency(contract.currency),
		)
		.reduce((total, payment) => total + (payment.amountCents ?? 0), 0);
	const depositPaidCents = completedPayments
		.filter(
			(payment) =>
				payment.type === "DEPOSIT" &&
				normalizeCurrency(payment.currency) ===
					normalizeCurrency(contract.depositCurrency),
		)
		.reduce((total, payment) => total + (payment.amountCents ?? 0), 0);
	const rentalDueCents = contract.totalAmountCents ?? 0;
	const depositDueCents = contract.depositAmountCents ?? 0;
	const rentalRemainingCents = Math.max(0, rentalDueCents - rentalPaidCents);
	const depositRemainingCents = Math.max(0, depositDueCents - depositPaidCents);
	const retainedCents = depositRetainedCents(contract);

	const form = adding ? (
		<PaymentForm
			key={`${contract.totalAmountCents}-${contract.depositAmountCents}`}
			contract={contract}
			onDone={() => setAdding(false)}
		/>
	) : null;

	return (
		<DetailSheetBody>
			<DetailSheetSection title={t.contractSheet.location}>
				<DetailSheetProperties>
					<DetailSheetProperty label={t.contractSheet.prevu}>
						{formatMoney(rentalDueCents, contract.currency)}
					</DetailSheetProperty>
					<DetailSheetProperty label={t.contractSheet.encaisse}>
						{formatMoney(rentalPaidCents, contract.currency)}
					</DetailSheetProperty>
					<DetailSheetProperty label={t.contractSheet.resteAPayer} wide>
						<StatusIndicator
							tone={rentalRemainingCents > 0 ? "warning" : "success"}
							label={
								rentalRemainingCents > 0
									? formatMoney(rentalRemainingCents, contract.currency)
									: t.contractSheet.payeEnTotalite
							}
						/>
					</DetailSheetProperty>
				</DetailSheetProperties>
			</DetailSheetSection>

			<DetailSheetSection title={t.contractSheet.caution}>
				<DetailSheetProperties>
					<DetailSheetProperty label={t.contractSheet.prevue}>
						{formatMoney(depositDueCents, contract.depositCurrency)}
					</DetailSheetProperty>
					<DetailSheetProperty label={t.contractSheet.encaissee}>
						{formatMoney(depositPaidCents, contract.depositCurrency)}
					</DetailSheetProperty>
					<DetailSheetProperty label={t.contractSheet.resteAEncaisser} wide>
						<StatusIndicator
							tone={depositRemainingCents > 0 ? "warning" : "success"}
							label={
								depositRemainingCents > 0
									? formatMoney(depositRemainingCents, contract.depositCurrency)
									: t.contractSheet.encaisseeEnTotalite
							}
						/>
					</DetailSheetProperty>
					<DetailSheetProperty label={t.contractSheet.statut}>
						<StatusIndicator
							tone={depositTone(contract.depositStatus)}
							label={depositLabel(contract.depositStatus)}
						/>
					</DetailSheetProperty>
					{retainedCents > 0 ? (
						<DetailSheetProperty label={t.contractSheet.retenue}>
							<StatusIndicator
								tone="error"
								label={formatMoney(retainedCents, contract.depositCurrency)}
							/>
						</DetailSheetProperty>
					) : null}
					{contract.depositReturnedAmountCents !== null ? (
						<DetailSheetProperty label={t.contractSheet.remboursee}>
							{formatMoney(
								contract.depositReturnedAmountCents,
								contract.depositCurrency,
							)}
						</DetailSheetProperty>
					) : null}
				</DetailSheetProperties>
			</DetailSheetSection>

			<DetailSheetSection title={t.contractSheet.historiqueDesPaiements}>
				{form}
				{rows.length > 0 ? (
					<SimpleTable columns={PAYMENT_COLUMNS}>
						{rows.map((payment) => {
							const outgoing = isOutgoingPayment(payment.type);
							return (
								<SimpleTableRow key={payment.id}>
									<TableCell className="truncate font-medium">
										{PAYMENT_TYPE_OPTIONS.find((o) => o.value === payment.type)
											?.label ?? payment.type}
									</TableCell>
									<TableCell className="truncate text-muted-foreground">
										{PAYMENT_METHOD_OPTIONS.find(
											(o) => o.value === payment.method,
										)?.label ?? payment.method}
										{payment.reference ? ` · ${payment.reference}` : ""}
									</TableCell>
									<TableCell
										className={cn(
											"text-right font-numeric",
											outgoing && "text-muted-foreground",
										)}
									>
										{formatMoney(
											outgoing
												? -(payment.amountCents ?? 0)
												: (payment.amountCents ?? 0),
											payment.currency,
										)}
									</TableCell>
									<TableCell className="text-muted-foreground">
										{payment.paidAt ? (
											<LocalDay date={payment.paidAt} />
										) : (
											<EmptyCellValue />
										)}
									</TableCell>
									<TableCell>
										<StatusIndicator
											tone={paymentStatusTone(payment.status)}
											label={
												PAYMENT_STATUS_OPTIONS.find(
													(o) => o.value === payment.status,
												)?.label ?? payment.status
											}
										/>
									</TableCell>
									<TableCell>
										<PaymentRowActions
											payment={payment}
											contractId={contract.id}
										/>
									</TableCell>
								</SimpleTableRow>
							);
						})}
					</SimpleTable>
				) : (
					<DetailSheetEmpty
						icon={Wallet}
						title={t.contractSheet.aucunPaiementEnregistre}
						description={t.contractSheet.aucunPaiementNAEncoreEte}
					/>
				)}
				{adding ? null : (
					<button
						type="button"
						onClick={() => setAdding(true)}
						className="w-full border-t pt-2 text-left text-muted-foreground text-sm hover:text-foreground"
					>
						{t.contractSheet.enregistrerLePaiement}
					</button>
				)}
			</DetailSheetSection>
		</DetailSheetBody>
	);
}

function PaymentForm({
	contract,
	onDone,
}: {
	contract: RentalContract;
	onDone: () => void;
}) {
	const trpc = useTRPC();
	const cache = useCrmCache();
	const [type, setType] = useState("RENTAL_FEE");
	const [method, setMethod] = useState("CASH");
	const [reference, setReference] = useState("");
	const referenceId = useId();
	const [amount, setAmount] = useState(
		String(
			((type === "DEPOSIT"
				? contract.depositAmountCents
				: contract.totalAmountCents) ?? 0) / 100,
		),
	);
	const amountId = useId();

	const create = useMutation(
		trpc.payments.create.mutationOptions({
			onSuccess: async () => {
				await cache.rentalContract(contract.id);
				toast.success(t.contractSheet.paiementEnregistre);
				onDone();
			},
			onError: (error) => toast.error(error.message),
		}),
	);

	return (
		<QuickAddForm
			submitLabel={t.contractSheet.enregistrerLePaiement}
			pending={create.isPending}
			ready={amount.trim() !== ""}
			onCancel={onDone}
			onSubmit={() => {
				const parsed = parseAmount(amount);
				if (!Number.isFinite(parsed) || parsed < 0) {
					toast.error(t.contractSheet.leMontantDoitEtreUnNombre);
					return;
				}
				create.mutate({
					rentalContractId: contract.id,
					type: type as never,
					method: method as never,
					currency:
						type === "DEPOSIT" ? contract.depositCurrency : contract.currency,
					amountCents: Math.round(parsed * 100),
					reference: reference.trim() || undefined,
				});
			}}
		>
			<Field>
				<FieldLabel htmlFor={amountId}>{t.contractSheet.montant}</FieldLabel>
				<Input
					id={amountId}
					autoFocus
					value={amount}
					onChange={(event) => setAmount(event.target.value)}
					inputMode="decimal"
					autoComplete="off"
				/>
			</Field>
			<Field>
				<FieldLabel>{t.contractSheet.type}</FieldLabel>
				<Select
					value={type}
					onValueChange={(next) => {
						setType(next);
						setAmount(
							String(
								((next === "DEPOSIT"
									? contract.depositAmountCents
									: contract.totalAmountCents) ?? 0) / 100,
							),
						);
					}}
				>
					<SelectTrigger className="w-full">
						<SelectValue />
					</SelectTrigger>
					<SelectContent>
						{PAYMENT_TYPE_OPTIONS.map((option) => (
							<SelectItem key={option.value} value={option.value}>
								{option.label}
							</SelectItem>
						))}
					</SelectContent>
				</Select>
			</Field>
			<Field>
				<FieldLabel>{t.contractSheet.moyenDePaiement}</FieldLabel>
				<Select value={method} onValueChange={setMethod}>
					<SelectTrigger className="w-full">
						<SelectValue />
					</SelectTrigger>
					<SelectContent>
						{PAYMENT_METHOD_OPTIONS.map((option) => (
							<SelectItem key={option.value} value={option.value}>
								{option.label}
							</SelectItem>
						))}
					</SelectContent>
				</Select>
			</Field>
			{method === "WAVE" || method === "ORANGE_MONEY" ? (
				<Field>
					<FieldLabel htmlFor={referenceId}>{t.billing.reference}</FieldLabel>
					<Input
						id={referenceId}
						value={reference}
						onChange={(event) => setReference(event.target.value)}
						autoComplete="off"
					/>
				</Field>
			) : null}
		</QuickAddForm>
	);
}

type Payment = RouterOutputs["payments"]["listByContract"][number];

function PaymentRowActions({
	payment,
	contractId,
}: {
	payment: Payment;
	contractId: string;
}) {
	const trpc = useTRPC();
	const cache = useCrmCache();
	const [editing, setEditing] = useState(false);
	const [confirming, setConfirming] = useState(false);
	const mayAmend = usePermission("payment.amend");

	const remove = useMutation(
		trpc.payments.delete.mutationOptions({
			onSuccess: async () => {
				await cache.rentalContract(contractId);
				toast.success(t.contractSheet.paiementSupprime);
			},
			onError: (error) => toast.error(error.message),
		}),
	);

	return (
		<>
			<DropdownMenu>
				<DropdownMenuTrigger asChild>
					<Button
						variant="ghost"
						size="icon-xs"
						disabled={remove.isPending}
						onClick={(event) => event.stopPropagation()}
					>
						<Icon icon={OverflowMenuVertical} />
						<span className="sr-only">{t.contractSheet.actionsDuPaiement}</span>
					</Button>
				</DropdownMenuTrigger>
				<DropdownMenuContent
					align="end"
					className="min-w-44"
					onClick={(event) => event.stopPropagation()}
				>
					<DropdownMenuItem onSelect={() => setEditing(true)}>
						<Icon icon={Edit} />
						{t.contractSheet.modifier}
					</DropdownMenuItem>
					{mayAmend ? (
						<DropdownMenuItem
							variant="destructive"
							onSelect={() => setConfirming(true)}
						>
							<Icon icon={TrashCan} />
							{t.contractSheet.supprimer}
						</DropdownMenuItem>
					) : null}
				</DropdownMenuContent>
			</DropdownMenu>

			<EditPaymentDialog
				payment={payment}
				contractId={contractId}
				open={editing}
				onOpenChange={setEditing}
			/>

			<AlertDialog open={confirming} onOpenChange={setConfirming}>
				<AlertDialogContent>
					<AlertDialogHeader>
						<AlertDialogTitle>
							{t.contractSheet.supprimerCePaiement}
						</AlertDialogTitle>
						<AlertDialogDescription>
							{t.contractSheet.cetteActionEstDefinitiveLesMontants}
						</AlertDialogDescription>
					</AlertDialogHeader>
					<AlertDialogFooter>
						<AlertDialogCancel>{t.contractSheet.annuler}</AlertDialogCancel>
						<AlertDialogAction
							variant="destructive"
							disabled={remove.isPending}
							onClick={() => remove.mutate({ id: payment.id })}
						>
							{t.contractSheet.supprimer}
						</AlertDialogAction>
					</AlertDialogFooter>
				</AlertDialogContent>
			</AlertDialog>
		</>
	);
}

function EditPaymentDialog({
	payment,
	contractId,
	open,
	onOpenChange,
}: {
	payment: Payment;
	contractId: string;
	open: boolean;
	onOpenChange: (open: boolean) => void;
}) {
	const trpc = useTRPC();
	const cache = useCrmCache();
	const [status, setStatus] = useState(payment.status);
	const [reference, setReference] = useState(payment.reference ?? "");
	const [paidAt, setPaidAt] = useState(
		payment.paidAt ? payment.paidAt.slice(0, 10) : "",
	);
	const [notes, setNotes] = useState(payment.notes ?? "");
	const referenceId = useId();
	const paidAtId = useId();
	const notesId = useId();

	const update = useMutation(
		trpc.payments.update.mutationOptions({
			onSuccess: async () => {
				await cache.rentalContract(contractId);
				toast.success(t.contractSheet.paiementMisAJour);
				onOpenChange(false);
			},
			onError: (error) => toast.error(error.message),
		}),
	);

	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent>
				<DialogHeader>
					<DialogTitle>{t.contractSheet.modifierLePaiement}</DialogTitle>
					<DialogDescription>
						{t.contractSheet.leTypeLeMontantEtLe}
					</DialogDescription>
				</DialogHeader>

				<div className="flex flex-col gap-4 px-4">
					<Field>
						<FieldLabel>{t.contractSheet.statut}</FieldLabel>
						<Select
							value={status}
							onValueChange={(next) => setStatus(next as typeof status)}
						>
							<SelectTrigger className="w-full">
								<SelectValue />
							</SelectTrigger>
							<SelectContent>
								{PAYMENT_STATUS_OPTIONS.map((option) => (
									<SelectItem key={option.value} value={option.value}>
										{option.label}
									</SelectItem>
								))}
							</SelectContent>
						</Select>
					</Field>
					<Field>
						<FieldLabel htmlFor={paidAtId}>{t.contractSheet.date}</FieldLabel>
						<Input
							id={paidAtId}
							type="date"
							value={paidAt}
							onChange={(event) => setPaidAt(event.target.value)}
						/>
					</Field>
					<Field>
						<FieldLabel htmlFor={referenceId}>
							{t.contractSheet.reference}
						</FieldLabel>
						<Input
							id={referenceId}
							value={reference}
							onChange={(event) => setReference(event.target.value)}
							autoComplete="off"
						/>
					</Field>
					<Field>
						<FieldLabel htmlFor={notesId}>{t.contractSheet.notes}</FieldLabel>
						<Textarea
							id={notesId}
							value={notes}
							onChange={(event) => setNotes(event.target.value)}
							rows={3}
						/>
					</Field>
				</div>

				<DialogFooter>
					<Button
						disabled={update.isPending}
						onClick={() =>
							update.mutate({
								id: payment.id,
								data: {
									status,
									reference: reference.trim() || null,
									paidAt: paidAt || null,
									notes: notes.trim() || null,
								},
							})
						}
					>
						{t.contractSheet.enregistrer}
					</Button>
					<Button variant="outline" onClick={() => onOpenChange(false)}>
						{t.contractSheet.annuler}
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
}

function ContractIncidents({
	contractId,
	vehicleId,
	depositCurrency,
}: {
	contractId: string;
	vehicleId: string;
	depositCurrency: string;
}) {
	const trpc = useTRPC();
	const [adding, setAdding] = useState(false);

	const incidents = useQuery(
		trpc.incidents.listByContract.queryOptions({
			rentalContractId: contractId,
		}),
	);

	const rows = (incidents.data ?? []) as unknown as ContractIncidentRow[];

	const form = adding ? (
		<ContractIncidentForm
			contractId={contractId}
			vehicleId={vehicleId}
			depositCurrency={depositCurrency}
			onDone={() => setAdding(false)}
		/>
	) : null;

	if (!incidents.isPending && rows.length === 0) {
		return (
			<div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
				{form}
				{adding ? null : (
					<DetailSheetEmpty
						icon={Warning}
						title={t.contractSheet.aucunIncident}
						description={t.contractSheet.rienNAEteSignaleSur}
						action={
							<Button
								variant="outline"
								size="sm"
								onClick={() => setAdding(true)}
							>
								<Icon icon={Add} data-icon="inline-start" />
								{t.contractSheet.signalerUnIncident}
							</Button>
						}
					/>
				)}
			</div>
		);
	}

	return (
		<div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
			{form}
			<SimpleTable variant="panel" columns={INCIDENT_COLUMNS}>
				{rows.map((incident) => (
					<SimpleTableRow key={incident.id}>
						<TableCell className="truncate py-2 pr-4 pl-6 font-medium">
							{incident.type}
						</TableCell>
						<TableCell className="truncate px-4 py-2 text-muted-foreground">
							{incident.description}
						</TableCell>
						<TableCell className="px-4 py-2 text-muted-foreground">
							{incident.insuranceStatus}
						</TableCell>
					</SimpleTableRow>
				))}
			</SimpleTable>
			{adding ? null : (
				<div className="border-t p-4">
					<Button variant="outline" size="sm" onClick={() => setAdding(true)}>
						<Icon icon={Add} data-icon="inline-start" />
						{t.contractSheet.signalerUnIncident}
					</Button>
				</div>
			)}
		</div>
	);
}

function ContractIncidentForm({
	contractId,
	vehicleId,
	depositCurrency,
	onDone,
}: {
	contractId: string;
	vehicleId: string;
	depositCurrency: string;
	onDone: () => void;
}) {
	const trpc = useTRPC();
	const cache = useCrmCache();
	const [description, setDescription] = useState("");
	const [annotations, setAnnotations] = useState<DamageAnnotationDraft[]>([]);
	const [depositOutcome, setDepositOutcome] = useState("NONE");
	const [depositDeductedAmount, setDepositDeductedAmount] = useState("");
	const [document, setDocument] = useState<File | null>(null);
	const [documentType, setDocumentType] = useState("PHOTO");
	const [documentAmount, setDocumentAmount] = useState("");
	const [insuranceReimbursedAmount, setInsuranceReimbursedAmount] =
		useState("");
	const descriptionId = useId();

	const create = useMutation(
		trpc.incidents.create.mutationOptions({
			onError: (error) => toast.error(error.message),
		}),
	);

	const submit = async () => {
		const incident = await create.mutateAsync({
			vehicleId,
			rentalContractId: contractId,
			type: "DAMAGE",
			description,
			depositOutcome: depositOutcome as "NONE" | "PARTIAL" | "FULL",
			depositDeductedAmountCents: depositDeductedAmount
				? Math.round(parseAmount(depositDeductedAmount) * 100)
				: undefined,
			depositCurrency: depositDeductedAmount ? depositCurrency : undefined,
			damageAnnotations: annotations.map(({ id, ...annotation }) => ({
				...annotation,
				description: annotation.description || null,
			})),
		});

		if (document) {
			const body = new FormData();
			body.append("file", document);
			body.append(
				"type",
				document.type === "application/pdf" ? documentType : "PHOTO",
			);
			if (documentAmount)
				body.append("amountCents", String(parseAmount(documentAmount) * 100));
			if (insuranceReimbursedAmount) {
				body.append(
					"insuranceReimbursedAmountCents",
					String(parseAmount(insuranceReimbursedAmount) * 100),
				);
			}
			body.append("currency", depositCurrency);
			const response = await fetch(`/api/incidents/${incident.id}/documents`, {
				method: "POST",
				body,
			});
			if (!response.ok) {
				toast.error(
					(await uploadErrorMessage(response)) ??
						t.contractSheet.lIncidentEstEnregistreMaisL,
				);
			} else if (!((await response.json()) as { stored: boolean }).stored) {
				toast.error(t.contractSheet.lIncidentEstEnregistreSansStockage);
			}
		}

		await Promise.all([
			cache.rentalContract(contractId),
			cache.vehicle(vehicleId),
		]);
		toast.success(t.contractSheet.incidentSignale);
		onDone();
	};

	return (
		<QuickAddForm
			submitLabel={t.contractSheet.signalerLIncident}
			pending={create.isPending}
			ready={description.trim() !== ""}
			onCancel={onDone}
			onSubmit={() => void submit()}
		>
			<Field className="sm:col-span-2">
				<FieldLabel htmlFor={descriptionId}>
					{t.contractSheet.queSEstIlPasse}
				</FieldLabel>
				<Textarea
					id={descriptionId}
					autoFocus
					value={description}
					onChange={(event) => setDescription(event.target.value)}
					rows={3}
				/>
			</Field>
			<Field className="sm:col-span-2">
				<FieldLabel>{t.contractSheet.localisationDesDommages}</FieldLabel>
				<VehicleDamageEditor value={annotations} onChange={setAnnotations} />
			</Field>
			<Field>
				<FieldLabel>{t.contractSheet.impactSurLaCaution}</FieldLabel>
				<Select value={depositOutcome} onValueChange={setDepositOutcome}>
					<SelectTrigger className="w-full">
						<SelectValue />
					</SelectTrigger>
					<SelectContent>
						<SelectItem value="NONE">
							{t.contractSheet.aucuneRetenue}
						</SelectItem>
						<SelectItem value="PARTIAL">
							{t.contractSheet.partiellementPerdue}
						</SelectItem>
						<SelectItem value="FULL">
							{t.contractSheet.totalementPerdue}
						</SelectItem>
					</SelectContent>
				</Select>
			</Field>
			<Field>
				<FieldLabel htmlFor="deposit-deducted">
					{t.contractSheet.montantRetenu}
				</FieldLabel>
				<Input
					id="deposit-deducted"
					inputMode="decimal"
					placeholder={t.contractSheet.amountIn(depositCurrency)}
					value={depositDeductedAmount}
					onChange={(event) => setDepositDeductedAmount(event.target.value)}
				/>
			</Field>
			<Field className="sm:col-span-2">
				<FieldLabel htmlFor="incident-document">
					{t.contractSheet.photosOuConstatDePolice}
				</FieldLabel>
				<Input
					id="incident-document"
					type="file"
					accept="image/jpeg,image/png,image/webp,application/pdf"
					onChange={(event) => setDocument(event.target.files?.[0] ?? null)}
				/>
			</Field>
			{document?.type === "application/pdf" ? (
				<Field>
					<FieldLabel>{t.contractSheet.typeDeDocument}</FieldLabel>
					<Select value={documentType} onValueChange={setDocumentType}>
						<SelectTrigger className="w-full">
							<SelectValue />
						</SelectTrigger>
						<SelectContent>
							<SelectItem value="POLICE_REPORT">
								{t.contractSheet.constatDePolice}
							</SelectItem>
							<SelectItem value="INVOICE">{t.contractSheet.facture}</SelectItem>
							<SelectItem value="OTHER">
								{t.contractSheet.autreDocument}
							</SelectItem>
						</SelectContent>
					</Select>
				</Field>
			) : null}
			{documentType === "INVOICE" ? (
				<>
					<Field>
						<FieldLabel htmlFor="invoice-amount">
							{t.contractSheet.montantDeLaFacture}
						</FieldLabel>
						<Input
							id="invoice-amount"
							inputMode="decimal"
							placeholder={t.contractSheet.amountIn(depositCurrency)}
							value={documentAmount}
							onChange={(event) => setDocumentAmount(event.target.value)}
						/>
					</Field>
					<Field>
						<FieldLabel htmlFor="insurance-reimbursed">
							{t.contractSheet.rembourseParLAssurance}
						</FieldLabel>
						<Input
							id="insurance-reimbursed"
							inputMode="decimal"
							placeholder={t.contractSheet.amountIn(depositCurrency)}
							value={insuranceReimbursedAmount}
							onChange={(event) =>
								setInsuranceReimbursedAmount(event.target.value)
							}
						/>
					</Field>
				</>
			) : null}
		</QuickAddForm>
	);
}

function ContractInspections({ contract }: { contract: RentalContract }) {
	const trpc = useTRPC();

	const inspections = useQuery(
		trpc.vehicleInspections.listByContract.queryOptions({
			rentalContractId: contract.id,
		}),
	);

	const rows = inspections.data ?? [];
	const checkOut = rows.find((row) => row.type === "CHECK_OUT");
	const checkIn = rows.find((row) => row.type === "CHECK_IN");

	return (
		<DetailSheetBody>
			<DetailSheetSection title={t.contractSheet.depart}>
				{checkOut ? (
					<DetailSheetProperties>
						<DetailSheetProperty label={t.contractSheet.kilometrage}>
							{checkOut.odometer.toLocaleString("fr-FR")} {t.contractSheet.km}
						</DetailSheetProperty>
						<DetailSheetProperty label={t.contractSheet.carburant}>
							{FUEL_OPTIONS.find((o) => o.value === checkOut.fuelLevel)?.label}
						</DetailSheetProperty>
						<DetailSheetProperty label={t.contractSheet.date}>
							<LocalDateTime
								date={checkOut.inspectedAt}
								options={DATE_OPTIONS}
							/>
						</DetailSheetProperty>
						{checkOut.damageNotes ? (
							<DetailSheetProperty label={t.contractSheet.notes} wide>
								{checkOut.damageNotes}
							</DetailSheetProperty>
						) : null}
					</DetailSheetProperties>
				) : contract.status === "RESERVED" || contract.status === "ACTIVE" ? (
					<InspectionForm contract={contract} type="CHECK_OUT" />
				) : (
					<EmptyCellValue />
				)}
			</DetailSheetSection>

			<DetailSheetSection title={t.contractSheet.retour}>
				{checkIn ? (
					<DetailSheetProperties>
						<DetailSheetProperty label={t.contractSheet.kilometrage}>
							{checkIn.odometer.toLocaleString("fr-FR")} {t.contractSheet.km}
						</DetailSheetProperty>
						<DetailSheetProperty label={t.contractSheet.carburant}>
							{FUEL_OPTIONS.find((o) => o.value === checkIn.fuelLevel)?.label}
						</DetailSheetProperty>
						<DetailSheetProperty label={t.contractSheet.date}>
							<LocalDateTime
								date={checkIn.inspectedAt}
								options={DATE_OPTIONS}
							/>
						</DetailSheetProperty>
						{checkIn.damageNotes ? (
							<DetailSheetProperty label={t.contractSheet.notes} wide>
								{checkIn.damageNotes}
							</DetailSheetProperty>
						) : null}
					</DetailSheetProperties>
				) : contract.status === "ACTIVE" || contract.status === "LATE" ? (
					<InspectionForm contract={contract} type="CHECK_IN" />
				) : (
					<p className="text-muted-foreground text-sm">
						{t.contractSheet.enregistrezDAbordLeDepart}
					</p>
				)}
			</DetailSheetSection>
		</DetailSheetBody>
	);
}

const DEPARTURE_PHOTOS = 4;

function InspectionForm({
	contract,
	type,
}: {
	contract: RentalContract;
	type: "CHECK_OUT" | "CHECK_IN";
}) {
	const trpc = useTRPC();
	const cache = useCrmCache();
	const [odometer, setOdometer] = useState("");
	const [fuelLevel, setFuelLevel] = useState("FULL");
	const [photoUrls, setPhotoUrls] = useState<string[]>([]);
	const odometerId = useId();
	const photosId = useId();
	const workspace = useQuery(trpc.workspace.get.queryOptions());
	const photosRequired =
		type === "CHECK_OUT" && workspace.data?.fileStorage === true;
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
	const damageId = useId();
	const [damaged, setDamaged] = useState(false);
	const [damage, setDamage] = useState<Damage>({
		description: "",
		estimate: "",
	});
	const estimate = parseAmount(damage.estimate);
	const damageReady =
		!damaged ||
		(damage.description.trim() !== "" &&
			Number.isFinite(estimate) &&
			estimate >= 0);

	const create = useMutation(
		trpc.vehicleInspections.create.mutationOptions({
			onError: (error) => toast.error(error.message),
		}),
	);

	const pending = create.isPending;

	const submit = async () => {
		const mileage = Number(odometer) || 0;
		try {
			await create.mutateAsync({
				rentalContractId: contract.id,
				type,
				odometer: mileage,
				fuelLevel: fuelLevel as never,
				damageNotes: damaged ? damage.description : undefined,
				damageEstimateCents: damaged ? Math.round(estimate) * 100 : undefined,
				photoUrls,
			});
			await cache.rentalContract(contract.id);
			toast.success(
				type === "CHECK_OUT"
					? t.contractSheet.departEnregistre
					: t.contractSheet.retourEnregistre,
			);
		} catch {
			return;
		}
	};

	return (
		<div className="flex flex-wrap items-end gap-2">
			<Field className="w-32">
				<FieldLabel htmlFor={odometerId}>
					{t.contractSheet.kilometrage}
				</FieldLabel>
				<Input
					id={odometerId}
					value={odometer}
					onChange={(event) => setOdometer(event.target.value)}
					inputMode="numeric"
				/>
			</Field>
			<Field className="w-32">
				<FieldLabel>{t.contractSheet.carburant}</FieldLabel>
				<Select value={fuelLevel} onValueChange={setFuelLevel}>
					<SelectTrigger className="w-full">
						<SelectValue />
					</SelectTrigger>
					<SelectContent>
						{FUEL_OPTIONS.map((option) => (
							<SelectItem key={option.value} value={option.value}>
								{option.label}
							</SelectItem>
						))}
					</SelectContent>
				</Select>
			</Field>
			{type === "CHECK_IN" ? (
				<div className="flex w-full flex-col gap-2">
					<Field orientation="horizontal">
						<Switch
							id={damageId}
							checked={damaged}
							onCheckedChange={setDamaged}
						/>
						<FieldLabel htmlFor={damageId}>
							{t.bookings.dommageConstate}
						</FieldLabel>
					</Field>
					{damaged ? (
						<DamageFields damage={damage} onChange={setDamage} />
					) : null}
				</div>
			) : null}
			{photosRequired ? (
				<Field className="w-full">
					<FieldLabel htmlFor={photosId}>
						{t.contractSheet.photosDepart(photoUrls.length, DEPARTURE_PHOTOS)}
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
			) : null}
			<Button
				variant="outline"
				size="sm"
				disabled={
					pending ||
					odometer.trim() === "" ||
					!damageReady ||
					!photosReady ||
					uploadPhotos.isPending
				}
				onClick={() => void submit()}
			>
				{type === "CHECK_OUT"
					? t.contractSheet.enregistrerLeDepart
					: t.contractSheet.enregistrerLeRetour}
			</Button>
		</div>
	);
}
