"use client";

import Add from "@carbon/icons-react/es/Add";
import { Button } from "@crm/ui/components/button";
import { DatePicker } from "@crm/ui/components/date-picker";
import { Field, FieldGroup, FieldLabel } from "@crm/ui/components/field";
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
import { parseAmount } from "@crm/ui/lib/format";
import { useMutation, useQuery } from "@tanstack/react-query";
import { parseAsBoolean, useQueryState } from "nuqs";
import { type ComponentProps, Suspense, useId, useState } from "react";
import { toast } from "sonner";
import { contactName } from "@/components/crm/contact-name";
import { useOpenRecord } from "@/components/crm/record-sheet/record-stack";
import { t } from "@/lib/i18n";
import { useCrmCache } from "@/lib/trpc/cache";
import { useTRPC } from "@/lib/trpc/client";
import { usePermission } from "@/lib/use-permission";

const UNSET = "";

type MileageRuleForm = { id: string; kilometers: string; pricePerKm: string };

function AddButton(props: ComponentProps<typeof Button>) {
	return (
		<Button {...props}>
			<Icon icon={Add} data-icon="inline-start" />
			{t.rentalContracts.nouveauContratDeLocation}
		</Button>
	);
}

export function CreateRentalContractSheet() {
	return (
		<Suspense fallback={<AddButton disabled />}>
			<CreateRentalContractForm />
		</Suspense>
	);
}

