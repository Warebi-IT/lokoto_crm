"use client";

import Calendar from "@carbon/icons-react/es/Calendar";
import CarFront from "@carbon/icons-react/es/CarFront";
import Currency from "@carbon/icons-react/es/Currency";
import Edit from "@carbon/icons-react/es/Edit";
import Information from "@carbon/icons-react/es/Information";
import Meter from "@carbon/icons-react/es/Meter";
import ToolKit from "@carbon/icons-react/es/ToolKit";
import TrashCan from "@carbon/icons-react/es/TrashCan";
import Warning from "@carbon/icons-react/es/Warning";
import { ChargeCategory, ChargeFrequency, FinancingType } from "@crm/db/enums";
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
import type { ChartConfig } from "@crm/ui/components/chart";
import { EmptyCellValue } from "@crm/ui/components/empty-cell";
import { Field, FieldLabel, FieldSeparator } from "@crm/ui/components/field";
import { Icon } from "@crm/ui/components/icon";
import { Input } from "@crm/ui/components/input";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@crm/ui/components/select";
import { SimpleTable, SimpleTableRow } from "@crm/ui/components/simple-table";
import { Spinner } from "@crm/ui/components/spinner";
import {
	IndicatorDot,
	StatusIndicator,
} from "@crm/ui/components/status-indicator";
import { Switch } from "@crm/ui/components/switch";
import { TableCell } from "@crm/ui/components/table";
import { Textarea } from "@crm/ui/components/textarea";
import {
	Tooltip,
	TooltipContent,
	TooltipTrigger,
} from "@crm/ui/components/tooltip";
import {
	formatMoney,
	formatMoneyCompact,
	parseAmount,
} from "@crm/ui/lib/format";
import { useMutation, useQuery } from "@tanstack/react-query";
import Image from "next/image";
import { useId, useState } from "react";
import { toast } from "sonner";
import { AgentPanel } from "@/components/crm/agent-panel";
import { FieldsCog, RecordFields } from "@/components/crm/fields/record-fields";
import {
	InlineDateField,
	InlineField,
	InlineSelectField,
	savingValue,
} from "@/components/crm/inline-field";
import { RentalStatusIndicator } from "@/components/crm/rental-status";
import { Timeline } from "@/components/crm/timeline/timeline";
import { AreaTrend } from "@/components/dashboard-charts";
import {
	DetailSheetBody,
	DetailSheetEmpty,
	DetailSheetProperties,
	DetailSheetProperty,
	DetailSheetSection,
	DetailSheetStat,
	DetailSheetStats,
	type DetailSheetTab,
} from "@/components/detail-sheet";
import { LocalDay } from "@/components/local-date-time";
import { t } from "@/lib/i18n";
import { savingField } from "@/lib/pending-field";
import { formatReported } from "@/lib/reported-money";
import { useCrmCache } from "@/lib/trpc/cache";
import { useTRPC } from "@/lib/trpc/client";
import type { RouterOutputs } from "@/lib/trpc/types";
import { usePermission } from "@/lib/use-permission";
import { isAwaitingPhoto, VEHICLE_PHOTO_POLL_MS } from "@/lib/vehicle-photo";
import {
	vehicleStatusIcon,
	vehicleStatusTone,
	vehicleTypeIcon,
} from "@/lib/vehicle-status";
import type {
	DamageAnnotationDraft,
	DamagePoint,
	DamageSeverity,
	DamageType,
	DamageView,
} from "../vehicle-damage/vehicle-damage-editor";
import { VehicleDamageEditor } from "../vehicle-damage/vehicle-damage-editor";
import { QuickAddForm } from "./quick-add";
import { RecordActions } from "./record-actions";
import { RecordSheetFrame } from "./record-parts";
import { useOpenRecord, useRecordSheetView } from "./record-stack";

type Vehicle = RouterOutputs["vehicles"]["byId"];
type VehicleCharge = RouterOutputs["vehicleCharges"]["listByVehicle"][number];
type PersistedDamageAnnotation = {
	id: string;
	view: string;
	type: string;
	severity: string;
	x: number;
	y: number;
	points: unknown;
	description: string | null;
};
type VehicleIncidentRow = {
	id: string;
	description: string;
	responsibleParty: string;
	damageAnnotations: PersistedDamageAnnotation[];
};

const VEHICLE_TYPE_OPTIONS = [
	{ value: "CAR", label: t.vehicleSheet.voiture },
	{ value: "MOTORCYCLE", label: t.vehicleSheet.moto },
	{ value: "SCOOTER", label: t.vehicleSheet.scooter },
	{ value: "TRUCK", label: t.vehicleSheet.camion },
	{ value: "MINIBUS", label: t.vehicleSheet.minibus },
];

const VEHICLE_FUEL_OPTIONS = [
	{
		value: "DIESEL",
		label: t.vehicleSheet.gazole,
		color: "var(--color-warning)",
	},
	{
		value: "GASOLINE",
		label: t.vehicleSheet.essence,
		color: "var(--color-primary)",
	},
	{
		value: "ELECTRIC",
		label: t.vehicleSheet.electrique,
		color: "var(--color-info)",
	},
];

const VEHICLE_STATUS_OPTIONS = [
	{ value: "AVAILABLE", label: t.vehicleSheet.disponible },
	{ value: "RESERVED", label: t.vehicleSheet.reservee },
	{ value: "RENTED", label: t.vehicleSheet.louee },
	{ value: "MAINTENANCE", label: t.vehicleSheet.maintenance },
	{ value: "OUT_OF_SERVICE", label: t.vehicleSheet.horsService },
	{ value: "STOLEN", label: t.vehicleSheet.volee },
];

const CONTRACT_COLUMNS = [
	{
		id: "renter",
		header: t.vehicleSheet.client,
		width: "w-[28%]",
		className: "pl-6",
	},
	{ id: "status", header: t.vehicleSheet.statut, width: "w-[18%]" },
	{ id: "dates", header: t.vehicleSheet.dates, width: "w-[28%]" },
	{
		id: "amount",
		header: t.vehicleSheet.montant,
		width: "w-[16%]",
		align: "right" as const,
	},
];

const MAINTENANCE_COLUMNS = [
	{
		id: "description",
		header: t.vehicleSheet.intervention,
		width: "w-[34%]",
		className: "pl-6",
	},
	{ id: "when", header: t.vehicleSheet.date, width: "w-[22%]" },
	{
		id: "odometer",
		header: t.vehicleSheet.kilometrage,
		width: "w-[18%]",
		align: "right" as const,
	},
	{
		id: "cost",
		header: t.vehicleSheet.cout,
		width: "w-[16%]",
		align: "right" as const,
	},
];

const INCIDENT_COLUMNS = [
	{
		id: "type",
		header: t.vehicleSheet.type,
		width: "w-[16%]",
		className: "pl-6",
	},
	{ id: "description", header: t.vehicleSheet.commentaire, width: "w-[30%]" },
	{ id: "areas", header: t.vehicleSheet.zones, width: "w-[24%]" },
	{ id: "responsible", header: t.vehicleSheet.responsable, width: "w-[16%]" },
	{ id: "actions", header: "", width: "w-[8%]" },
];

const CHARGE_COLUMNS = [
	{ id: "label", header: t.vehicleSheet.charge, width: "w-[36%]" },
	{ id: "frequency", header: t.vehicleSheet.frequence, width: "w-[18%]" },
	{ id: "period", header: t.vehicleSheet.periode, width: "w-[26%]" },
	{
		id: "amount",
		header: t.vehicleSheet.montant,
		width: "w-[14%]",
		align: "right" as const,
	},
	{ id: "actions", header: "", width: "w-[6%]" },
];

const FINANCING_TYPE_OPTIONS = [
	{ value: FinancingType.LOAN, label: t.vehicleSheet.credit },
	{ value: FinancingType.LEASING, label: t.vehicleSheet.leasing },
	{ value: FinancingType.PURCHASE, label: t.vehicleSheet.achatComptant },
];

const CHARGE_FREQUENCY_OPTIONS = [
	{ value: ChargeFrequency.ONE_TIME, label: t.vehicleSheet.ponctuelle },
	{ value: ChargeFrequency.MONTHLY, label: t.vehicleSheet.mensuelle },
];

