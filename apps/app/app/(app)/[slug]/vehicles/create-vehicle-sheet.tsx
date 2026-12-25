"use client";

import Add from "@carbon/icons-react/es/Add";
import { Button } from "@crm/ui/components/button";
import { ChoiceCard, ChoiceCards } from "@crm/ui/components/choice-cards";
import {
	Field,
	FieldDescription,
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
import {
	Sheet,
	SheetClose,
	SheetContent,
	SheetDescription,
	SheetFooter,
	SheetHeader,
	SheetTitle,
	SheetTrigger,
} from "@crm/ui/components/sheet";
import { Spinner } from "@crm/ui/components/spinner";
import {
	VehicleIllustration,
	vehicleDrawing,
} from "@crm/ui/components/vehicle-illustration";
import { parseAmount } from "@crm/ui/lib/format";
import { useMutation, useQuery } from "@tanstack/react-query";
import { parseAsBoolean, useQueryState } from "nuqs";
import { type ComponentProps, Suspense, useId, useState } from "react";
import { toast } from "sonner";
import { useOpenRecord } from "@/components/crm/record-sheet/record-stack";
import { t } from "@/lib/i18n";
import { useCrmCache } from "@/lib/trpc/cache";
import { useTRPC } from "@/lib/trpc/client";
import { usePermission } from "@/lib/use-permission";

const NO_CATEGORY = "__none";

const CAR_KINDS = ["CITY_CAR", "SEDAN", "SUV", "PICKUP"] as const;
type CarKind = (typeof CAR_KINDS)[number];

const TYPE_OPTIONS = [
	{ value: "CAR", label: t.vehicles.voiture },
	{ value: "MOTORCYCLE", label: t.vehicles.moto },
	{ value: "SCOOTER", label: t.vehicles.scooter },
	{ value: "TRUCK", label: t.vehicles.camion },
	{ value: "MINIBUS", label: t.vehicles.minibus },
];

const FUEL_OPTIONS = [
	{ value: "DIESEL", label: t.vehicles.diesel },
	{ value: "GASOLINE", label: t.vehicles.essence },
	{ value: "ELECTRIC", label: t.vehicles.electrique },
];

function AddButton(props: ComponentProps<typeof Button>) {
	return (
		<Button variant="ink" {...props}>
			<Icon icon={Add} data-icon="inline-start" />
			{t.vehiclePage.ajouter}
		</Button>
	);
}

export function CreateVehicleSheet() {
	const mayWrite = usePermission("vehicle.write");
	if (!mayWrite) return null;

	return (
		<Suspense fallback={<AddButton disabled />}>
			<CreateVehicleForm />
		</Suspense>
	);
}

function CreateVehicleForm() {
	const openRecord = useOpenRecord();
	const trpc = useTRPC();
	const cache = useCrmCache();

	const [open, setOpen] = useQueryState(
		"new",
		parseAsBoolean.withDefault(false),
	);
	const [type, setType] = useState("CAR");
	const [carKind, setCarKind] = useState<CarKind | null>(null);
	const [fuelType, setFuelType] = useState("GASOLINE");
	const [seats, setSeats] = useState("");
	const [year, setYear] = useState("");
	const [make, setMake] = useState("");
	const [model, setModel] = useState("");
	const [catalogId, setCatalogId] = useState<string | null>(null);
	const [resetKey, setResetKey] = useState(0);
	const [plateNumber, setPlateNumber] = useState("");
	const [dailyRate, setDailyRate] = useState("");
	const [categoryId, setCategoryId] = useState(NO_CATEGORY);
	const categories = useQuery(trpc.vehicleCategories.list.queryOptions());

	const seatsId = useId();
	const carKindId = useId();
	const yearId = useId();
	const plateId = useId();
	const rateId = useId();

	const makeCatalog = useQuery(trpc.vehicles.makes.queryOptions());
	const modelCatalog = useQuery({
		...trpc.vehicles.catalog.queryOptions({ q: "", make }),
		enabled: make.trim().length > 0,
	});

	const makeOptions = makeCatalog.data ?? [];
	const modelOptions = modelCatalog.data ?? [];

	const create = useMutation(
		trpc.vehicles.create.mutationOptions({
			onSuccess: async (vehicle) => {
				await cache.vehicle(vehicle.id);
				toast.success(t.vehicles.added(vehicle.plateNumber));
				await setOpen(null);
				setMake("");
				setModel("");
				setCatalogId(null);
				setResetKey((current) => current + 1);
				setYear("");
				setSeats("");
				setPlateNumber("");
				setDailyRate("");
				setCategoryId(NO_CATEGORY);
				setCarKind(null);
				openRecord({ kind: "vehicle", id: vehicle.id });
			},
			onError: (error) => toast.error(error.message),
		}),
	);

	const parsedSeats = Number.parseInt(seats, 10);
	const parsedYear = Number.parseInt(year, 10);

	const ready =
		make.trim() !== "" &&
		model.trim() !== "" &&
		plateNumber.trim() !== "" &&
		Number.isFinite(parsedSeats) &&
		parsedSeats > 0 &&
		(type !== "CAR" || carKind !== null);

	return (
		<Sheet open={open} onOpenChange={(next) => setOpen(next || null)}>
			<SheetTrigger asChild>
				<AddButton />
			</SheetTrigger>
			<SheetContent side="right" size="2xl">
				<SheetHeader>
					<SheetTitle size="lg">{t.vehicles.nouveauVehicule}</SheetTitle>
					<SheetDescription>
						{t.vehicles.renseignezLesInformationsDuVehiculePour}
					</SheetDescription>
				</SheetHeader>

				<form
					id="create-vehicle"
					className="flex-1 overflow-y-auto px-4"
					onSubmit={(event) => {
						event.preventDefault();
						const parsedRate = parseAmount(dailyRate);
						create.mutate({
							type: type as never,
							marketCategory: type === "CAR" ? carKind : null,
							fuelType: fuelType as never,
							seats: parsedSeats,
							vehicleCatalogId: catalogId ?? undefined,
							make,
							model,
							year: Number.isFinite(parsedYear) ? parsedYear : null,
							plateNumber,
							categoryId: categoryId === NO_CATEGORY ? null : categoryId,
							dailyRateCents: Number.isFinite(parsedRate)
								? Math.round(parsedRate * 100)
								: null,
						});
					}}
				>
					<FieldGroup>
						<Field>
							<FieldLabel htmlFor="create-vehicle-type">
								{t.vehicles.type}
							</FieldLabel>
							<FieldDescription>
								{t.vehicles.determineLaCategorieDuVehicule}
							</FieldDescription>
							<Select value={type} onValueChange={setType}>
								<SelectTrigger id="create-vehicle-type">
									<SelectValue />
								</SelectTrigger>
								<SelectContent>
									{TYPE_OPTIONS.map((option) => (
										<SelectItem key={option.value} value={option.value}>
											{option.label}
										</SelectItem>
									))}
								</SelectContent>
							</Select>
						</Field>

						{type === "CAR" ? (
							<Field>
								<FieldLabel id={carKindId}>
									{t.vehicles.typeDeVoiture}
								</FieldLabel>
								<FieldDescription>
									{t.vehicles.typeDeVoitureAide}
								</FieldDescription>
								<ChoiceCards
									aria-labelledby={carKindId}
									value={carKind ?? ""}
									onValueChange={(next) => setCarKind(next as CarKind)}
									className="grid-cols-2 sm:grid-cols-4"
								>
									{CAR_KINDS.map((kind) => (
										<ChoiceCard
											key={kind}
											value={kind}
											title={t.marketplace.categories[kind]}
											media={
												<VehicleIllustration
													drawing={vehicleDrawing(kind, "CAR")}
													className="max-w-32"
												/>
											}
										/>
									))}
								</ChoiceCards>
							</Field>
						) : null}

						<Field>
							<FieldLabel htmlFor="create-vehicle-fuel">
								{t.vehicles.carburant}
							</FieldLabel>
							<FieldDescription>
								{t.vehicles.indiquezLEnergieUtiliseeParLe}
							</FieldDescription>
							<Select value={fuelType} onValueChange={setFuelType}>
								<SelectTrigger id="create-vehicle-fuel">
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

						<Field>
							<FieldLabel htmlFor={seatsId}>
								{t.vehicles.nombreDeSieges}
							</FieldLabel>
							<FieldDescription>
								{t.vehicles.nombreDePersonnesPouvantEtreTransportees}
							</FieldDescription>
							<Input
								id={seatsId}
								value={seats}
								onChange={(event) => setSeats(event.target.value)}
								placeholder="5"
								inputMode="numeric"
								autoComplete="off"
								required
							/>
						</Field>

						<CatalogSelect
							key={`make-${resetKey}`}
							label={t.vehicles.marque}
							description={t.vehicles.choisissezUneMarqueOuAutrePour}
							placeholder="Toyota"
							value={make}
							options={makeOptions.map((option) => ({
								key: option,
								label: option,
							}))}
							onValueChange={(next) => {
								setMake(next);
								setModel("");
								setCatalogId(null);
							}}
							onSelect={(next) => {
								setMake(next);
								setModel("");
								setCatalogId(null);
							}}
						/>

						<CatalogSelect
							key={`model-${make}-${resetKey}`}
							label={t.vehicles.modele}
							description={t.vehicles.leModeleEstFiltreSelonLa}
							placeholder="Corolla"
							value={model}
							disabled={make.trim() === ""}
							options={modelOptions.map((option) => ({
								key: option.id,
								label: option.model,
							}))}
							onValueChange={(next) => {
								setModel(next);
								setCatalogId(null);
							}}
							onSelect={(id) => {
								const picked = modelOptions.find((option) => option.id === id);
								if (!picked) return;
								setModel(picked.model);
								setCatalogId(picked.id);
							}}
						/>

						<Field>
							<FieldLabel htmlFor={yearId}>{t.vehicles.annee}</FieldLabel>
							<FieldDescription>
								{t.vehicles.anneeDePremiereMiseEnCirculation}
							</FieldDescription>
							<Input
								id={yearId}
								value={year}
								onChange={(event) => setYear(event.target.value)}
								placeholder="2020"
								inputMode="numeric"
								autoComplete="off"
							/>
						</Field>

						<Field>
							<FieldLabel htmlFor={plateId}>
								{t.vehicles.immatriculation}
							</FieldLabel>
							<FieldDescription>
								{t.vehicles.identifiantUniqueUtiliseDansLesContrats}
							</FieldDescription>
							<Input
								id={plateId}
								value={plateNumber}
								onChange={(event) => setPlateNumber(event.target.value)}
								placeholder="DK-1234-AA"
								autoComplete="off"
								required
							/>
						</Field>

						<Field>
							<FieldLabel htmlFor="create-vehicle-category">
								{t.fleet.categorie}
							</FieldLabel>
							<Select value={categoryId} onValueChange={setCategoryId}>
								<SelectTrigger id="create-vehicle-category">
									<SelectValue />
								</SelectTrigger>
								<SelectContent>
									<SelectItem value={NO_CATEGORY}>
										{t.fleet.sansCategorie}
									</SelectItem>
									{(categories.data ?? []).map((category) => (
										<SelectItem key={category.id} value={category.id}>
											{category.name}
										</SelectItem>
									))}
								</SelectContent>
							</Select>
							<FieldDescription>{t.fleet.tarifLaisseVide}</FieldDescription>
						</Field>

						<Field>
							<FieldLabel htmlFor={rateId}>
								{t.vehicles.tarifJournalier}
							</FieldLabel>
							<FieldDescription>
								{t.vehicles.prixDeLocationParJourDans}
							</FieldDescription>
							<Input
								id={rateId}
								value={dailyRate}
								onChange={(event) => setDailyRate(event.target.value)}
								placeholder="45"
								inputMode="decimal"
								autoComplete="off"
							/>
						</Field>
					</FieldGroup>
				</form>

				<SheetFooter>
					<Button
						type="submit"
						form="create-vehicle"
						disabled={create.isPending || !ready}
					>
						{create.isPending ? <Spinner /> : null}
						{t.vehicles.ajouterLeVehicule}
					</Button>
					<SheetClose asChild>
						<Button variant="outline">{t.vehicles.annuler}</Button>
					</SheetClose>
				</SheetFooter>
			</SheetContent>
		</Sheet>
	);
}

const OTHER_OPTION = "__other";

function CatalogSelect({
	label,
	description,
	placeholder,
	value,
	options,
	disabled,
	onValueChange,
	onSelect,
}: {
	label: string;
	description: string;
	placeholder: string;
	value: string;
	options: { key: string; label: string }[];
	disabled?: boolean;
	onValueChange: (value: string) => void;
	onSelect: (key: string) => void;
}) {
	const id = useId();
	const [other, setOther] = useState(false);
	const picked = options.find((option) => option.label === value);
	const selected = other ? OTHER_OPTION : (picked?.key ?? "");

	return (
		<Field>
			<FieldLabel htmlFor={id}>{label}</FieldLabel>
			<FieldDescription>{description}</FieldDescription>
			<Select
				value={selected}
				disabled={disabled}
				onValueChange={(next) => {
					if (next === OTHER_OPTION) {
						setOther(true);
						onValueChange("");
						return;
					}
					setOther(false);
					onSelect(next);
				}}
			>
				<SelectTrigger id={id}>
					<SelectValue placeholder={placeholder} />
				</SelectTrigger>
				<SelectContent>
					{options.map((option) => (
						<SelectItem key={option.key} value={option.key}>
							{option.label}
						</SelectItem>
					))}
					<SelectItem value={OTHER_OPTION}>{t.vehicles.autre}</SelectItem>
				</SelectContent>
			</Select>
			{other ? (
				<Input
					value={value}
					onChange={(event) => onValueChange(event.target.value)}
					placeholder={placeholder}
					autoComplete="off"
					required
				/>
			) : null}
		</Field>
	);
}
