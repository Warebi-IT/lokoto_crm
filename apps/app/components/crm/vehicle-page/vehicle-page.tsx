"use client";

import Add from "@carbon/icons-react/es/Add";
import ArrowLeft from "@carbon/icons-react/es/ArrowLeft";
import WarningAlt from "@carbon/icons-react/es/WarningAlt";
import { Button } from "@crm/ui/components/button";
import { Icon } from "@crm/ui/components/icon";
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
import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { type ReactNode, useRef, useState } from "react";
import { AgentPanel } from "@/components/crm/agent-panel";
import { RecordActions } from "@/components/crm/record-sheet/record-actions";
import {
	VEHICLE_STATUS_OPTIONS,
	VehicleFinancing,
	VehicleIncidents,
	VehicleMaintenance,
	VehicleOverview,
	VehicleRentalHistory,
} from "@/components/crm/record-sheet/vehicle-sheet";
import { Timeline } from "@/components/crm/timeline/timeline";
import { LocalDay } from "@/components/local-date-time";
import { t } from "@/lib/i18n";
import { formatReported } from "@/lib/reported-money";
import { useTRPC } from "@/lib/trpc/client";
import type { RouterOutputs } from "@/lib/trpc/types";
import { usePermission } from "@/lib/use-permission";
import { useWorkspaceUrl } from "@/lib/use-workspace-url";
import { isAwaitingPhoto, VEHICLE_PHOTO_POLL_MS } from "@/lib/vehicle-photo";
import { vehicleStatusIcon, vehicleStatusTone } from "@/lib/vehicle-status";

type Vehicle = RouterOutputs["vehicles"]["byId"];

const PAPERS = [
	"insuranceExpiresAt",
	"technicalInspectionExpiresAt",
	"registrationExpiresAt",
	"roadTaxExpiresAt",
] as const;

const ALERT_DAYS = 30;
const DAY_MS = 86_400_000;

function paperState(
	value: string | null,
): "missing" | "expired" | "soon" | "ok" {
	if (!value) return "missing";
	const time = Date.parse(value);
	const now = Date.now();
	if (time < now) return "expired";
	if (time - now < ALERT_DAYS * DAY_MS) return "soon";
	return "ok";
}

export function insuranceExpired(vehicle: {
	insuranceExpiresAt: string | null;
}) {
	return paperState(vehicle.insuranceExpiresAt) === "expired";
}

export function VehiclePage({ vehicleId }: { vehicleId: string }) {
	const trpc = useTRPC();
	const workspaceUrl = useWorkspaceUrl();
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
	const [tab, setTab] = useState("overview");
	const detailsRef = useRef<HTMLDivElement>(null);

	const showTab = (next: string) => {
		setTab(next);
		detailsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
	};

	return (
		<div className="flex flex-col gap-6">
			<Link
				href={workspaceUrl("/vehicles")}
				className="inline-flex min-h-12 w-fit items-center gap-2 rounded-full font-medium outline-hidden focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-ring focus-visible:outline-offset-2"
			>
				<Icon icon={ArrowLeft} className="size-4" />
				{t.vehiclePage.touteLaFlotte}
			</Link>
			{query.error ? (
				<p className="rounded-xl bg-card p-6 text-muted-foreground">
					{t.vehiclePage.introuvable}
				</p>
			) : !vehicle ? (
				<div className="grid gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,3fr)]">
					<Skeleton className="h-72 rounded-xl" />
					<Skeleton className="h-72 rounded-xl" />
				</div>
			) : (
				<div className="grid items-start gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,3fr)]">
					<div className="flex min-w-0 flex-col gap-6">
						<VehicleHero vehicle={vehicle} />
						<div className="lg:hidden">
							<NextStepCard vehicle={vehicle} onShowTab={showTab} />
						</div>
						<VehicleFacts vehicle={vehicle} />
						<div ref={detailsRef} className="scroll-mt-8">
							<VehicleDetails
								vehicle={vehicle}
								tab={tab}
								onTabChange={setTab}
							/>
						</div>
					</div>
					<aside className="flex min-w-0 flex-col gap-6 lg:sticky lg:top-0">
						<div className="hidden lg:block">
							<NextStepCard vehicle={vehicle} onShowTab={showTab} />
						</div>
						<PapersCard vehicle={vehicle} onShowTab={showTab} />
					</aside>
				</div>
			)}
		</div>
	);
}

function statusLabel(status: string): string {
	return (
		VEHICLE_STATUS_OPTIONS.find((option) => option.value === status)?.label ??
		status
	);
}