const CHARGE_CATEGORY_OPTIONS = [
	ChargeCategory.INSURANCE,
	ChargeCategory.TAX,
	ChargeCategory.OTHER,
];

const PROFITABILITY_TREND_CONFIG: ChartConfig = {
	revenueCents: { label: t.vehicleSheet.revenus, color: "var(--success)" },
	expensesCents: { label: t.vehicleSheet.couts, color: "var(--chart-5)" },
};

const MILEAGE_TREND_CONFIG: ChartConfig = {
	mileage: { label: t.vehicleSheet.kilometrage, color: "var(--chart-1)" },
};

function VehicleMedia({ vehicle }: { vehicle: Vehicle }) {
	const [broken, setBroken] = useState(false);
	const photo = vehicle.photoUrls[0];

	return (
		<div className="relative flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-md border bg-muted">
			{photo && !broken ? (
				<Image
					src={photo}
					alt={`${vehicle.make} ${vehicle.model}`}
					fill
					className="object-cover"
					onError={() => setBroken(true)}
				/>
			) : isAwaitingPhoto(vehicle.photoUrls, vehicle.createdAt) ? (
				<Spinner aria-label={t.vehicleSheet.imageBientotDisponible} />
			) : (
				<Icon icon={CarFront} className="text-muted-foreground" />
			)}
		</div>
	);
}

function VehiclePhotos({ vehicle }: { vehicle: Vehicle }) {
	const [broken, setBroken] = useState<ReadonlySet<string>>(new Set());
	const photos = vehicle.photoUrls.filter((url) => !broken.has(url));
	const name = `${vehicle.make} ${vehicle.model}`;
	const markBroken = (url: string) =>
		setBroken((current) => new Set(current).add(url));

	if (photos.length === 0) {
		return (
			<DetailSheetSection title={t.vehicleSheet.photos}>
				<div className="flex aspect-3/2 max-h-60 w-full flex-col items-center justify-center gap-2 rounded-lg bg-muted text-muted-foreground text-sm">
					{isAwaitingPhoto(vehicle.photoUrls, vehicle.createdAt) ? (
						<>
							<Spinner />
							{t.vehicleSheet.imageBientotDisponible}
						</>
					) : (
						<>
							<Icon
								icon={vehicleTypeIcon(vehicle.type)}
								className="size-12"
								aria-hidden="true"
							/>
							{t.vehicleSheet.aucunePhoto}
						</>
					)}
				</div>
			</DetailSheetSection>
		);
	}

	const [cover, ...rest] = photos;

	return (
		<DetailSheetSection title={t.vehicleSheet.photos}>
			<div className="flex flex-col gap-2">
				{cover ? (
					<div className="relative aspect-3/2 w-full overflow-hidden rounded-lg bg-muted">
						<Image
							src={cover}
							alt={name}
							fill
							sizes="(min-width: 768px) 640px, 100vw"
							className="object-cover"
							onError={() => markBroken(cover)}
						/>
					</div>
				) : null}
				{rest.length > 0 ? (
					<ul className="grid grid-cols-3 gap-2">
						{rest.map((url, index) => (
							<li
								key={url}
								className="relative aspect-3/2 overflow-hidden rounded-lg bg-muted"
							>
								<Image
									src={url}
									alt={t.vehicleSheet.photoN(name, index + 2)}
									fill
									sizes="(min-width: 768px) 200px, 33vw"
									loading="lazy"
									className="object-cover"
									onError={() => markBroken(url)}
								/>
							</li>
						))}
					</ul>
				) : null}
			</div>
		</DetailSheetSection>
	);
}

function VehicleExpiryBanner({ vehicleId }: { vehicleId: string }) {
	const trpc = useTRPC();
	const expiring = useQuery(trpc.vehicles.expiring.queryOptions());
	const rows = (expiring.data ?? []).filter(
		(row) => row.vehicleId === vehicleId,
	);

	if (rows.length === 0) return null;

	return (
		<ul className="flex flex-wrap gap-2">
			{rows.map((row) => (
				<li key={row.field}>
					<StatusIndicator
						tone={row.expired ? "error" : "warning"}
						icon={row.expired ? Warning : Calendar}
						label={
							<>
								{t.fleet.echeance[row.field]}{" "}
								{row.expired ? t.fleet.echue : t.fleet.expireLe}{" "}
								<LocalDay date={row.expiresAt} />
							</>
						}
					/>
				</li>
			))}
		</ul>
	);
}

export function VehicleSheet({ vehicleId }: { vehicleId: string }) {
	const trpc = useTRPC();
	const { tab, setTab } = useRecordSheetView("overview");

	const query = useQuery({
		...trpc.vehicles.byId.queryOptions({ id: vehicleId }),
		refetchInterval: (current) => {
			const record = current.state.data;
			return record && isAwaitingPhoto(record.photoUrls, record.createdAt)
				? VEHICLE_PHOTO_POLL_MS
				: false;
		},
	});
	const vehicle = query.data;
	const seesRevenue = usePermission("revenue.view");
	const mayWrite = usePermission("vehicle.write");

	const tabs: DetailSheetTab[] = vehicle
		? [
				{
					value: "overview",
					label: t.vehicleSheet.vueDEnsemble,
					content: <VehicleOverview vehicle={vehicle} />,
				},
				{
					value: "history",
					label: t.vehicleSheet.historiqueDesLocations,
					content: <VehicleRentalHistory vehicleId={vehicle.id} />,
				},
				{
					value: "maintenance",
					label: t.vehicleSheet.entretien,
					content: <VehicleMaintenance vehicleId={vehicle.id} />,
				},
				{
					value: "financing",
					label: t.vehicleSheet.financement,
					content: <VehicleFinancing vehicle={vehicle} />,
				},
				{
					value: "incidents",
					label: t.vehicleSheet.incidents,
					destructive: true,
					content: (
						<VehicleIncidents
							vehicleId={vehicle.id}
							vehicleStatus={vehicle.status}
						/>
					),
				},
				{
					value: "activity",
					label: t.vehicleSheet.activite,
					content: <Timeline anchor={{ vehicleId: vehicle.id }} />,
				},
				{
					value: "agent",
					label: t.vehicleSheet.agent,
					content: <AgentPanel record={{ kind: "vehicle", id: vehicle.id }} />,
					keepMounted: true,
				},
			]
		: [];

	const visibleTabs = tabs.filter(
		(item) => item.value !== "financing" || (mayWrite && seesRevenue),
	);

	return (
		<RecordSheetFrame
			loading={query.isPending}
			error={query.error?.message ?? null}
			media={vehicle ? <VehicleMedia vehicle={vehicle} /> : null}
			title={
				vehicle ? `${vehicle.make} ${vehicle.model}` : t.vehicleSheet.vehicule
			}
			description={vehicle?.plateNumber}
			banner={vehicle ? <VehicleExpiryBanner vehicleId={vehicle.id} /> : null}
			actions={
				vehicle ? (
					<RecordActions
						record={{ kind: "vehicle", id: vehicle.id }}
						name={`${vehicle.make} ${vehicle.model}`}
						consequence={t.vehicleSheet.sonHistoriqueDeLocationSesEntretiens}
					/>
				) : null
			}
			stats={
				vehicle ? (
					<DetailSheetStats>
						<DetailSheetStat label={t.vehicleSheet.statut}>
							<StatusIndicator
								tone={vehicleStatusTone(vehicle.status)}
								icon={vehicleStatusIcon(vehicle.status)}
								label={
									VEHICLE_STATUS_OPTIONS.find((o) => o.value === vehicle.status)
										?.label ?? vehicle.status
								}
							/>
						</DetailSheetStat>
						<DetailSheetStat
							label={t.vehicleSheet.tarifJournalier}
							icon={Currency}
						>
							{vehicle.effectiveDailyRateCents === null ? (
								<EmptyCellValue />
							) : (
								<span className="font-numeric">
									{formatReported(
										vehicle,
										vehicle.effectiveDailyRateCents,
										vehicle.effectiveCurrency,
									)}
								</span>
							)}
						</DetailSheetStat>
						<DetailSheetStat label={t.vehicleSheet.kilometrage} icon={Meter}>
							<span className="font-numeric">
								{vehicle.mileage.toLocaleString("fr-FR")} {t.vehicleSheet.km}
							</span>
						</DetailSheetStat>
					</DetailSheetStats>
				) : null
			}
			tabs={visibleTabs}
			tab={tab}
			onTabChange={setTab}
		/>
	);
}

