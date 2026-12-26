"use client";

import Copy from "@carbon/icons-react/es/Copy";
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
import { Icon } from "@crm/ui/components/icon";
import { Input } from "@crm/ui/components/input";
import { Spinner } from "@crm/ui/components/spinner";
import { Switch } from "@crm/ui/components/switch";
import { Textarea } from "@crm/ui/components/textarea";
import { useMutation, useQuery } from "@tanstack/react-query";
import Image from "next/image";
import { useEffect, useId, useState } from "react";
import { toast } from "sonner";
import { ReviewConfirm } from "@/components/settings/review-confirm";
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

const BILLING_FIELDS = [
	{ key: "vatRate", label: t.billing.tauxTva },
	{ key: "ninea", label: t.billing.ninea },
	{ key: "rccm", label: t.billing.rccm },
] as const;

function LogoField({
	disabled,
	available,
	logo,
}: {
	disabled: boolean;
	available: boolean;
	logo: string | null;
}) {
	const cache = useCrmCache();
	const id = useId();
	const [pending, setPending] = useState(false);

	const upload = async (file: File) => {
		setPending(true);
		const body = new FormData();
		body.append("file", file);

		try {
			const response = await fetch("/api/workspace/logo", {
				method: "POST",
				body,
				credentials: "include",
			});
			if (!response.ok) throw new Error();
			await cache.workspace();
			toast.success(t.billing.logoEnregistre);
		} catch {
			toast.error(t.billing.echecEnvoi);
		} finally {
			setPending(false);
		}
	};

	return (
		<Field>
			<FieldLabel htmlFor={id}>{t.billing.logo}</FieldLabel>
			{logo ? (
				<Image
					src={logo}
					alt=""
					width={120}
					height={48}
					className="h-12 w-auto object-contain"
					unoptimized
				/>
			) : null}
			<Input
				id={id}
				type="file"
				accept="image/png,image/jpeg"
				disabled={disabled || !available || pending}
				onChange={(event) => {
					const file = event.target.files?.[0];
					if (file) void upload(file);
				}}
			/>
			{available ? null : (
				<FieldDescription>{t.billing.stockageAbsent}</FieldDescription>
			)}
		</Field>
	);
}

type Draft = {
	airportDeliveryFee: string;
	addressDeliveryFee: string;
	vatRate: string;
	ninea: string;
	rccm: string;
	city: string;
	district: string;
	address: string;
	phone: string;
	marketplaceVisible: boolean;
	publicPageEnabled: boolean;
	openingHours: string;
};

export function AgencyProfileForm() {
	const trpc = useTRPC();
	const cache = useCrmCache();
	const id = useId();
	const mayManage = usePermission("agency.manage");
	const workspace = useQuery(trpc.workspace.get.queryOptions());
	const [draft, setDraft] = useState<Draft | null>(null);
	const [confirming, setConfirming] = useState(false);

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
		publicPageEnabled: workspace.data.publicPageEnabled,
		openingHours: workspace.data.openingHours ?? "",
		airportDeliveryFee: String(workspace.data.airportDeliveryFeeCents / 100),
		addressDeliveryFee: String(workspace.data.addressDeliveryFeeCents / 100),
		vatRate: String(workspace.data.vatRate),
		ninea: workspace.data.ninea ?? "",
		rccm: workspace.data.rccm ?? "",
	};
	const disabled = !mayManage || save.isPending;
	const verified = workspace.data.verificationStatus === "VALIDEE";
	const needsReview =
		verified &&
		(values.ninea.trim() !== (workspace.data.ninea ?? "") ||
			values.rccm.trim() !== (workspace.data.rccm ?? ""));

	const submit = (acceptReview: boolean) => {
		const { airportDeliveryFee, addressDeliveryFee, vatRate, ...rest } = values;
		save.mutate({
			...rest,
			vatRate: Number(vatRate || 0),
			airportDeliveryFeeCents: Number(airportDeliveryFee || 0) * 100,
			addressDeliveryFeeCents: Number(addressDeliveryFee || 0) * 100,
			...(acceptReview ? { acceptReview } : {}),
		});
	};

	return (
		<Card>
			<ReviewConfirm
				open={confirming}
				onOpenChange={setConfirming}
				message={t.verification.revueIdentite}
				onConfirm={() => submit(true)}
			/>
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
						if (needsReview) setConfirming(true);
						else submit(false);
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
						<FieldDescription>{t.billing.identiteAide}</FieldDescription>
						{BILLING_FIELDS.map((field) => (
							<Field key={field.key}>
								<FieldLabel htmlFor={`${id}-${field.key}`}>
									{field.label}
								</FieldLabel>
								<Input
									id={`${id}-${field.key}`}
									type={field.key === "vatRate" ? "number" : "text"}
									value={values[field.key]}
									disabled={disabled}
									onChange={(event) =>
										setDraft({ ...values, [field.key]: event.target.value })
									}
								/>
							</Field>
						))}
						<LogoField
							disabled={!mayManage}
							available={workspace.data.fileStorage}
							logo={workspace.data.logo}
						/>
						<Field>
							<FieldLabel htmlFor={`${id}-hours`}>
								{t.marketplace.horaires}
							</FieldLabel>
							<Textarea
								id={`${id}-hours`}
								maxLength={300}
								value={values.openingHours}
								disabled={disabled}
								onChange={(event) =>
									setDraft({ ...values, openingHours: event.target.value })
								}
							/>
						</Field>
						<Field orientation="horizontal">
							<Switch
								id={`${id}-public`}
								checked={values.publicPageEnabled}
								disabled={disabled || (!verified && !values.publicPageEnabled)}
								onCheckedChange={(checked) =>
									setDraft({ ...values, publicPageEnabled: checked })
								}
							/>
							<FieldLabel htmlFor={`${id}-public`}>
								{t.marketplace.pagePublique}
							</FieldLabel>
						</Field>
						{verified ? null : (
							<FieldDescription>
								{t.verification.pageVerrouillee}
							</FieldDescription>
						)}
						<FieldDescription>
							{t.marketplace.pagePubliqueAide(`/a/${workspace.data.slug}`)}
						</FieldDescription>
						<PublicPageLink slug={workspace.data.slug} />
						<Field orientation="horizontal">
							<Switch
								id={`${id}-visible`}
								checked={values.marketplaceVisible}
								disabled={disabled || (!verified && !values.marketplaceVisible)}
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

function PublicPageLink({ slug }: { slug: string }) {
	const [origin, setOrigin] = useState("");
	useEffect(() => setOrigin(window.location.origin), []);
	const address = `${origin}/a/${slug}`;

	return (
		<div className="flex flex-wrap items-center gap-2">
			<Input
				readOnly
				value={address}
				aria-label={t.marketplace.adresseDeLaPage}
				className="min-w-0 flex-1 font-numeric"
				onFocus={(event) => event.currentTarget.select()}
			/>
			<Button
				type="button"
				variant="outline"
				onClick={() => {
					navigator.clipboard
						.writeText(address)
						.then(() => toast.success(t.marketplace.lienCopie))
						.catch(() => toast.error(t.marketplace.copieImpossible));
				}}
			>
				<Icon icon={Copy} data-icon="inline-start" />
				{t.marketplace.copierLeLien}
			</Button>
		</div>
	);
}
