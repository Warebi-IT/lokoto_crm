"use client";

import Add from "@carbon/icons-react/es/Add";
import { Button } from "@crm/ui/components/button";
import { Field, FieldGroup, FieldLabel } from "@crm/ui/components/field";
import { Icon } from "@crm/ui/components/icon";
import { Input } from "@crm/ui/components/input";
import {
	Sheet,
	SheetClose,
	SheetContent,
	SheetFooter,
	SheetHeader,
	SheetTitle,
} from "@crm/ui/components/sheet";
import { Spinner } from "@crm/ui/components/spinner";
import { Textarea } from "@crm/ui/components/textarea";
import { parseAmount } from "@crm/ui/lib/format";
import { useMutation } from "@tanstack/react-query";
import { useId, useState } from "react";
import { toast } from "sonner";
import { t } from "@/lib/i18n";
import { useCrmCache } from "@/lib/trpc/cache";
import { useTRPC } from "@/lib/trpc/client";
import type { RouterOutputs } from "@/lib/trpc/types";
import { usePermission } from "@/lib/use-permission";

export type Category = RouterOutputs["vehicleCategories"]["list"][number];

const amountText = (cents: number | undefined) =>
	cents === undefined ? "" : String(cents / 100);

export function CreateCategory() {
	const mayEdit = usePermission("tariff.write");
	const [open, setOpen] = useState(false);
	if (!mayEdit) return null;

	return (
		<>
			<Button onClick={() => setOpen(true)}>
				<Icon icon={Add} data-icon="inline-start" />
				{t.fleet.nouvelleCategorie}
			</Button>
			{open ? <CategorySheet open onOpenChange={setOpen} /> : null}
		</>
	);
}

export function CategorySheet({
	category,
	open,
	onOpenChange,
}: {
	category?: Category;
	open: boolean;
	onOpenChange: (open: boolean) => void;
}) {
	const trpc = useTRPC();
	const cache = useCrmCache();
	const formId = useId();
	const id = useId();

	const [name, setName] = useState(category?.name ?? "");
	const [description, setDescription] = useState(category?.description ?? "");
	const [rate, setRate] = useState(amountText(category?.dailyRateCents));
	const [deposit, setDeposit] = useState(
		amountText(category?.depositAmountCents),
	);
	const [supplement, setSupplement] = useState(
		amountText(category?.driverDailySupplementCents),
	);
	const [mileage, setMileage] = useState(
		category?.mileageIncludedPerDay?.toString() ?? "",
	);

	const done = async (message: string) => {
		await cache.vehicle();
		toast.success(message);
		onOpenChange(false);
	};
	const create = useMutation(
		trpc.vehicleCategories.create.mutationOptions({
			onSuccess: () => done(t.fleet.categorieCreee),
			onError: (error) => toast.error(error.message),
		}),
	);
	const update = useMutation(
		trpc.vehicleCategories.update.mutationOptions({
			onSuccess: () => done(t.fleet.categorieModifiee),
			onError: (error) => toast.error(error.message),
		}),
	);
	const pending = create.isPending || update.isPending;

	const submit = () => {
		const dailyRate = parseAmount(rate);
		const depositAmount = deposit.trim() ? parseAmount(deposit) : 0;
		const driver = supplement.trim() ? parseAmount(supplement) : 0;
		const included = mileage.trim() ? Number(mileage) : null;

		if (!Number.isFinite(dailyRate) || dailyRate <= 0) {
			toast.error(t.fleet.leTarifDoitEtrePositif);
			return;
		}
		if (
			!Number.isFinite(depositAmount) ||
			depositAmount < 0 ||
			!Number.isFinite(driver) ||
			driver < 0 ||
			(included !== null && (!Number.isInteger(included) || included < 0))
		) {
			toast.error(t.fleet.lesMontantsDoiventEtrePositifs);
			return;
		}

		const data = {
			name,
			description: description || null,
			dailyRateCents: Math.round(dailyRate * 100),
			depositAmountCents: Math.round(depositAmount * 100),
			driverDailySupplementCents: Math.round(driver * 100),
			mileageIncludedPerDay: included,
		};

		if (category) update.mutate({ id: category.id, data });
		else create.mutate(data);
	};

	return (
		<Sheet open={open} onOpenChange={onOpenChange}>
			<SheetContent side="right">
				<SheetHeader>
					<SheetTitle>
						{category ? t.fleet.modifierLaCategorie : t.fleet.nouvelleCategorie}
					</SheetTitle>
				</SheetHeader>

				<form
					id={formId}
					className="flex-1 overflow-y-auto px-4"
					onSubmit={(event) => {
						event.preventDefault();
						submit();
					}}
				>
					<FieldGroup>
						<Field>
							<FieldLabel htmlFor={`${id}-name`}>{t.fleet.nom}</FieldLabel>
							<Input
								id={`${id}-name`}
								value={name}
								maxLength={60}
								onChange={(event) => setName(event.target.value)}
								required
							/>
						</Field>
						<Field>
							<FieldLabel htmlFor={`${id}-description`}>
								{t.fleet.descriptionChamp}
							</FieldLabel>
							<Textarea
								id={`${id}-description`}
								value={description}
								maxLength={500}
								onChange={(event) => setDescription(event.target.value)}
							/>
						</Field>
						<Field>
							<FieldLabel htmlFor={`${id}-rate`}>
								{t.fleet.tarifJournalier}
							</FieldLabel>
							<Input
								id={`${id}-rate`}
								value={rate}
								inputMode="numeric"
								placeholder="30 000"
								onChange={(event) => setRate(event.target.value)}
								required
							/>
						</Field>
						<Field>
							<FieldLabel htmlFor={`${id}-deposit`}>
								{t.fleet.caution}
							</FieldLabel>
							<Input
								id={`${id}-deposit`}
								value={deposit}
								inputMode="numeric"
								placeholder="100 000"
								onChange={(event) => setDeposit(event.target.value)}
							/>
						</Field>
						<Field>
							<FieldLabel htmlFor={`${id}-mileage`}>
								{t.fleet.kilometres}
							</FieldLabel>
							<Input
								id={`${id}-mileage`}
								value={mileage}
								inputMode="numeric"
								placeholder="200"
								onChange={(event) => setMileage(event.target.value)}
							/>
						</Field>
						<Field>
							<FieldLabel htmlFor={`${id}-driver`}>
								{t.fleet.supplementChauffeur}
							</FieldLabel>
							<Input
								id={`${id}-driver`}
								value={supplement}
								inputMode="numeric"
								placeholder="10 000"
								onChange={(event) => setSupplement(event.target.value)}
							/>
						</Field>
					</FieldGroup>
				</form>

				<SheetFooter>
					<Button
						type="submit"
						form={formId}
						disabled={pending || !name.trim()}
					>
						{pending ? <Spinner /> : null}
						{category ? t.fleet.enregistrer : t.fleet.ajouter}
					</Button>
					<SheetClose asChild>
						<Button variant="outline">{t.fleet.annuler}</Button>
					</SheetClose>
				</SheetFooter>
			</SheetContent>
		</Sheet>
	);
}