const NO_CATEGORY = "__none";

function VehicleOverview({ vehicle }: { vehicle: Vehicle }) {
	const trpc = useTRPC();
	const cache = useCrmCache();
	const update = useMutation(
		trpc.vehicles.update.mutationOptions({
			onSuccess: () => cache.vehicle(vehicle.id, { settle: "record" }),
			onError: (error) => toast.error(error.message),
		}),
	);

	const saveFields = (fields: Record<string, FieldValueJson>) =>
		update.mutate({ id: vehicle.id, data: { fields } });
	const mayWrite = usePermission("vehicle.write");
	const categories = useQuery(trpc.vehicleCategories.list.queryOptions());

	const isSavingField = savingValue(update);
	const isSaving = savingField(update);

	const save = (data: Parameters<typeof update.mutate>[0]["data"]) =>
		update.mutate({ id: vehicle.id, data });

	return (
		<DetailSheetBody>
			<VehiclePhotos vehicle={vehicle} />
			<DetailSheetSection title={t.vehicleSheet.exploitation}>
				<DetailSheetProperties>
					<InlineSelectField
						label={t.vehicleSheet.statut}
						value={vehicle.status}
						options={VEHICLE_STATUS_OPTIONS}
						onSave={(status) => save({ status: status as never })}
					/>
					<fieldset disabled={!mayWrite} className="contents">
						<InlineSelectField
							label={t.marketplace.categorieMarche}
							value={vehicle.marketCategory ?? NO_CATEGORY}
							options={[
								{ value: NO_CATEGORY, label: t.marketplace.nonRenseignee },
								...Object.entries(t.marketplace.categories).map(
									([value, label]) => ({ value, label }),
								),
							]}
							saving={isSaving("marketCategory")}
							onSave={(next) =>
								save({
									marketCategory: next === NO_CATEGORY ? null : (next as never),
								})
							}
						/>
						<DetailSheetProperty label={t.marketplace.publie}>
							<Switch
								aria-label={t.marketplace.publie}
								checked={vehicle.marketplacePublished}
								disabled={!mayWrite || isSaving("marketplacePublished")}
								onCheckedChange={(marketplacePublished) =>
									save({ marketplacePublished })
								}
							/>
						</DetailSheetProperty>
						<InlineSelectField
							label={t.fleet.categorie}
							value={vehicle.categoryId ?? NO_CATEGORY}
							options={[
								{ value: NO_CATEGORY, label: t.fleet.sansCategorie },
								...(categories.data ?? []).map((category) => ({
									value: category.id,
									label: category.name,
								})),
							]}
							saving={isSaving("categoryId")}
							onSave={(next) =>
								save({ categoryId: next === NO_CATEGORY ? null : next })
							}
						/>
						<InlineField
							label={t.vehicleSheet.tarifJournalier}
							value={
								vehicle.dailyRateCents === null
									? null
									: String(vehicle.dailyRateCents / 100)
							}
							saving={isSaving("dailyRateCents")}
							onSave={(next) => {
								if (next === "") return save({ dailyRateCents: null });
								const parsed = parseAmount(next);
								if (!Number.isFinite(parsed) || parsed < 0) {
									toast.error(t.vehicleSheet.leTarifJournalierDoitEtreUn);
									return;
								}
								save({ dailyRateCents: Math.round(parsed * 100) });
							}}
							render={(value) =>
								formatMoney(
									Math.round(parseAmount(value) * 100),
									vehicle.currency,
								)
							}
						/>
						<DetailSheetProperty label={t.fleet.tarifJournalier}>
							{vehicle.rateInherited
								? t.fleet.tarifHerite
								: t.fleet.tarifPropre}
						</DetailSheetProperty>
						<InlineField
							label={t.vehicleSheet.kilometrage}
							value={String(vehicle.mileage)}
							saving={isSaving("mileage")}
							onSave={(next) => save({ mileage: Number(next) || 0 })}
						/>
					</fieldset>
				</DetailSheetProperties>
			</DetailSheetSection>
			<DetailSheetSection title={t.vehicleSheet.documentsEtEcheances}>
				<DetailSheetProperties>
					<fieldset disabled={!mayWrite} className="contents">
						<InlineField
							label={t.vehicleSheet.nDePoliceDAssurance}
							value={vehicle.insurancePolicyNumber}
							saving={isSaving("insurancePolicyNumber")}
							onSave={(insurancePolicyNumber) =>
								save({ insurancePolicyNumber })
							}
						/>
						<InlineDateField
							label={t.vehicleSheet.expirationDeLAssurance}
							value={vehicle.insuranceExpiresAt}
							saving={isSaving("insuranceExpiresAt")}
							onSave={(next) => save({ insuranceExpiresAt: next || null })}
						/>
						<InlineDateField
							label={t.fleet.visiteTechnique}
							value={vehicle.technicalInspectionExpiresAt}
							saving={isSaving("technicalInspectionExpiresAt")}
							onSave={(next) =>
								save({ technicalInspectionExpiresAt: next || null })
							}
						/>
						<InlineDateField
							label={t.fleet.vignette}
							value={vehicle.roadTaxExpiresAt}
							saving={isSaving("roadTaxExpiresAt")}
							onSave={(next) => save({ roadTaxExpiresAt: next || null })}
						/>
						<InlineDateField
							label={t.vehicleSheet.expirationDeLaCarteGrise}
							value={vehicle.registrationExpiresAt}
							saving={isSaving("registrationExpiresAt")}
							onSave={(next) => save({ registrationExpiresAt: next || null })}
						/>
						<InlineDateField
							label={t.vehicleSheet.prochainEntretien}
							value={vehicle.nextMaintenanceAtDate}
							saving={isSaving("nextMaintenanceAtDate")}
							onSave={(next) => save({ nextMaintenanceAtDate: next || null })}
						/>
					</fieldset>
				</DetailSheetProperties>
			</DetailSheetSection>
			<DetailSheetSection title={t.vehicleSheet.identification}>
				<DetailSheetProperties>
					<fieldset disabled={!mayWrite} className="contents">
						<InlineSelectField
							label={t.vehicleSheet.type}
							value={vehicle.type}
							options={VEHICLE_TYPE_OPTIONS}
							onSave={(type) => save({ type: type as never })}
						/>
						<InlineSelectField
							label={t.vehicleSheet.carburant}
							value={vehicle.fuelType}
							options={VEHICLE_FUEL_OPTIONS}
							onSave={(fuelType) => save({ fuelType: fuelType as never })}
							renderOption={(option) => (
								<span>
									<IndicatorDot
										color={
											VEHICLE_FUEL_OPTIONS.find(
												(item) => item.value === option.value,
											)?.color
										}
										aria-hidden="true"
									/>
									{option.label}
								</span>
							)}
							renderValue={(option) => (
								<span>
									<IndicatorDot
										color={
											VEHICLE_FUEL_OPTIONS.find(
												(item) => item.value === option.value,
											)?.color
										}
										aria-hidden="true"
									/>
									{option.label}
								</span>
							)}
						/>
						<InlineField
							label={t.vehicleSheet.marque}
							value={vehicle.make}
							saving={isSaving("make")}
							onSave={(make) => make && save({ make })}
						/>
						<InlineField
							label={t.vehicleSheet.modele}
							value={vehicle.model}
							saving={isSaving("model")}
							onSave={(model) => model && save({ model })}
						/>
						<InlineField
							label={t.vehicleSheet.annee}
							value={vehicle.year === null ? null : String(vehicle.year)}
							saving={isSaving("year")}
							onSave={(next) => save({ year: next ? Number(next) : null })}
						/>
						<InlineField
							label={t.vehicleSheet.immatriculation}
							value={vehicle.plateNumber}
							saving={isSaving("plateNumber")}
							onSave={(plateNumber) => plateNumber && save({ plateNumber })}
						/>
						<InlineField
							label={t.vehicleSheet.couleur}
							value={vehicle.color}
							saving={isSaving("color")}
							onSave={(color) => save({ color })}
						/>
					</fieldset>
				</DetailSheetProperties>
			</DetailSheetSection>
			<DetailSheetSection
				title={t.vehicleSheet.champsPersonnalises}
				action={<FieldsCog kind="vehicle" />}
			>
				<DetailSheetProperties>
					<fieldset disabled={!mayWrite} className="contents">
						<RecordFields
							fields={vehicle.fields}
							saving={isSavingField}
							onSave={saveFields}
						/>
					</fieldset>
				</DetailSheetProperties>
			</DetailSheetSection>
			<DetailSheetSection title={t.vehicleSheet.evolutionDuKilometrage}>
				{vehicle.mileageHistory.length > 0 ? (
					<AreaTrend
						data={vehicle.mileageHistory.map((entry) => ({
							date: new Intl.DateTimeFormat("fr-FR", {
								timeZone: "Africa/Dakar",
								day: "2-digit",
								month: "short",
							}).format(new Date(entry.recordedAt)),
							mileage: entry.mileage,
						}))}
						config={MILEAGE_TREND_CONFIG}
						xKey="date"
						height={180}
						formatValue={(value) => t.vehicleSheet.kilometres(Number(value))}
					/>
				) : (
					<DetailSheetProperty label={t.vehicleSheet.historique}>
						{t.vehicleSheet.aucuneRestitutionEnregistree}
					</DetailSheetProperty>
				)}
			</DetailSheetSection>
		</DetailSheetBody>
	);
}