function VehicleHero({ vehicle }: { vehicle: Vehicle }) {
	const name = `${vehicle.make} ${vehicle.model}`;
	const kind = vehicle.marketCategory
		? t.marketplace.categories[vehicle.marketCategory]
		: null;
	const blocked = insuranceExpired(vehicle);

	return (
		<section className="flex min-w-0 flex-col gap-4 overflow-hidden rounded-xl bg-panel p-6 text-panel-foreground md:flex-row md:items-center md:p-8">
			<div className="order-2 flex min-w-0 flex-1 flex-col gap-4 md:order-1">
				<div className="flex flex-col gap-2">
					<span className="flex flex-wrap gap-2">
						<StatusIndicator
							tone={vehicleStatusTone(vehicle.status)}
							icon={vehicleStatusIcon(vehicle.status)}
							label={statusLabel(vehicle.status)}
						/>
						{blocked ? (
							<StatusIndicator
								tone="error"
								icon={WarningAlt}
								label={t.vehiclePage.nonLouable}
							/>
						) : null}
					</span>
					<h1 className="wrap-break-word font-semibold text-display md:text-hero">
						{name}
					</h1>
					<p className="wrap-break-word text-base">
						{vehicle.plateNumber}
						{kind ? `, ${kind}` : ""}
						{vehicle.categoryName ? `, ${vehicle.categoryName}` : ""}
					</p>
					{vehicle.type === "CAR" && !vehicle.marketCategory ? (
						<span className="flex">
							<StatusIndicator
								tone="warning"
								icon={WarningAlt}
								label={t.vehicles.typeAPreciser}
							/>
						</span>
					) : null}
				</div>
				<div className="flex flex-wrap items-center gap-2">
					<RecordActions
						record={{ kind: "vehicle", id: vehicle.id }}
						name={name}
						consequence={t.vehicleSheet.sonHistoriqueDeLocationSesEntretiens}
					/>
				</div>
			</div>
			<div className="order-1 w-full max-w-80 self-center md:order-2 md:w-2/5">
				<VehicleImage
					vehicle={vehicle}
					name={name}
					size="bare"
					absent={vehicle.status === "STOLEN"}
					priority
					sizes="(min-width: 768px) 360px, 80vw"
				/>
			</div>
		</section>
	);
}

function VehicleFacts({ vehicle }: { vehicle: Vehicle }) {
	return (
		<section className="rounded-xl bg-card p-4 md:p-6">
			<dl className="grid grid-cols-2 gap-4 md:grid-cols-3">
				<div className="flex min-w-0 flex-col">
					<dt className="text-muted-foreground text-xs leading-4">
						{t.vehiclePage.tarif}
					</dt>
					<dd className="wrap-break-word font-numeric font-semibold text-base leading-6">
						{vehicle.effectiveDailyRateCents === null
							? "—"
							: formatReported(
									vehicle,
									vehicle.effectiveDailyRateCents,
									vehicle.effectiveCurrency,
								)}
					</dd>
				</div>
				<div className="flex min-w-0 flex-col">
					<dt className="text-muted-foreground text-xs leading-4">
						{t.vehiclePage.kilometrage}
					</dt>
					<dd className="font-numeric font-semibold text-base leading-6">
						{vehicle.mileage.toLocaleString("fr-FR")} km
					</dd>
				</div>
				<div className="flex min-w-0 flex-col">
					<dt className="text-muted-foreground text-xs leading-4">
						{t.vehiclePage.categorie}
					</dt>
					<dd className="wrap-break-word font-semibold text-base leading-6">
						{vehicle.categoryName ?? "—"}
					</dd>
				</div>
			</dl>
		</section>
	);
}

