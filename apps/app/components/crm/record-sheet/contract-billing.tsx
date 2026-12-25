"use client";

import { Button } from "@crm/ui/components/button";
import { Field, FieldGroup, FieldLabel } from "@crm/ui/components/field";
import { Input } from "@crm/ui/components/input";
import { SignaturePad } from "@crm/ui/components/signature-pad";
import { Spinner } from "@crm/ui/components/spinner";
import { StatusIndicator } from "@crm/ui/components/status-indicator";
import { formatMoney } from "@crm/ui/lib/format";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useId, useState } from "react";
import { toast } from "sonner";
import {
	DetailSheetBody,
	DetailSheetProperties,
	DetailSheetProperty,
	DetailSheetSection,
} from "@/components/detail-sheet";
import { LocalDay } from "@/components/local-date-time";
import { downloadBase64 } from "@/lib/download";
import { t } from "@/lib/i18n";
import { invoiceIcon, invoiceTone } from "@/lib/invoice-status";
import { useCrmCache } from "@/lib/trpc/cache";
import { useTRPC } from "@/lib/trpc/client";
import type { RouterOutputs } from "@/lib/trpc/types";
import { usePermission } from "@/lib/use-permission";

type RentalContract = RouterOutputs["rentalContracts"]["byId"];
type Invoice = RouterOutputs["invoices"]["forContract"]["invoices"][number];

export function ContractBilling({ contract }: { contract: RentalContract }) {
	const trpc = useTRPC();
	const cache = useCrmCache();
	const mayCharge = usePermission("invoice.charge");
	const billing = useQuery(
		trpc.invoices.forContract.queryOptions({ rentalContractId: contract.id }),
	);
	const prepare = useMutation(
		trpc.invoices.prepare.mutationOptions({
			onSuccess: () => cache.rentalContract(contract.id),
			onError: (error) => toast.error(error.message),
		}),
	);
	const data = billing.data;

	return (
		<DetailSheetBody>
			<PenaltySection contract={contract} />

			{data ? (
				<DetailSheetSection title={t.billing.solde}>
					<DetailSheetProperties>
						<DetailSheetProperty label={t.billing.aPayer}>
							{formatMoney(data.dueCents, data.currency)}
						</DetailSheetProperty>
						<DetailSheetProperty label={t.billing.regle}>
							{formatMoney(data.paidCents, data.currency)}
						</DetailSheetProperty>
						<DetailSheetProperty label={t.billing.resteDu}>
							{formatMoney(data.balanceCents, data.currency)}
						</DetailSheetProperty>
					</DetailSheetProperties>
				</DetailSheetSection>
			) : null}

			<DetailSheetSection title={t.billing.facture}>
				{data?.invoices.map((invoice) => (
					<InvoiceCard key={invoice.id} invoice={invoice} />
				))}
				{data && data.invoices.length === 0 ? (
					<p className="text-muted-foreground text-sm">
						{t.billing.apresCloture}
					</p>
				) : null}
				{data?.canPrepare && mayCharge ? (
					<Button
						variant="outline"
						size="sm"
						className="self-start"
						disabled={prepare.isPending}
						onClick={() => prepare.mutate({ rentalContractId: contract.id })}
					>
						{t.billing.preparer}
					</Button>
				) : null}
			</DetailSheetSection>

			<ContractSignature contract={contract} />
		</DetailSheetBody>
	);
}