function VehicleRentalHistory({ vehicleId }: { vehicleId: string }) {
	const trpc = useTRPC();
	const openRecord = useOpenRecord();

	const contracts = useQuery(
		trpc.rentalContracts.list.queryOptions({
			q: "",
			sort: "startDate",
			dir: "desc",
			page: 1,
			pageSize: 50,
			status: "all",
			vehicle: vehicleId,
			channel: "all",
		}),
	);

	const rows = contracts.data?.rows ?? [];

	if (!contracts.isPending && rows.length === 0) {
		return (
			<DetailSheetEmpty
				icon={Calendar}
				title={t.vehicleSheet.aucunHistoriqueDeLocation}
				description={t.vehicleSheet.ceVehiculeNAEncoreJamais}
			/>
		);
	}

	return (
		<SimpleTable variant="panel" columns={CONTRACT_COLUMNS}>
			{rows.map((contract) => (
				<SimpleTableRow
					key={contract.id}
					clickable
					onClick={() =>
						openRecord({ kind: "rentalContract", id: contract.id })
					}
				>
					<TableCell className="truncate py-2 pr-4 pl-6 font-medium">
						{contract.contact.firstName} {contract.contact.lastName ?? ""}
					</TableCell>
					<TableCell className="px-4 py-2">
						<RentalStatusIndicator status={contract.status} />
					</TableCell>
					<TableCell className="truncate px-4 py-2 text-muted-foreground">
						<LocalDay date={contract.startDate} /> –{" "}
						<LocalDay date={contract.endDate} />
					</TableCell>
					<TableCell className="px-4 py-2 text-right font-numeric">
						{contract.totalAmountCents === null ? (
							<EmptyCellValue />
						) : (
							formatReported(
								contract,
								contract.totalAmountCents,
								contract.currency,
							)
						)}
					</TableCell>
				</SimpleTableRow>
			))}
		</SimpleTable>
	);
}

function VehicleMaintenance({ vehicleId }: { vehicleId: string }) {
	const trpc = useTRPC();
	const [adding, setAdding] = useState(false);

	const records = useQuery(
		trpc.maintenanceRecords.listByVehicle.queryOptions({ vehicleId }),
	);

	const rows = records.data ?? [];

	const form = adding ? (
		<MaintenanceForm vehicleId={vehicleId} onDone={() => setAdding(false)} />
	) : null;

	if (!records.isPending && rows.length === 0) {
		return (
			<>
				{form}
				{adding ? null : (
					<DetailSheetEmpty
						icon={ToolKit}
						title={t.vehicleSheet.aucunEntretienEnregistre}
						description={t.vehicleSheet.aucunEntretienNAEncoreEte}
						action={
							<button
								type="button"
								onClick={() => setAdding(true)}
								className="text-foreground text-sm underline-offset-2 hover:underline"
							>
								{t.vehicleSheet.ajouterUnEntretien}
							</button>
						}
					/>
				)}
			</>
		);
	}

	return (
		<>
			{form}
			<SimpleTable variant="panel" columns={MAINTENANCE_COLUMNS}>
				{rows.map((record) => (
					<SimpleTableRow key={record.id}>
						<TableCell className="truncate py-2 pr-4 pl-6 font-medium">
							{record.description}
						</TableCell>
						<TableCell className="truncate px-4 py-2 text-muted-foreground">
							{record.completedAt ? (
								<LocalDay date={record.completedAt} />
							) : record.scheduledAtDate ? (
								<LocalDay date={record.scheduledAtDate} />
							) : (
								<EmptyCellValue />
							)}
						</TableCell>
						<TableCell className="px-4 py-2 text-right font-numeric text-muted-foreground">
							{record.odometerAtService ?? <EmptyCellValue />}
						</TableCell>
						<TableCell className="px-4 py-2 text-right font-numeric">
							{record.costCents === null ? (
								<EmptyCellValue />
							) : (
								formatMoney(record.costCents, record.currency ?? "USD")
							)}
						</TableCell>
					</SimpleTableRow>
				))}
			</SimpleTable>
			{adding ? null : (
				<button
					type="button"
					onClick={() => setAdding(true)}
					className="w-full border-t px-6 py-2 text-left text-muted-foreground text-sm hover:text-foreground"
				>
					{t.vehicleSheet.ajouterUnEntretien}
				</button>
			)}
		</>
	);
}

function MaintenanceForm({
	vehicleId,
	onDone,
}: {
	vehicleId: string;
	onDone: () => void;
}) {
	const trpc = useTRPC();
	const cache = useCrmCache();
	const [description, setDescription] = useState("");
	const [scheduledAtDate, setScheduledAtDate] = useState("");
	const descriptionId = useId();

	const create = useMutation(
		trpc.maintenanceRecords.create.mutationOptions({
			onSuccess: async () => {
				await cache.vehicle(vehicleId);
				toast.success(t.vehicleSheet.entretienAjoute);
				onDone();
			},
			onError: (error) => toast.error(error.message),
		}),
	);

	return (
		<QuickAddForm
			submitLabel={t.vehicleSheet.ajouterLEntretien}
			pending={create.isPending}
			ready={description.trim() !== ""}
			onCancel={onDone}
			onSubmit={() =>
				create.mutate({
					vehicleId,
					type: "SCHEDULED",
					description,
					scheduledAtDate: scheduledAtDate || null,
				})
			}
		>
			<Field className="sm:col-span-2">
				<FieldLabel htmlFor={descriptionId}>
					{t.vehicleSheet.travaux}
				</FieldLabel>
				<Input
					id={descriptionId}
					autoFocus
					value={description}
					onChange={(event) => setDescription(event.target.value)}
					placeholder={t.vehicleSheet.vidangeEtRemplacementDuFiltre}
					autoComplete="off"
				/>
			</Field>
			<Field>
				<FieldLabel>{t.vehicleSheet.prevuLe}</FieldLabel>
				<Input
					type="date"
					value={scheduledAtDate}
					onChange={(event) => setScheduledAtDate(event.target.value)}
				/>
			</Field>
		</QuickAddForm>
	);
}

function VehicleFinancing({ vehicle }: { vehicle: Vehicle }) {
	return (
		<DetailSheetBody>
			<FinancingSection vehicle={vehicle} />
			<ProfitabilitySection vehicleId={vehicle.id} />
			<ChargesSection vehicleId={vehicle.id} />
		</DetailSheetBody>
	);
}