function CreateRentalContractForm() {
	const openRecord = useOpenRecord();
	const trpc = useTRPC();
	const cache = useCrmCache();

	const [open, setOpen] = useQueryState(
		"new",
		parseAsBoolean.withDefault(false),
	);
	const [vehicleId, setVehicleId] = useState(UNSET);
	const [contactId, setContactId] = useState(UNSET);
	const [ownerId, setOwnerId] = useState(UNSET);
	const [startDate, setStartDate] = useState("");
	const [endDate, setEndDate] = useState("");
	const [pickupTime, setPickupTime] = useState("09:00");
	const [returnTime, setReturnTime] = useState("18:00");
	const [pricePerDay, setPricePerDay] = useState("");
	const [depositAmount, setDepositAmount] = useState("");
	const [mileageIncludedPerDay, setMileageIncludedPerDay] = useState("");
	const [mileageRules, setMileageRules] = useState<MileageRuleForm[]>([]);
	const newMileageRule = () => ({
		id: crypto.randomUUID(),
		kilometers: "",
		pricePerKm: "",
	});

	const pricePerDayId = useId();
	const depositId = useId();

	const users = useQuery(trpc.users.list.queryOptions());
	const me = useQuery(trpc.users.me.queryOptions());
	const contacts = useQuery(trpc.contacts.options.queryOptions({ q: "" }));
	const renter = contacts.data?.find((contact) => contact.id === contactId);
	const dateRangeValid =
		startDate !== "" && endDate !== "" && endDate > startDate;
	const availability = useQuery({
		...trpc.vehicles.availability.queryOptions({ startDate, endDate }),
		enabled: dateRangeValid,
	});
	const availableVehicles = dateRangeValid
		? (availability.data?.rows ?? [])
		: [];

	const maySetTariff = usePermission("tariff.write");
	const chosen = availableVehicles.find((vehicle) => vehicle.id === vehicleId);
	const imposedPrice =
		chosen?.dailyRateCents == null ? "" : String(chosen.dailyRateCents / 100);
	const priceInput = maySetTariff ? pricePerDay : imposedPrice;

	const chooseVehicle = (id: string) => {
		setVehicleId(id);
		const vehicle = availableVehicles.find((row) => row.id === id);
		if (!vehicle) return;
		if (vehicle.dailyRateCents !== null) {
			setPricePerDay(String(vehicle.dailyRateCents / 100));
		}
		if (vehicle.depositAmountCents !== null) {
			setDepositAmount(String(vehicle.depositAmountCents / 100));
		}
		if (maySetTariff) {
			setMileageIncludedPerDay(vehicle.mileageIncludedPerDay?.toString() ?? "");
		}
	};

	const resolvedOwner = ownerId || me.data?.id || UNSET;

	const create = useMutation(
		trpc.rentalContracts.create.mutationOptions({
			onSuccess: async (contract) => {
				await cache.rentalContract(contract.id);
				toast.success(t.rentalContracts.contratDeLocationCree);
				await setOpen(null);
				setVehicleId(UNSET);
				setContactId(UNSET);
				setStartDate("");
				setEndDate("");
				setPickupTime("09:00");
				setReturnTime("18:00");
				setPricePerDay("");
				setDepositAmount("");
				setMileageIncludedPerDay("");
				setMileageRules([]);
				openRecord({ kind: "rentalContract", id: contract.id });
			},
			onError: (error) => toast.error(error.message),
		}),
	);

	const ready =
		vehicleId !== UNSET &&
		contactId !== UNSET &&
		resolvedOwner !== UNSET &&
		startDate !== "" &&
		endDate !== "" &&
		pickupTime !== "" &&
		returnTime !== "" &&
		priceInput.trim() !== "" &&
		depositAmount.trim() !== "";

	return (
		<Sheet open={open} onOpenChange={(next) => setOpen(next || null)}>
			<SheetTrigger asChild>
				<AddButton />
			</SheetTrigger>
			<SheetContent side="right">
				<SheetHeader>
					<SheetTitle>{t.rentalContracts.nouveauContratDeLocation}</SheetTitle>
					<SheetDescription>
						{t.rentalContracts.reservezUnVehiculePourUnClient}
					</SheetDescription>
				</SheetHeader>

				<form
					id="create-rental-contract"
					className="flex-1 overflow-y-auto px-4"
					onSubmit={(event) => {
						event.preventDefault();
						const price = parseAmount(priceInput);
						const deposit = parseAmount(depositAmount);
						if (!Number.isFinite(price) || price < 0) {
							toast.error(t.rentalContracts.lePrixParJourDoitEtre);
							return;
						}
						if (!Number.isFinite(deposit) || deposit < 0) {
							toast.error(t.rentalContracts.laCautionDoitEtreUnNombre);
							return;
						}
						const included = mileageIncludedPerDay
							? Number.parseInt(mileageIncludedPerDay, 10)
							: null;
						if (
							included !== null &&
							(!Number.isInteger(included) || included < 0)
						) {
							toast.error(t.rentalContracts.leForfaitKilometriqueDoitEtreUn);
							return;
						}
						const parsedRules = mileageRules.map((rule) => ({
							kilometers: rule.kilometers.trim()
								? Number.parseInt(rule.kilometers, 10)
								: null,
							pricePerKm: parseAmount(rule.pricePerKm),
						}));
						if (
							parsedRules.some(
								(rule) =>
									(rule.kilometers !== null &&
										(!Number.isInteger(rule.kilometers) ||
											rule.kilometers <= 0)) ||
									!Number.isFinite(rule.pricePerKm) ||
									rule.pricePerKm < 0,
							)
						) {
							toast.error(t.rentalContracts.verifiezLesTranchesKilometriques);
							return;
						}
						if (
							parsedRules.length > 0 &&
							parsedRules[parsedRules.length - 1]?.kilometers !== null
						) {
							toast.error(t.rentalContracts.laDerniereTrancheDoitEtreSans);
							return;
						}
						create.mutate({
							vehicleId,
							contactId,
							ownerId: resolvedOwner,
							startDate,
							endDate,
							pickupTime,
							returnTime,
							pricePerDayCents: Math.round(price * 100),
							currency: chosen?.currency,
							depositAmountCents: Math.round(deposit * 100),
							mileageIncludedPerDay: included,
							mileagePricingRules: parsedRules.map((rule) => ({
								kilometers: rule.kilometers,
								pricePerKmCents: Math.round(rule.pricePerKm * 100),
							})),
						});
					}}
				>
					<FieldGroup>
						<Field>
							<FieldLabel htmlFor="create-contract-vehicle">
								{t.rentalContracts.vehicule}
							</FieldLabel>
							<Select
								value={vehicleId}
								onValueChange={chooseVehicle}
								disabled={!dateRangeValid || availability.isPending}
							>
								<SelectTrigger id="create-contract-vehicle">
									<SelectValue
										placeholder={
											!dateRangeValid
												? t.rentalContracts.choisissezDAbordLesDates
												: availability.isPending
													? t.rentalContracts.rechercheDesDisponibilites
													: t.rentalContracts.choisirUnVehiculeDisponible
										}
									/>
								</SelectTrigger>
								<SelectContent>
									{availableVehicles.map((vehicle) => (
										<SelectItem key={vehicle.id} value={vehicle.id}>
											{vehicle.make} {vehicle.model} · {vehicle.plateNumber}
										</SelectItem>
									))}
								</SelectContent>
							</Select>
							{dateRangeValid && !availability.isPending ? (
								<p className="text-muted-foreground text-xs">
									{availableVehicles.length === 0
										? t.rentalContracts.aucunVehiculeNEstDisponibleA
										: t.rentalContracts.availableForPeriod(
												availableVehicles.length,
											)}
								</p>
							) : null}
						</Field>

						<Field>
							<FieldLabel htmlFor="create-contract-contact">
								{t.rentalContracts.client}
							</FieldLabel>
							<Select value={contactId} onValueChange={setContactId}>
								<SelectTrigger id="create-contract-contact">
									<SelectValue
										placeholder={t.rentalContracts.choisirUnClient}
									/>
								</SelectTrigger>
								<SelectContent>
									{(contacts.data ?? []).map((contact) => (
										<SelectItem key={contact.id} value={contact.id}>
											{contactName(contact)}
										</SelectItem>
									))}
								</SelectContent>
							</Select>
							{renter?.status === "SUSPENDED" ? (
								<p className="text-destructive text-xs">
									{t.clients.suspenduReservation}
								</p>
							) : renter && renter.verification !== "VERIFIED" ? (
								<p className="text-muted-foreground text-xs">
									{t.clients.aVerifierAvantDepart}
								</p>
							) : null}
						</Field>

						<Field>
							<FieldLabel htmlFor="create-contract-owner">
								{t.rentalContracts.vendeur}
							</FieldLabel>
							<Select value={resolvedOwner} onValueChange={setOwnerId}>
								<SelectTrigger id="create-contract-owner">
									<SelectValue
										placeholder={t.rentalContracts.choisirUnVendeur}
									/>
								</SelectTrigger>
								<SelectContent>
									{(users.data ?? []).map((user) => (
										<SelectItem key={user.id} value={user.id}>
											{user.name}
										</SelectItem>
									))}
								</SelectContent>
							</Select>
						</Field>

						<Field>
							<FieldLabel htmlFor="create-contract-start">
								{t.rentalContracts.dateDeDepart}
							</FieldLabel>
							<DatePicker
								id="create-contract-start"
								size="lg"
								value={startDate}
								onChange={(value) => {
									setStartDate(value);
									setVehicleId(UNSET);
								}}
								placeholder={t.rentalContracts.dateDeDepart}
							/>
						</Field>

						<Field>
							<FieldLabel htmlFor="create-contract-pickup-time">
								{t.rentalContracts.heureDeDepart}
							</FieldLabel>
							<Input
								id="create-contract-pickup-time"
								type="time"
								value={pickupTime}
								onChange={(event) => setPickupTime(event.target.value)}
							/>
						</Field>

						<Field>
							<FieldLabel htmlFor="create-contract-return-time">
								{t.rentalContracts.heureDeRetour}
							</FieldLabel>
							<Input
								id="create-contract-return-time"
								type="time"
								value={returnTime}
								onChange={(event) => setReturnTime(event.target.value)}
							/>
						</Field>

						<Field>
							<FieldLabel htmlFor="create-contract-end">
								{t.rentalContracts.dateDeRetour}
							</FieldLabel>
							<DatePicker
								id="create-contract-end"
								size="lg"
								value={endDate}
								onChange={(value) => {
									setEndDate(value);
									setVehicleId(UNSET);
								}}
								placeholder={t.rentalContracts.dateDeRetour}
							/>
						</Field>

						<Field>
							<FieldLabel htmlFor={pricePerDayId}>
								{t.rentalContracts.prixParJour}
							</FieldLabel>
							<Input
								id={pricePerDayId}
								value={priceInput}
								disabled={!maySetTariff}
								onChange={(event) => setPricePerDay(event.target.value)}
								placeholder="45 000"
								inputMode="decimal"
								autoComplete="off"
							/>
						</Field>

						<Field>
							<FieldLabel htmlFor={depositId}>
								{t.rentalContracts.caution}
							</FieldLabel>
							<Input
								id={depositId}
								value={depositAmount}
								onChange={(event) => setDepositAmount(event.target.value)}
								placeholder="100 000"
								inputMode="decimal"
								autoComplete="off"
							/>
						</Field>

						{maySetTariff ? (
							<>
								<Field>
									<FieldLabel htmlFor="create-contract-mileage-included">
										{t.rentalContracts.kilometresInclusParJour}
									</FieldLabel>
									<Input
										id="create-contract-mileage-included"
										value={mileageIncludedPerDay}
										onChange={(event) =>
											setMileageIncludedPerDay(event.target.value)
										}
										placeholder="100"
										inputMode="numeric"
									/>
								</Field>

								<FieldGroup>
									<div className="flex items-center justify-between">
										<FieldLabel>
											{
												t.rentalContracts
													.tarificationDesKilometresSupplementaires
											}
										</FieldLabel>
										<Button
											type="button"
											variant="outline"
											size="sm"
											onClick={() =>
												setMileageRules((current) => [
													...current,
													newMileageRule(),
												])
											}
										>
											{t.rentalContracts.ajouterUneTranche}
										</Button>
									</div>
									{mileageRules.map((rule, index) => (
										<div className="flex items-end gap-2" key={rule.id}>
											<Field className="flex-1">
												<FieldLabel>
													{t.rentalContracts.kmDansLaTranche}
												</FieldLabel>
												<Input
													value={rule.kilometers}
													onChange={(event) =>
														setMileageRules((current) =>
															current.map((item, itemIndex) =>
																itemIndex === index
																	? { ...item, kilometers: event.target.value }
																	: item,
															),
														)
													}
													placeholder={
														index === mileageRules.length - 1
															? t.rentalContracts.illimite
															: "100"
													}
													inputMode="numeric"
												/>
											</Field>
											<Field className="flex-1">
												<FieldLabel>{t.rentalContracts.prixKm}</FieldLabel>
												<Input
													value={rule.pricePerKm}
													onChange={(event) =>
														setMileageRules((current) =>
															current.map((item, itemIndex) =>
																itemIndex === index
																	? { ...item, pricePerKm: event.target.value }
																	: item,
															),
														)
													}
													placeholder="200"
													inputMode="decimal"
												/>
											</Field>
											<Button
												type="button"
												variant="ghost"
												size="sm"
												onClick={() =>
													setMileageRules((current) =>
														current.filter(
															(_, itemIndex) => itemIndex !== index,
														),
													)
												}
											>
												{t.rentalContracts.supprimer}
											</Button>
										</div>
									))}
								</FieldGroup>
							</>
						) : null}
					</FieldGroup>
				</form>

				<SheetFooter>
					<Button
						type="submit"
						form="create-rental-contract"
						disabled={create.isPending || !ready}
					>
						{create.isPending ? <Spinner /> : null}
						{t.rentalContracts.creerLeContrat}
					</Button>
					<SheetClose asChild>
						<Button variant="outline">{t.rentalContracts.annuler}</Button>
					</SheetClose>
				</SheetFooter>
			</SheetContent>
		</Sheet>
	);
}