function InvoiceCard({ invoice }: { invoice: Invoice }) {
	const trpc = useTRPC();
	const cache = useCrmCache();
	const mayCharge = usePermission("invoice.charge");
	const mayCancel = usePermission("invoice.cancelOrDiscount");
	const reasonId = useId();
	const [crediting, setCrediting] = useState(false);
	const [reason, setReason] = useState("");
	const refresh = () => cache.rentalContract(invoice.rentalContractId);
	const onError = (error: { message: string }) => toast.error(error.message);

	const issue = useMutation(
		trpc.invoices.issue.mutationOptions({ onSuccess: refresh, onError }),
	);
	const creditNote = useMutation(
		trpc.invoices.creditNote.mutationOptions({
			onSuccess: async () => {
				await refresh();
				setCrediting(false);
				setReason("");
			},
			onError,
		}),
	);
	const pdf = useMutation(
		trpc.invoices.pdf.mutationOptions({
			onSuccess: (file) => downloadBase64(file.fileName, file.base64),
			onError,
		}),
	);

	const issued = invoice.status === "ISSUED" || invoice.status === "PAID";
	const money = (cents: number) => formatMoney(cents, invoice.currency);

	return (
		<div className="flex flex-col gap-2 border-b pb-4 text-sm last:border-b-0">
			<div className="flex flex-wrap items-center justify-between gap-2">
				<span className="font-medium">
					{invoice.kind === "CREDIT_NOTE" ? t.billing.avoir : t.billing.facture}{" "}
					{invoice.number ?? t.billing.sansNumero}
					{invoice.issuedAt ? (
						<span className="text-muted-foreground">
							{" "}
							· <LocalDay date={invoice.issuedAt} />
						</span>
					) : null}
				</span>
				<StatusIndicator
					tone={invoiceTone(invoice.status)}
					icon={invoiceIcon(invoice.status)}
					label={t.billing.statuts[invoice.status]}
				/>
			</div>

			{invoice.lines.map((line) => (
				<div key={line.kind} className="flex justify-between gap-4">
					<span className="text-muted-foreground">
						{line.label} × {line.quantity}
					</span>
					<span className="font-numeric">{money(line.totalCents)}</span>
				</div>
			))}
			<div className="flex justify-between gap-4 text-muted-foreground">
				<span>{t.billing.totalHt}</span>
				<span className="font-numeric">{money(invoice.subtotalCents)}</span>
			</div>
			<div className="flex justify-between gap-4 text-muted-foreground">
				<span>{t.billing.tva(invoice.vatRate)}</span>
				<span className="font-numeric">{money(invoice.vatCents)}</span>
			</div>
			<div className="flex justify-between gap-4 font-medium">
				<span>{t.billing.totalTtc}</span>
				<span className="font-numeric">{money(invoice.totalCents)}</span>
			</div>

			<div className="flex flex-wrap gap-2">
				{invoice.status === "DRAFT" && mayCharge ? (
					<Button
						size="sm"
						disabled={issue.isPending || invoice.penaltyPending}
						onClick={() => issue.mutate({ id: invoice.id })}
					>
						{issue.isPending ? <Spinner data-icon="inline-start" /> : null}
						{t.billing.emettre}
					</Button>
				) : null}
				{invoice.number ? (
					<Button
						variant="outline"
						size="sm"
						disabled={pdf.isPending}
						onClick={() => pdf.mutate({ id: invoice.id })}
					>
						{t.billing.telecharger}
					</Button>
				) : null}
				{invoice.kind === "INVOICE" && issued && mayCancel && !crediting ? (
					<Button
						variant="outline"
						size="sm"
						onClick={() => setCrediting(true)}
					>
						{t.billing.annulerParAvoir}
					</Button>
				) : null}
			</div>

			{crediting && issued ? (
				<div className="flex flex-wrap items-end gap-2">
					<Field className="max-w-md">
						<FieldLabel htmlFor={reasonId}>{t.billing.motifAvoir}</FieldLabel>
						<Input
							id={reasonId}
							value={reason}
							onChange={(event) => setReason(event.target.value)}
						/>
					</Field>
					<Button
						variant="destructive"
						size="sm"
						disabled={creditNote.isPending || reason.trim() === ""}
						onClick={() => creditNote.mutate({ id: invoice.id, reason })}
					>
						{t.billing.annulerParAvoir}
					</Button>
				</div>
			) : null}
		</div>
	);
}