function FinancingSection({ vehicle }: { vehicle: Vehicle }) {
	const trpc = useTRPC();
	const cache = useCrmCache();
	const [editing, setEditing] = useState(false);

	const clear = useMutation(
		trpc.vehicles.clearFinancing.mutationOptions({
			onSuccess: async () => {
				await cache.vehicle(vehicle.id);
				toast.success(t.vehicleSheet.financementSupprime);
			},
			onError: (error) => toast.error(error.message),
		}),
	);

	if (editing || !vehicle.financing) {
		return (
			<DetailSheetSection title={t.vehicleSheet.financement}>
				<FinancingForm
					vehicle={vehicle}
					onDone={() => setEditing(false)}
					onCancel={vehicle.financing ? () => setEditing(false) : undefined}
				/>
			</DetailSheetSection>
		);
	}

	const financing = vehicle.financing;

	return (
		<DetailSheetSection
			title={t.vehicleSheet.financement}
			action={
				<div className="flex items-center gap-1">
					<Button variant="ghost" size="sm" onClick={() => setEditing(true)}>
						{t.vehicleSheet.modifier}
					</Button>
					<Button
						variant="ghost"
						size="sm"
						disabled={clear.isPending}
						onClick={() => clear.mutate({ vehicleId: vehicle.id })}
					>
						{t.vehicleSheet.supprimer}
					</Button>
				</div>
			}
		>
			<DetailSheetProperties>
				<DetailSheetProperty label={t.vehicleSheet.type}>
					{FINANCING_TYPE_OPTIONS.find((o) => o.value === financing.type)
						?.label ?? financing.type}
				</DetailSheetProperty>
				<DetailSheetProperty
					label={
						financing.type === FinancingType.PURCHASE
							? t.vehicleSheet.prixDAchat
							: t.vehicleSheet.mensualite
					}
				>
					{financing.type === FinancingType.PURCHASE ? (
						formatMoney(financing.principalAmountCents ?? 0, financing.currency)
					) : financing.monthlyPaymentCents === null ? (
						<EmptyCellValue />
					) : (
						formatMoney(financing.monthlyPaymentCents, financing.currency)
					)}
				</DetailSheetProperty>
				{financing.principalAmountCents === null ? null : (
					<DetailSheetProperty label={t.vehicleSheet.capitalFinance}>
						{formatMoney(financing.principalAmountCents, financing.currency)}
					</DetailSheetProperty>
				)}
				{financing.interestRate === null ? null : (
					<DetailSheetProperty label={t.vehicleSheet.tauxDInteret}>
						{financing.interestRate}%
					</DetailSheetProperty>
				)}
				{financing.fiscalDepreciationRate === null ? null : (
					<DetailSheetProperty label={t.vehicleSheet.amortissementFiscalAnnuel}>
						{financing.fiscalDepreciationRate}%
					</DetailSheetProperty>
				)}
				{financing.termMonths === null ? null : (
					<DetailSheetProperty label={t.vehicleSheet.duree}>
						{financing.type === FinancingType.PURCHASE
							? t.vehicleSheet.depreciationMonths(financing.termMonths)
							: t.vehicleSheet.months(financing.termMonths)}
					</DetailSheetProperty>
				)}
				<DetailSheetProperty label={t.vehicleSheet.dateDeDebut}>
					<LocalDay date={financing.startDate} />
				</DetailSheetProperty>
			</DetailSheetProperties>
		</DetailSheetSection>
	);
}

function FinancingFieldLabel({
	htmlFor,
	label,
	hint,
}: {
	htmlFor: string;
	label: string;
	hint: string;
}) {
	return (
		<FieldLabel htmlFor={htmlFor}>
			{label}
			<Tooltip>
				<TooltipTrigger asChild>
					<Button
						type="button"
						variant="ghost"
						size="icon-xs"
						aria-label={t.vehicleSheet.about(label)}
					>
						<Icon icon={Information} />
					</Button>
				</TooltipTrigger>
				<TooltipContent>{hint}</TooltipContent>
			</Tooltip>
		</FieldLabel>
	);
}

function FinancingForm({
	vehicle,
	onDone,
	onCancel,
}: {
	vehicle: Vehicle;
	onDone: () => void;
	onCancel?: () => void;
}) {
	const trpc = useTRPC();
	const cache = useCrmCache();
	const existing = vehicle.financing;

	const [type, setType] = useState<FinancingType>(
		existing?.type ?? FinancingType.LOAN,
	);
	const [principal, setPrincipal] = useState(
		existing?.principalAmountCents === null ||
			existing?.principalAmountCents === undefined
			? ""
			: String(existing.principalAmountCents / 100),
	);
	const [monthlyPayment, setMonthlyPayment] = useState(
		existing?.monthlyPaymentCents === null ||
			existing?.monthlyPaymentCents === undefined
			? ""
			: String(existing.monthlyPaymentCents / 100),
	);
	const [interestRate, setInterestRate] = useState(
		existing?.interestRate === null || existing?.interestRate === undefined
			? ""
			: String(existing.interestRate),
	);
	const [fiscalDepreciationRate, setFiscalDepreciationRate] = useState(
		existing?.fiscalDepreciationRate === null ||
			existing?.fiscalDepreciationRate === undefined
			? ""
			: String(existing.fiscalDepreciationRate),
	);
	const [termMonths, setTermMonths] = useState(
		existing?.termMonths === null || existing?.termMonths === undefined
			? ""
			: String(existing.termMonths),
	);
	const [startDate, setStartDate] = useState(
		existing?.startDate ? existing.startDate.slice(0, 10) : "",
	);

	const typeId = useId();
	const principalId = useId();
	const monthlyPaymentId = useId();
	const interestRateId = useId();
	const termMonthsId = useId();
	const startDateId = useId();
	const fiscalDepreciationRateId = useId();

	const save = useMutation(
		trpc.vehicles.setFinancing.mutationOptions({
			onSuccess: async () => {
				await cache.vehicle(vehicle.id);
				toast.success(t.vehicleSheet.financementEnregistre);
				onDone();
			},
			onError: (error) => toast.error(error.message),
		}),
	);

	const monthlyPaymentCents = parseAmountCents(monthlyPayment);
	const isPurchase = type === FinancingType.PURCHASE;
	const isLoan = type === FinancingType.LOAN;
	const principalCents = parseAmountCents(principal);
	const formReady =
		startDate !== "" &&
		(isPurchase
			? principalCents !== null && Boolean(termMonths)
			: monthlyPaymentCents !== null);

	return (
		<QuickAddForm
			submitLabel={
				existing
					? t.vehicleSheet.enregistrerLeFinancement
					: t.vehicleSheet.ajouterUnFinancement
			}
			pending={save.isPending}
			ready={formReady}
			density="compact"
			columns={3}
			onCancel={onCancel ?? onDone}
			onSubmit={() => {
				if (!isPurchase && monthlyPaymentCents === null) return;
				save.mutate({
					vehicleId: vehicle.id,
					type,
					currency: vehicle.currency,
					monthlyPaymentCents: isPurchase ? null : monthlyPaymentCents,
					principalAmountCents: isLoan || isPurchase ? principalCents : null,
					interestRate:
						type === FinancingType.LOAN && interestRate.trim() !== ""
							? parseAmount(interestRate)
							: null,
					fiscalDepreciationRate:
						(isLoan || isPurchase) && fiscalDepreciationRate.trim() !== ""
							? parseAmount(fiscalDepreciationRate)
							: null,
					termMonths: termMonths.trim() === "" ? null : Number(termMonths),
					startDate,
				});
			}}
		>
			<FieldSeparator className="sm:col-span-3">
				{t.vehicleSheet.financement}
			</FieldSeparator>
			<Field>
				<FinancingFieldLabel
					htmlFor={typeId}
					label={t.vehicleSheet.type}
					hint={t.vehicleSheet.choisissezCreditLeasingOuAchatComptant}
				/>
				<Select
					value={type}
					onValueChange={(next) => setType(next as FinancingType)}
				>
					<SelectTrigger id={typeId} size="sm" className="w-full">
						<SelectValue />
					</SelectTrigger>
					<SelectContent>
						{FINANCING_TYPE_OPTIONS.map((option) => (
							<SelectItem key={option.value} value={option.value}>
								{option.label}
							</SelectItem>
						))}
					</SelectContent>
				</Select>
			</Field>
			{isPurchase ? (
				<Field>
					<FinancingFieldLabel
						htmlFor={principalId}
						label={t.vehicleSheet.prixDAchat}
						hint={t.vehicleSheet.montantTotalPayePourAcquerirLe}
					/>
					<Input
						id={principalId}
						density="sm"
						autoFocus
						inputMode="decimal"
						value={principal}
						onChange={(event) => setPrincipal(event.target.value)}
						placeholder="18000"
					/>
				</Field>
			) : (
				<Field>
					<FinancingFieldLabel
						htmlFor={monthlyPaymentId}
						label={t.vehicleSheet.mensualite}
						hint={t.vehicleSheet.montantPayeChaqueMoisAuPreteur}
					/>
					<Input
						id={monthlyPaymentId}
						density="sm"
						autoFocus
						inputMode="decimal"
						value={monthlyPayment}
						onChange={(event) => setMonthlyPayment(event.target.value)}
						placeholder="350"
					/>
				</Field>
			)}
			{isLoan ? (
				<Field>
					<FinancingFieldLabel
						htmlFor={principalId}
						label={t.vehicleSheet.capitalFinance}
						hint={t.vehicleSheet.montantEmprunteHorsInterets}
					/>
					<Input
						id={principalId}
						density="sm"
						inputMode="decimal"
						value={principal}
						onChange={(event) => setPrincipal(event.target.value)}
						placeholder="18000"
					/>
				</Field>
			) : null}
			{isLoan ? (
				<Field>
					<FinancingFieldLabel
						htmlFor={interestRateId}
						label={t.vehicleSheet.tauxDInteret2}
						hint={t.vehicleSheet.pourcentageAnnuelFactureParLePreteur}
					/>
					<Input
						id={interestRateId}
						density="sm"
						inputMode="decimal"
						value={interestRate}
						onChange={(event) => setInterestRate(event.target.value)}
						placeholder="7.5"
					/>
				</Field>
			) : null}
			{isLoan || isPurchase ? (
				<>
					<FieldSeparator className="sm:col-span-3">
						{t.vehicleSheet.amortissementFiscal}
					</FieldSeparator>
					<Field>
						<FinancingFieldLabel
							htmlFor={fiscalDepreciationRateId}
							label={t.vehicleSheet.tauxFiscalAnnuel}
							hint={t.vehicleSheet.partDuPrixDuVehiculeDeduite}
						/>
						<Input
							id={fiscalDepreciationRateId}
							density="sm"
							inputMode="decimal"
							value={fiscalDepreciationRate}
							onChange={(event) =>
								setFiscalDepreciationRate(event.target.value)
							}
							placeholder="20"
						/>
					</Field>
				</>
			) : null}
			<Field>
				<FinancingFieldLabel
					htmlFor={termMonthsId}
					label={
						isPurchase
							? t.vehicleSheet.dureeDAmortissementMois
							: t.vehicleSheet.dureeMois
					}
					hint={
						isPurchase
							? t.vehicleSheet.dureeUtiliseePourRepartirLePrix
							: t.vehicleSheet.dureePrevueDuRemboursementOuDu
					}
				/>
				<Input
					id={termMonthsId}
					density="sm"
					inputMode="numeric"
					value={termMonths}
					onChange={(event) => setTermMonths(event.target.value)}
					placeholder="48"
				/>
			</Field>
			<Field>
				<FinancingFieldLabel
					htmlFor={startDateId}
					label={t.vehicleSheet.dateDeDebut}
					hint={t.vehicleSheet.dateAPartirDeLaquelleLe}
				/>
				<Input
					id={startDateId}
					density="sm"
					type="date"
					value={startDate}
					onChange={(event) => setStartDate(event.target.value)}
				/>
			</Field>
		</QuickAddForm>
	);
}