function NextStepCard({
	vehicle,
	onShowTab,
}: {
	vehicle: Vehicle;
	onShowTab: (tab: string) => void;
}) {
	const workspaceUrl = useWorkspaceUrl();
	const mayWrite = usePermission("vehicle.write");
	const blocked = insuranceExpired(vehicle);
	let title: string;
	let text: string;
	let action: ReactNode = null;

	if (vehicle.status === "STOLEN") {
		title = t.vehiclePage.vole;
		text = t.vehiclePage.horsServiceTexte;
	} else if (blocked) {
		title = t.vehiclePage.assuranceEchue;
		text = t.vehiclePage.assuranceEchueTexte;
		action = mayWrite ? (
			<Button
				variant="inverse"
				className="w-full"
				onClick={() => onShowTab("overview")}
			>
				{t.vehiclePage.mettreAJour}
			</Button>
		) : null;
	} else if (vehicle.status === "RENTED") {
		title = t.vehiclePage.enLocation;
		text = t.vehiclePage.enLocationTexte;
		action = (
			<Button
				variant="inverse"
				className="w-full"
				onClick={() => onShowTab("history")}
			>
				{t.vehiclePage.voirLesLocations}
			</Button>
		);
	} else if (vehicle.status === "MAINTENANCE") {
		title = t.vehiclePage.entretien;
		text = t.vehiclePage.entretienTexte;
		action = (
			<Button
				variant="inverse"
				className="w-full"
				onClick={() => onShowTab("maintenance")}
			>
				{t.vehiclePage.voirLEntretien}
			</Button>
		);
	} else if (vehicle.status === "OUT_OF_SERVICE") {
		title = t.vehiclePage.horsService;
		text = t.vehiclePage.horsServiceTexte;
	} else if (vehicle.status === "RESERVED") {
		title = t.vehiclePage.reserveTitre;
		text = t.vehiclePage.reserveTexte;
		action = (
			<Button
				variant="inverse"
				className="w-full"
				onClick={() => onShowTab("history")}
			>
				{t.vehiclePage.voirLesLocations}
			</Button>
		);
	} else {
		title = t.vehiclePage.disponible;
		text = t.vehiclePage.disponibleTexte;
		action = (
			<Button asChild variant="inverse" className="w-full">
				<Link
					href={workspaceUrl(
						`/rental-contracts?new=true&vehicule=${vehicle.id}`,
					)}
				>
					<Icon icon={Add} data-icon="inline-start" />
					{t.vehiclePage.reserver}
				</Link>
			</Button>
		);
	}

	return (
		<StrongCard>
			<StrongCardTag>{t.vehiclePage.prochaineEtape}</StrongCardTag>
			<StrongCardTitle className="md:text-2xl">{title}</StrongCardTitle>
			<StrongCardText>{text}</StrongCardText>
			{action ? <StrongCardActions>{action}</StrongCardActions> : null}
		</StrongCard>
	);
}

function PapersCard({
	vehicle,
	onShowTab,
}: {
	vehicle: Vehicle;
	onShowTab: (tab: string) => void;
}) {
	return (
		<section
			aria-labelledby="papers-title"
			className="flex min-w-0 flex-col gap-4 rounded-xl bg-card p-4 md:p-6"
		>
			<h2 id="papers-title" className="font-semibold text-xl leading-8">
				{t.vehiclePage.papiers}
			</h2>
			<ul className="flex flex-col">
				{PAPERS.map((field) => {
					const value = vehicle[field];
					const state = paperState(value);
					return (
						<li key={field} className="border-border border-t first:border-t-0">
							<button
								type="button"
								onClick={() => onShowTab("overview")}
								className="flex w-full min-w-0 flex-wrap items-center justify-between gap-x-4 gap-y-1 rounded-lg py-2 text-left outline-hidden focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-ring focus-visible:outline-offset-2"
							>
								<span className="text-muted-foreground">
									{t.fleet.echeance[field]}
								</span>
								{value === null ? (
									<span className="text-muted-foreground">
										{t.vehiclePage.nonRenseigne}
									</span>
								) : state === "ok" ? (
									<span className="font-numeric font-semibold">
										<LocalDay date={value} />
									</span>
								) : (
									<StatusIndicator
										tone={state === "expired" ? "error" : "warning"}
										label={
											<>
												{state === "expired"
													? t.vehiclePage.echueLe
													: t.vehiclePage.expireLe}{" "}
												<LocalDay date={value} />
											</>
										}
									/>
								)}
							</button>
						</li>
					);
				})}
			</ul>
		</section>
	);
}

function VehicleDetails({
	vehicle,
	tab,
	onTabChange,
}: {
	vehicle: Vehicle;
	tab: string;
	onTabChange: (tab: string) => void;
}) {
	const seesRevenue = usePermission("revenue.view");
	const mayWrite = usePermission("vehicle.write");
	const [opened, setOpened] = useState(() => new Set([tab]));
	if (!opened.has(tab)) setOpened(new Set([...opened, tab]));

	const sections: {
		value: string;
		label: string;
		content: ReactNode;
		keepMounted?: boolean;
		hidden?: boolean;
	}[] = [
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
			hidden: !(mayWrite && seesRevenue),
		},
		{
			value: "incidents",
			label: t.vehicleSheet.incidents,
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
	];
	const visible = sections.filter((section) => !section.hidden);

	return (
		<section
			aria-labelledby="vehicle-details"
			className="flex min-w-0 flex-col gap-4 rounded-xl bg-card p-4 md:p-6"
		>
			<h2 id="vehicle-details" className="font-semibold text-xl leading-8">
				{t.vehiclePage.details}
			</h2>
			<Tabs value={tab} onValueChange={onTabChange} className="min-w-0">
				<div className="-mx-4 overflow-x-auto px-4 md:mx-0 md:overflow-visible md:px-0">
					<TabsList variant="wrap">
						{visible.map((section) => (
							<TabsTrigger key={section.value} value={section.value}>
								{section.label}
							</TabsTrigger>
						))}
					</TabsList>
				</div>
				{visible.map((section) => (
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
