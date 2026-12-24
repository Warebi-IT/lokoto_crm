"use client";

import { Button } from "@crm/ui/components/button";
import {
	Card,
	CardAction,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@crm/ui/components/card";
import {
	Field,
	FieldDescription,
	FieldGroup,
	FieldLabel,
} from "@crm/ui/components/field";
import { Input } from "@crm/ui/components/input";
import { Spinner } from "@crm/ui/components/spinner";
import { Switch } from "@crm/ui/components/switch";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useId, useState } from "react";
import { toast } from "sonner";
import { t } from "@/lib/i18n";
import { useCrmCache } from "@/lib/trpc/cache";
import { useTRPC } from "@/lib/trpc/client";
import { usePermission } from "@/lib/use-permission";

const TEXT_FIELDS = [
	{ key: "city", label: t.marketplace.ville, max: 80 },
	{ key: "district", label: t.marketplace.quartier, max: 80 },
	{ key: "address", label: t.marketplace.adresse, max: 255 },
	{ key: "phone", label: t.marketplace.telephone, max: 20 },
] as const;

const FEE_FIELDS = [
	{ key: "airportDeliveryFee", label: t.bookings.fraisAeroport },
	{ key: "addressDeliveryFee", label: t.bookings.fraisAdresse },
] as const;

type Draft = {
	airportDeliveryFee: string;
	addressDeliveryFee: string;
	city: string;
	district: string;
	address: string;
	phone: string;
	marketplaceVisible: boolean;
};

export function AgencyProfileForm() {
	const trpc = useTRPC();
	const cache = useCrmCache();
	const id = useId();
	const mayManage = usePermission("agency.manage");
	const workspace = useQuery(trpc.workspace.get.queryOptions());
	const [draft, setDraft] = useState<Draft | null>(null);

	const save = useMutation(
		trpc.workspace.updateProfile.mutationOptions({
			onSuccess: async () => {
				await cache.workspace();
				setDraft(null);
				toast.success(t.marketplace.enregistre);
			},
			onError: (error) => toast.error(error.message),
		}),
	);

	if (!workspace.data) return null;

	const values: Draft = draft ?? {
		city: workspace.data.city ?? "",
		district: workspace.data.district ?? "",
		address: workspace.data.address ?? "",
		phone: workspace.data.phone ?? "",
		marketplaceVisible: workspace.data.marketplaceVisible,
		airportDeliveryFee: String(workspace.data.airportDeliveryFeeCents / 100),
		addressDeliveryFee: String(workspace.data.addressDeliveryFeeCents / 100),
	};
	const disabled = !mayManage || save.isPending;

	return (
		<Card>
			<CardHeader>
				<CardTitle>{t.marketplace.titre}</CardTitle>
				<CardDescription>{t.marketplace.description}</CardDescription>
				<CardAction>
					<Button type="submit" form={id} disabled={disabled || draft === null}>
						{save.isPending ? <Spinner data-icon="inline-start" /> : null}
						{t.marketplace.enregistrer}
					</Button>
				</CardAction>
			</CardHeader>

			<CardContent>
				<form
					id={id}
					onSubmit={(event) => {
						event.preventDefault();
						const { airportDeliveryFee, addressDeliveryFee, ...rest } = values;
						save.mutate({
							...rest,
							airportDeliveryFeeCents: Number(airportDeliveryFee || 0) * 100,
							addressDeliveryFeeCents: Number(addressDeliveryFee || 0) * 100,
						});
					}}
				>
					<FieldGroup>
						{TEXT_FIELDS.map((field) => (
							<Field key={field.key}>
								<FieldLabel htmlFor={`${id}-${field.key}`}>
									{field.label}
								</FieldLabel>
								<Input
									id={`${id}-${field.key}`}
									value={values[field.key]}
									maxLength={field.max}
									disabled={disabled}
									onChange={(event) =>
										setDraft({ ...values, [field.key]: event.target.value })
									}
								/>
							</Field>
						))}
						{FEE_FIELDS.map((field) => (
							<Field key={field.key}>
								<FieldLabel htmlFor={`${id}-${field.key}`}>
									{field.label}
								</FieldLabel>
								<Input
									id={`${id}-${field.key}`}
									type="number"
									inputMode="numeric"
									min={0}
									step={1}
									value={values[field.key]}
									disabled={disabled}
									onChange={(event) =>
										setDraft({ ...values, [field.key]: event.target.value })
									}
								/>
							</Field>
						))}
						<Field orientation="horizontal">
							<Switch
								id={`${id}-visible`}
								checked={values.marketplaceVisible}
								disabled={disabled}
								onCheckedChange={(checked) =>
									setDraft({ ...values, marketplaceVisible: checked })
								}
							/>
							<FieldLabel htmlFor={`${id}-visible`}>
								{t.marketplace.agenceVisible}
							</FieldLabel>
						</Field>
						<FieldDescription>
							{t.marketplace.agenceVisibleAide}
						</FieldDescription>
					</FieldGroup>
				</form>
			</CardContent>
		</Card>
	);
}