function ChargesSection({ vehicleId }: { vehicleId: string }) {
	const trpc = useTRPC();
	const [adding, setAdding] = useState(false);

	const charges = useQuery(
		trpc.vehicleCharges.listByVehicle.queryOptions({ vehicleId }),
	);

	const rows = charges.data ?? [];

	return (
		<DetailSheetSection
			title={t.vehicleSheet.charges}
			action={
				adding ? null : (
					<Button variant="ghost" size="sm" onClick={() => setAdding(true)}>
						{t.vehicleSheet.ajouterUneCharge}
					</Button>
				)
			}
		>
			{adding ? (
				<ChargeForm vehicleId={vehicleId} onDone={() => setAdding(false)} />
			) : null}
			{rows.length === 0 ? (
				adding ? null : (
					<p className="text-muted-foreground text-xs/5">
						{t.vehicleSheet.aucuneChargeRecurrentePourCeVehicule}
					</p>
				)
			) : (
				<SimpleTable columns={CHARGE_COLUMNS}>
					{rows.map((charge) => (
						<ChargeRow key={charge.id} charge={charge} vehicleId={vehicleId} />
					))}
				</SimpleTable>
			)}
		</DetailSheetSection>
	);
}

function ChargeRow({
	charge,
	vehicleId,
}: {
	charge: VehicleCharge;
	vehicleId: string;
}) {
	const trpc = useTRPC();
	const cache = useCrmCache();

	const remove = useMutation(
		trpc.vehicleCharges.delete.mutationOptions({
			onSuccess: async () => {
				await cache.vehicle(vehicleId);
				toast.success(t.vehicleSheet.chargeSupprimee);
			},
			onError: (error) => toast.error(error.message),
		}),
	);

	return (
		<SimpleTableRow>
			<TableCell className="truncate py-2 pr-4 font-medium">
				{charge.label}
				<span className="text-muted-foreground">
					{" "}
					· {t.indicators.categories[charge.category]}
				</span>
			</TableCell>
			<TableCell className="px-4 py-2 text-muted-foreground">
				{
					CHARGE_FREQUENCY_OPTIONS.find((o) => o.value === charge.frequency)
						?.label
				}
			</TableCell>
			<TableCell className="truncate px-4 py-2 text-muted-foreground">
				<LocalDay date={charge.startDate} />
				{charge.endDate ? (
					<>
						{" – "}
						<LocalDay date={charge.endDate} />
					</>
				) : charge.frequency === ChargeFrequency.MONTHLY ? (
					t.vehicleSheet.enCours
				) : null}
			</TableCell>
			<TableCell className="px-4 py-2 text-right font-numeric">
				{charge.amountCents === null ? (
					<EmptyCellValue />
				) : (
					formatMoney(charge.amountCents, charge.currency)
				)}
			</TableCell>
			<TableCell className="py-1 pr-1 text-right">
				<Button
					variant="ghost"
					size="icon-sm"
					disabled={remove.isPending}
					onClick={() => remove.mutate({ id: charge.id })}
				>
					<Icon icon={TrashCan} />
					<span className="sr-only">{t.vehicleSheet.supprimerCetteCharge}</span>
				</Button>
			</TableCell>
		</SimpleTableRow>
	);
}

function ChargeForm({
	vehicleId,
	onDone,
}: {
	vehicleId: string;
	onDone: () => void;
}) {
	const trpc = useTRPC();
	const cache = useCrmCache();
	const [label, setLabel] = useState("");
	const [amount, setAmount] = useState("");
	const [frequency, setFrequency] = useState<ChargeFrequency>(
		ChargeFrequency.MONTHLY,
	);
	const [startDate, setStartDate] = useState("");
	const [category, setCategory] = useState<ChargeCategory>(
		ChargeCategory.OTHER,
	);

	const categoryId = useId();
	const labelId = useId();
	const amountId = useId();
	const frequencyId = useId();
	const startDateId = useId();

	const create = useMutation(
		trpc.vehicleCharges.create.mutationOptions({
			onSuccess: async () => {
				await cache.vehicle(vehicleId);
				toast.success(t.vehicleSheet.chargeAjoutee);
				onDone();
			},
			onError: (error) => toast.error(error.message),
		}),
	);

	const amountCents = parseAmountCents(amount);
	const ready = label.trim() !== "" && amountCents !== null && startDate !== "";

	return (
		<QuickAddForm
			submitLabel={t.vehicleSheet.ajouterLaCharge}
			pending={create.isPending}
			ready={ready}
			onCancel={onDone}
			onSubmit={() => {
				if (amountCents === null) return;
				create.mutate({
					vehicleId,
					label,
					amountCents,
					frequency,
					category,
					startDate,
				});
			}}
		>
			<Field>
				<FieldLabel htmlFor={labelId}>{t.vehicleSheet.libelle}</FieldLabel>
				<Input
					id={labelId}
					autoFocus
					value={label}
					onChange={(event) => setLabel(event.target.value)}
					placeholder={t.vehicleSheet.assuranceMensuelle}
					autoComplete="off"
				/>
			</Field>
			<Field>
				<FieldLabel htmlFor={amountId}>{t.vehicleSheet.montant}</FieldLabel>
				<Input
					id={amountId}
					inputMode="decimal"
					value={amount}
					onChange={(event) => setAmount(event.target.value)}
					placeholder="40"
				/>
			</Field>
			<Field>
				<FieldLabel htmlFor={categoryId}>
					{t.indicators.categorieCharge}
				</FieldLabel>
				<Select
					value={category}
					onValueChange={(next) => setCategory(next as ChargeCategory)}
				>
					<SelectTrigger id={categoryId} className="w-full">
						<SelectValue />
					</SelectTrigger>
					<SelectContent>
						{CHARGE_CATEGORY_OPTIONS.map((option) => (
							<SelectItem key={option} value={option}>
								{t.indicators.categories[option]}
							</SelectItem>
						))}
					</SelectContent>
				</Select>
			</Field>
			<Field>
				<FieldLabel htmlFor={frequencyId}>
					{t.vehicleSheet.frequence}
				</FieldLabel>
				<Select
					value={frequency}
					onValueChange={(next) => setFrequency(next as ChargeFrequency)}
				>
					<SelectTrigger id={frequencyId} className="w-full">
						<SelectValue />
					</SelectTrigger>
					<SelectContent>
						{CHARGE_FREQUENCY_OPTIONS.map((option) => (
							<SelectItem key={option.value} value={option.value}>
								{option.label}
							</SelectItem>
						))}
					</SelectContent>
				</Select>
			</Field>
			<Field>
				<FieldLabel htmlFor={startDateId}>
					{t.vehicleSheet.dateDeDebut}
				</FieldLabel>
				<Input
					id={startDateId}
					type="date"
					value={startDate}
					onChange={(event) => setStartDate(event.target.value)}
				/>
			</Field>
		</QuickAddForm>
	);
}