function PenaltySection({ contract }: { contract: RentalContract }) {
	const trpc = useTRPC();
	const cache = useCrmCache();
	const mayDecide = usePermission("invoice.approvePenalty");
	const reasonId = useId();
	const [reason, setReason] = useState("");
	const decide = useMutation(
		trpc.rentalContracts.decideLateFee.mutationOptions({
			onSuccess: () => cache.rentalContract(contract.id),
			onError: (error) => toast.error(error.message),
		}),
	);

	if (contract.lateFeeStatus === "WAIVED") {
		return (
			<DetailSheetSection title={t.billing.penaliteAnnulee}>
				<p className="text-muted-foreground text-sm">
					{contract.lateFeeWaivedReason}
				</p>
			</DetailSheetSection>
		);
	}

	if (contract.lateFeeStatus !== "PENDING") return null;

	return (
		<DetailSheetSection title={t.billing.penalite}>
			<p className="text-muted-foreground text-sm">
				{t.billing.penaliteAide(
					formatMoney(contract.lateFeeCents, contract.currency),
					contract.lateDays,
				)}
			</p>
			{mayDecide ? (
				<div className="flex flex-wrap items-end gap-2">
					<Field className="max-w-md">
						<FieldLabel htmlFor={reasonId}>{t.billing.motif}</FieldLabel>
						<Input
							id={reasonId}
							value={reason}
							onChange={(event) => setReason(event.target.value)}
						/>
					</Field>
					<Button
						size="sm"
						disabled={decide.isPending}
						onClick={() =>
							decide.mutate({ id: contract.id, decision: "APPROVE" })
						}
					>
						{t.billing.valider}
					</Button>
					<Button
						variant="outline"
						size="sm"
						disabled={decide.isPending || reason.trim() === ""}
						onClick={() =>
							decide.mutate({ id: contract.id, decision: "WAIVE", reason })
						}
					>
						{t.billing.annulerPenalite}
					</Button>
				</div>
			) : null}
		</DetailSheetSection>
	);
}

function ContractSignature({ contract }: { contract: RentalContract }) {
	const trpc = useTRPC();
	const cache = useCrmCache();
	const maySign = usePermission("contract.checkOut");
	const nameId = useId();
	const [name, setName] = useState(() =>
		[contract.contact.firstName, contract.contact.lastName]
			.filter(Boolean)
			.join(" "),
	);
	const [signature, setSignature] = useState<string | null>(null);
	const onError = (error: { message: string }) => toast.error(error.message);
	const sign = useMutation(
		trpc.rentalContracts.sign.mutationOptions({
			onSuccess: () => cache.rentalContract(contract.id),
			onError,
		}),
	);
	const pdf = useMutation(
		trpc.rentalContracts.pdf.mutationOptions({
			onSuccess: (file) => downloadBase64(file.fileName, file.base64),
			onError,
		}),
	);

	const signable =
		!contract.signedAt &&
		maySign &&
		(contract.status === "RESERVED" ||
			contract.status === "ACTIVE" ||
			contract.status === "LATE");

	return (
		<DetailSheetSection title={t.billing.contrat}>
			{contract.signedAt ? (
				<p className="text-sm">
					{t.billing.signePar(contract.signerName ?? "")}, le{" "}
					<LocalDay date={contract.signedAt} />
				</p>
			) : null}
			{signable ? (
				<FieldGroup>
					<Field className="max-w-md">
						<FieldLabel htmlFor={nameId}>{t.billing.nomSignataire}</FieldLabel>
						<Input
							id={nameId}
							value={name}
							onChange={(event) => setName(event.target.value)}
						/>
					</Field>
					<SignaturePad
						label={t.billing.zoneSignature}
						clearLabel={t.billing.effacer}
						onChange={setSignature}
						action={
							<Button
								disabled={
									sign.isPending || signature === null || name.trim() === ""
								}
								onClick={() => {
									if (signature === null) return;
									sign.mutate({ id: contract.id, signerName: name, signature });
								}}
							>
								{sign.isPending ? <Spinner data-icon="inline-start" /> : null}
								{t.billing.signer}
							</Button>
						}
					/>
				</FieldGroup>
			) : null}
			<Button
				variant="outline"
				size="sm"
				className="self-start"
				disabled={pdf.isPending}
				onClick={() => pdf.mutate({ id: contract.id })}
			>
				{t.billing.telechargerContrat}
			</Button>
		</DetailSheetSection>
	);
}
