"use client";

import { Button } from "@crm/ui/components/button";
import { Field, FieldGroup, FieldLabel } from "@crm/ui/components/field";
import { Input } from "@crm/ui/components/input";
import { Spinner } from "@crm/ui/components/spinner";
import { Textarea } from "@crm/ui/components/textarea";
import { formatMoney, parseAmount } from "@crm/ui/lib/format";
import { useMutation } from "@tanstack/react-query";
import { useId, useState } from "react";
import { toast } from "sonner";
import { InlineField, InlineSelectField } from "@/components/crm/inline-field";
import {
	DetailSheetProperties,
	DetailSheetProperty,
	DetailSheetSection,
} from "@/components/detail-sheet";
import { t } from "@/lib/i18n";
import { useCrmCache } from "@/lib/trpc/cache";
import { useTRPC } from "@/lib/trpc/client";
import type { RouterOutputs } from "@/lib/trpc/types";
import { usePermission } from "@/lib/use-permission";

type RentalContract = RouterOutputs["rentalContracts"]["byId"];
type Place = RentalContract["pickupPlace"];

export const PLACE_OPTIONS = (["AGENCY", "AIRPORT", "ADDRESS"] as const).map(
	(value) => ({ value, label: t.bookings.lieux[value] }),
);

const DRIVER_OPTIONS = [
	{ value: "yes", label: t.marketplace.oui },
	{ value: "no", label: t.marketplace.non },
];

function isBooking(contract: RentalContract): boolean {
	return contract.status === "DRAFT" || contract.status === "RESERVED";
}

export function DeliverySection({ contract }: { contract: RentalContract }) {
	const trpc = useTRPC();
	const cache = useCrmCache();
	const update = useMutation(
		trpc.rentalContracts.update.mutationOptions({
			onSuccess: () => cache.rentalContract(contract.id, { settle: "record" }),
			onError: (error) => toast.error(error.message),
		}),
	);
	const save = (data: Parameters<typeof update.mutate>[0]["data"]) =>
		update.mutate({ id: contract.id, data });

	return (
		<DetailSheetSection title={t.bookings.livraison}>
			<fieldset disabled={!isBooking(contract)} className="contents">
				<DetailSheetProperties>
					<InlineField
						label={t.bookings.numeroVol}
						value={contract.flightNumber}
						onSave={(flightNumber) => save({ flightNumber })}
					/>
					<InlineField
						label={t.bookings.adresseLivraison}
						value={contract.deliveryAddress}
						onSave={(deliveryAddress) => save({ deliveryAddress })}
					/>
					<InlineSelectField
						label={t.bookings.lieuDepart}
						value={contract.pickupPlace}
						options={PLACE_OPTIONS}
						onSave={(next) => save({ pickupPlace: next as Place })}
					/>
					<InlineSelectField
						label={t.bookings.lieuRetour}
						value={contract.returnPlace}
						options={PLACE_OPTIONS}
						onSave={(next) => save({ returnPlace: next as Place })}
					/>
					<InlineSelectField
						label={t.bookings.avecChauffeur}
						value={contract.withDriver ? "yes" : "no"}
						options={DRIVER_OPTIONS}
						onSave={(next) => save({ withDriver: next === "yes" })}
					/>
				</DetailSheetProperties>
			</fieldset>
		</DetailSheetSection>
	);
}

export function DepositWaiver({ contract }: { contract: RentalContract }) {
	const trpc = useTRPC();
	const cache = useCrmCache();
	const mayWaive = usePermission("contract.waiveDeposit");
	const reasonId = useId();
	const [reason, setReason] = useState("");
	const waive = useMutation(
		trpc.rentalContracts.waiveDeposit.mutationOptions({
			onSuccess: () => cache.rentalContract(contract.id),
			onError: (error) => toast.error(error.message),
		}),
	);

	if (contract.depositWaivedReason) {
		return (
			<DetailSheetProperties>
				<DetailSheetProperty label={t.bookings.derogation} wide>
					{contract.depositWaivedReason}
				</DetailSheetProperty>
			</DetailSheetProperties>
		);
	}

	if (!mayWaive || !isBooking(contract)) return null;

	return (
		<div className="flex flex-wrap items-end gap-2 pt-4">
			<Field className="max-w-md">
				<FieldLabel htmlFor={reasonId}>{t.bookings.sansCautionAide}</FieldLabel>
				<Input
					id={reasonId}
					value={reason}
					onChange={(event) => setReason(event.target.value)}
				/>
			</Field>
			<Button
				variant="outline"
				size="sm"
				disabled={waive.isPending || reason.trim() === ""}
				onClick={() => waive.mutate({ id: contract.id, reason })}
			>
				{waive.isPending ? <Spinner /> : null}
				{t.bookings.sansCaution}
			</Button>
		</div>
	);
}

export function DisputeSection({ contract }: { contract: RentalContract }) {
	const trpc = useTRPC();
	const cache = useCrmCache();
	const mayClose = usePermission("contract.closeDispute");
	const amountId = useId();
	const [amount, setAmount] = useState("");
	const close = useMutation(
		trpc.rentalContracts.closeDispute.mutationOptions({
			onSuccess: () => cache.rentalContract(contract.id),
			onError: (error) => toast.error(error.message),
		}),
	);

	if (contract.status !== "DISPUTE") return null;

	const parsed = parseAmount(amount);

	return (
		<DetailSheetSection title={t.bookings.litige}>
			<p className="text-muted-foreground text-sm">{t.bookings.litigeAide}</p>
			<DetailSheetProperties>
				<DetailSheetProperty label={t.bookings.cautionRetenue}>
					{formatMoney(
						contract.depositRetainedAmountCents ?? 0,
						contract.depositCurrency,
					)}
				</DetailSheetProperty>
			</DetailSheetProperties>
			{mayClose ? (
				<div className="flex flex-wrap items-end gap-2">
					<Field className="w-40">
						<FieldLabel htmlFor={amountId}>
							{t.bookings.montantFinal}
						</FieldLabel>
						<Input
							id={amountId}
							value={amount}
							inputMode="numeric"
							onChange={(event) => setAmount(event.target.value)}
						/>
					</Field>
					<Button
						size="sm"
						disabled={close.isPending || !Number.isFinite(parsed) || parsed < 0}
						onClick={() =>
							close.mutate({
								id: contract.id,
								finalAmountCents: Math.round(parsed) * 100,
							})
						}
					>
						{close.isPending ? <Spinner /> : null}
						{t.bookings.cloturerLeLitige}
					</Button>
				</div>
			) : null}
		</DetailSheetSection>
	);
}

export type Damage = { description: string; estimate: string };

export function DamageFields({
	damage,
	onChange,
}: {
	damage: Damage;
	onChange: (next: Damage) => void;
}) {
	const descriptionId = useId();
	const estimateId = useId();

	return (
		<FieldGroup>
			<Field>
				<FieldLabel htmlFor={descriptionId}>
					{t.bookings.descriptionDommage}
				</FieldLabel>
				<Textarea
					id={descriptionId}
					rows={2}
					value={damage.description}
					onChange={(event) =>
						onChange({ ...damage, description: event.target.value })
					}
				/>
			</Field>
			<Field className="w-40">
				<FieldLabel htmlFor={estimateId}>{t.bookings.montantEstime}</FieldLabel>
				<Input
					id={estimateId}
					inputMode="numeric"
					value={damage.estimate}
					onChange={(event) =>
						onChange({ ...damage, estimate: event.target.value })
					}
				/>
			</Field>
		</FieldGroup>
	);
}