function ProfitabilitySection({ vehicleId }: { vehicleId: string }) {
	const trpc = useTRPC();
	const query = useQuery(
		trpc.profitability.byVehicle.queryOptions({ vehicleId }),
	);
	const data = query.data;

	if (!data) return null;

	const money = (cents: number | string) =>
		formatMoneyCompact(Number(cents), data.reportingCurrency);
	const percent = (value: number | null) =>
		value === null ? "—" : `${value.toFixed(1).replace(".", ",")} %`;
	const hasTrend = data.trend.some(
		(point) => point.revenueCents > 0 || point.expensesCents > 0,
	);
	const monthlyIsProfitable = data.monthly.netCents >= 0;

	return (
		<DetailSheetSection title={t.vehicleSheet.rentabiliteDuVehicule}>
			<DetailSheetProperties>
				<DetailSheetProperty label={t.vehicleSheet.statut}>
					<StatusIndicator
						tone={monthlyIsProfitable ? "success" : "error"}
						label={
							monthlyIsProfitable
								? t.vehicleSheet.rentableCeMois
								: t.vehicleSheet.deficitaireCeMois
						}
					/>
				</DetailSheetProperty>
				<DetailSheetProperty label={t.vehicleSheet.totalRapporte}>
					{money(data.totalReportedCents)}
				</DetailSheetProperty>
				<DetailSheetProperty label={t.vehicleSheet.margeCumulee}>
					{percent(data.marginPercent)}
				</DetailSheetProperty>
				<DetailSheetProperty label={t.vehicleSheet.couvertureDesCouts}>
					{percent(data.costCoveragePercent)}
				</DetailSheetProperty>
			</DetailSheetProperties>
			<DetailSheetStats>
				<DetailSheetStat label={t.vehicleSheet.revenusCeMois}>
					{money(data.monthly.revenueCents)}
				</DetailSheetStat>
				<DetailSheetStat label={t.vehicleSheet.coutsCeMois}>
					{money(data.monthly.expensesCents)}
				</DetailSheetStat>
				<DetailSheetStat label={t.vehicleSheet.resultatNet}>
					{money(data.monthly.netCents)}
				</DetailSheetStat>
				<DetailSheetStat label={t.vehicleSheet.margeCeMois}>
					{percent(data.monthly.marginPercent)}
				</DetailSheetStat>
			</DetailSheetStats>
			<DetailSheetProperties>
				<DetailSheetProperty label={t.vehicleSheet.revenusCumules}>
					{money(data.lifetime.revenueCents)}
				</DetailSheetProperty>
				<DetailSheetProperty label={t.vehicleSheet.coutsCumules}>
					{money(data.lifetime.expensesCents)}
				</DetailSheetProperty>
				<DetailSheetProperty label={t.vehicleSheet.resultatCumule}>
					{money(data.lifetime.netCents)}
				</DetailSheetProperty>
			</DetailSheetProperties>
			{hasTrend ? (
				<div className="pt-2">
					<AreaTrend
						data={data.trend}
						config={PROFITABILITY_TREND_CONFIG}
						xKey="month"
						height={140}
						variant="gradient"
						formatValue={money}
					/>
				</div>
			) : null}
		</DetailSheetSection>
	);
}

function parseAmountCents(value: string): number | null {
	const trimmed = value.trim();
	if (trimmed === "") return null;
	const parsed = parseAmount(trimmed);
	if (!Number.isFinite(parsed) || parsed < 0) return null;
	return Math.round(parsed * 100);
}

function VehicleIncidents({
	vehicleId,
	vehicleStatus,
}: {
	vehicleId: string;
	vehicleStatus: Vehicle["status"];
}) {
	const trpc = useTRPC();
	const [adding, setAdding] = useState(false);

	const incidents = useQuery(
		trpc.incidents.listByVehicle.queryOptions({ vehicleId }),
	);

	const rows = (incidents.data ?? []) as unknown as VehicleIncidentRow[];

	const form = adding ? (
		<IncidentForm
			vehicleId={vehicleId}
			vehicleStatus={vehicleStatus}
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
						title={t.vehicleSheet.aucunIncident}
						description={t.vehicleSheet.aucunIncidentNAEteSignale}
						action={
							<Button
								variant="outline"
								size="sm"
								onClick={() => setAdding(true)}
							>
								{t.vehicleSheet.signalerUnIncident}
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
					<IncidentRow
						key={incident.id}
						incident={incident}
						vehicleId={vehicleId}
						vehicleStatus={vehicleStatus}
					/>
				))}
			</SimpleTable>
			{adding ? null : (
				<div className="p-4">
					<Button variant="outline" size="sm" onClick={() => setAdding(true)}>
						{t.vehicleSheet.signalerUnIncident}
					</Button>
				</div>
			)}
		</div>
	);
}

function IncidentForm({
	vehicleId,
	vehicleStatus,
	incident,
	onDone,
}: {
	vehicleId: string;
	vehicleStatus: Vehicle["status"];
	incident?: VehicleIncidentRow;
	onDone: () => void;
}) {
	const trpc = useTRPC();
	const cache = useCrmCache();
	const [description, setDescription] = useState(incident?.description ?? "");
	const [nextVehicleStatus, setNextVehicleStatus] = useState("UNCHANGED");
	const persistedAnnotations = (incident?.damageAnnotations ??
		[]) as unknown as PersistedDamageAnnotation[];
	const [annotations, setAnnotations] = useState<DamageAnnotationDraft[]>(
		persistedAnnotations.map(toDamageAnnotationDraft),
	);
	const descriptionId = useId();
	const updateVehicle = useMutation(
		trpc.vehicles.update.mutationOptions({
			onError: (error) => toast.error(error.message),
		}),
	);
	const applyVehicleStatus = async () => {
		if (
			nextVehicleStatus === "UNCHANGED" ||
			nextVehicleStatus === vehicleStatus
		) {
			return;
		}
		await updateVehicle.mutateAsync({
			id: vehicleId,
			data: { status: nextVehicleStatus as Vehicle["status"] },
		});
	};

	const create = useMutation(
		trpc.incidents.create.mutationOptions({
			onSuccess: async () => {
				await applyVehicleStatus();
				await cache.vehicle(vehicleId);
				toast.success(t.vehicleSheet.incidentSignale);
				onDone();
			},
			onError: (error) => toast.error(error.message),
		}),
	);
	const update = useMutation(
		trpc.incidents.update.mutationOptions({
			onError: (error) => toast.error(error.message),
		}),
	);
	const createAnnotation = useMutation(
		trpc.incidents.createDamageAnnotation.mutationOptions(),
	);
	const updateAnnotation = useMutation(
		trpc.incidents.updateDamageAnnotation.mutationOptions(),
	);
	const deleteAnnotation = useMutation(
		trpc.incidents.deleteDamageAnnotation.mutationOptions(),
	);
	const pending =
		create.isPending ||
		update.isPending ||
		updateVehicle.isPending ||
		createAnnotation.isPending ||
		updateAnnotation.isPending ||
		deleteAnnotation.isPending;
	const submit = async () => {
		if (incident) {
			await update.mutateAsync({
				id: incident.id,
				data: { description },
			});
			const originalIds = new Set(
				incident.damageAnnotations.map((annotation) => annotation.id),
			);
			await Promise.all([
				...annotations.map((annotation) =>
					annotation.id
						? updateAnnotation.mutateAsync({
								id: annotation.id,
								data: toApiDamageAnnotation(annotation),
							})
						: createAnnotation.mutateAsync({
								incidentId: incident.id,
								...toApiDamageAnnotation(annotation),
							}),
				),
				...incident.damageAnnotations
					.filter(
						(annotation) =>
							!annotations.some((current) => current.id === annotation.id),
					)
					.filter((annotation) => originalIds.has(annotation.id))
					.map((annotation) =>
						deleteAnnotation.mutateAsync({ id: annotation.id }),
					),
			]);
			await applyVehicleStatus();
			await cache.vehicle(vehicleId);
			toast.success(t.vehicleSheet.incidentModifie);
			onDone();
			return;
		}
		create.mutate({
			vehicleId,
			type: "DAMAGE",
			description,
			damageAnnotations: annotations.map(toApiDamageAnnotation),
		});
	};

	return (
		<QuickAddForm
			submitLabel={
				incident
					? t.vehicleSheet.enregistrerLesModifications
					: t.vehicleSheet.signalerLIncident
			}
			pending={pending}
			ready={description.trim() !== ""}
			onCancel={onDone}
			onSubmit={submit}
		>
			<Field className="sm:col-span-2">
				<FieldLabel htmlFor="incident-vehicle-status">
					{t.vehicleSheet.disponibiliteDuVehicule}
				</FieldLabel>
				<Select value={nextVehicleStatus} onValueChange={setNextVehicleStatus}>
					<SelectTrigger id="incident-vehicle-status" className="w-full">
						<SelectValue />
					</SelectTrigger>
					<SelectContent>
						<SelectItem value="UNCHANGED">
							{t.vehicleSheet.nePasModifier}
						</SelectItem>
						<SelectItem value="MAINTENANCE">
							{t.vehicleSheet.enMaintenanceIndisponible}
						</SelectItem>
						<SelectItem value="OUT_OF_SERVICE">
							{t.vehicleSheet.accidenteHorsService}
						</SelectItem>
						<SelectItem value="AVAILABLE">
							{t.vehicleSheet.remettreDisponible}
						</SelectItem>
					</SelectContent>
				</Select>
			</Field>
			<Field className="sm:col-span-2">
				<FieldLabel htmlFor={descriptionId}>
					{t.vehicleSheet.commentaire}
				</FieldLabel>
				<Textarea
					id={descriptionId}
					autoFocus
					value={description}
					onChange={(event) => setDescription(event.target.value)}
					placeholder={t.vehicleSheet.rayureSurLePareChocsArriere}
					rows={3}
				/>
			</Field>
			<Field className="sm:col-span-2">
				<FieldLabel>{t.vehicleSheet.partiesConcernees}</FieldLabel>
				<p className="text-muted-foreground text-xs">
					{t.vehicleSheet.selectionnezUneOuPlusieursZonesSur}
				</p>
				<VehicleDamageEditor value={annotations} onChange={setAnnotations} />
			</Field>
		</QuickAddForm>
	);
}

function IncidentRow({
	incident,
	vehicleId,
	vehicleStatus,
}: {
	incident: VehicleIncidentRow;
	vehicleId: string;
	vehicleStatus: Vehicle["status"];
}) {
	const [editing, setEditing] = useState(false);
	const [confirming, setConfirming] = useState(false);
	const trpc = useTRPC();
	const cache = useCrmCache();
	const remove = useMutation(
		trpc.incidents.delete.mutationOptions({
			onSuccess: async () => {
				await cache.vehicle(vehicleId);
				toast.success(t.vehicleSheet.incidentSupprime);
				setConfirming(false);
			},
			onError: (error) => toast.error(error.message),
		}),
	);

	if (editing) {
		return (
			<SimpleTableRow>
				<TableCell colSpan={5} className="p-0">
					<IncidentForm
						vehicleId={vehicleId}
						vehicleStatus={vehicleStatus}
						incident={incident}
						onDone={() => setEditing(false)}
					/>
				</TableCell>
			</SimpleTableRow>
		);
	}

	return (
		<>
			<SimpleTableRow>
				<TableCell className="truncate py-2 pr-4 pl-6 font-medium">
					{t.vehicleSheet.dommage}
				</TableCell>
				<TableCell className="truncate px-4 py-2 text-muted-foreground">
					{incident.description}
				</TableCell>
				<TableCell className="px-4 py-2 text-muted-foreground">
					{incident.damageAnnotations.length > 0
						? t.vehicleSheet.annotatedDamages(incident.damageAnnotations.length)
						: t.vehicleSheet.nonPrecise}
				</TableCell>
				<TableCell className="px-4 py-2 text-muted-foreground">
					{incident.responsibleParty}
				</TableCell>
				<TableCell className="py-1 pr-1 text-right">
					<div className="flex justify-end gap-1">
						<Button
							variant="ghost"
							size="icon-sm"
							onClick={() => setEditing(true)}
						>
							<Icon icon={Edit} />
							<span className="sr-only">
								{t.vehicleSheet.modifierCetIncident}
							</span>
						</Button>
						<Button
							variant="ghost"
							size="icon-sm"
							disabled={remove.isPending}
							onClick={() => setConfirming(true)}
						>
							<Icon icon={TrashCan} />
							<span className="sr-only">
								{t.vehicleSheet.supprimerCetIncident}
							</span>
						</Button>
					</div>
				</TableCell>
			</SimpleTableRow>
			<AlertDialog open={confirming} onOpenChange={setConfirming}>
				<AlertDialogContent>
					<AlertDialogHeader>
						<AlertDialogTitle>
							{t.vehicleSheet.supprimerCetIncident2}
						</AlertDialogTitle>
						<AlertDialogDescription>
							{t.vehicleSheet.cetteActionSupprimeraDefinitivementCetElement}
						</AlertDialogDescription>
					</AlertDialogHeader>
					<AlertDialogFooter>
						<AlertDialogCancel>{t.vehicleSheet.annuler}</AlertDialogCancel>
						<AlertDialogAction
							variant="destructive"
							onClick={() => remove.mutate({ id: incident.id })}
						>
							{t.vehicleSheet.supprimer}
						</AlertDialogAction>
					</AlertDialogFooter>
				</AlertDialogContent>
			</AlertDialog>
		</>
	);
}

function toDamageAnnotationDraft(
	annotation: PersistedDamageAnnotation,
): DamageAnnotationDraft {
	return {
		id: annotation.id,
		view: annotation.view as DamageView,
		type: annotation.type as DamageType,
		severity: annotation.severity as DamageSeverity,
		x: annotation.x,
		y: annotation.y,
		points: Array.isArray(annotation.points)
			? annotation.points.filter(isDamagePoint)
			: [],
		description: annotation.description ?? "",
	};
}

function isDamagePoint(value: unknown): value is DamagePoint {
	if (!value || typeof value !== "object") return false;
	const point = value as Record<string, unknown>;
	return (
		typeof point.x === "number" &&
		typeof point.y === "number" &&
		point.x >= 0 &&
		point.x <= 100 &&
		point.y >= 0 &&
		point.y <= 100
	);
}

function toApiDamageAnnotation(annotation: DamageAnnotationDraft) {
	return {
		view: annotation.view,
		type: annotation.type,
		severity: annotation.severity,
		x: annotation.x,
		y: annotation.y,
		points: annotation.points,
		description: annotation.description || null,
	};
}
