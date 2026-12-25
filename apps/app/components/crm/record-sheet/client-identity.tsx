"use client";

import { Alert, AlertDescription, AlertTitle } from "@crm/ui/components/alert";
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
import { DatePicker } from "@crm/ui/components/date-picker";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@crm/ui/components/dialog";
import { Field, FieldLabel } from "@crm/ui/components/field";
import { Spinner } from "@crm/ui/components/spinner";
import { Textarea } from "@crm/ui/components/textarea";
import { useMutation } from "@tanstack/react-query";
import { useId, useState } from "react";
import { toast } from "sonner";
import { ClientStatusIndicator } from "@/components/crm/client-status";
import { contactName } from "@/components/crm/contact-name";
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

type Contact = RouterOutputs["contacts"]["byId"];
type DocumentType = NonNullable<Contact["identityDocumentType"]>;
type IdentityChange = {
	identityDocumentType?: DocumentType;
	identityDocumentNumber?: string;
	licenseNumber?: string;
	licenseExpiresAt?: string | null;
};

const DOCUMENT_OPTIONS = [
	{ value: "NATIONAL_ID", label: t.clients.pieces.NATIONAL_ID },
	{ value: "PASSPORT", label: t.clients.pieces.PASSPORT },
];

export function ClientNotices({ contact }: { contact: Contact }) {
	const shared = contact.sharedPhoneWith;

	return (
		<>
			{contact.status === "SUSPENDED" ? (
				<Alert variant="critical">
					<AlertTitle>{t.clients.suspendu}</AlertTitle>
					<AlertDescription>{contact.suspensionReason}</AlertDescription>
				</Alert>
			) : null}
			{shared ? (
				<Alert>
					<AlertDescription>
						{t.clients.numeroPartage(contactName(shared))}
					</AlertDescription>
				</Alert>
			) : null}
		</>
	);
}

export function ClientIdentity({ contact }: { contact: Contact }) {
	const trpc = useTRPC();
	const cache = useCrmCache();
	const expiryId = useId();
	const mayVerify = usePermission("client.verify");
	const maySuspend = usePermission("client.blacklist");
	const mayReveal = usePermission("audit.view");
	const mayAnonymize = usePermission("client.delete");
	const [asking, setAsking] = useState<
		"reject" | "suspend" | "anonymize" | null
	>(null);
	const [revealed, setRevealed] = useState<{
		identityDocumentNumber: string | null;
		licenseNumber: string | null;
	} | null>(null);

	const feedback = {
		onSuccess: async () => {
			setAsking(null);
			await cache.contact(contact.id, { settle: "record" });
		},
		onError: (error: { message: string }) => toast.error(error.message),
	};

	const update = useMutation(trpc.contacts.update.mutationOptions(feedback));
	const verify = useMutation(trpc.contacts.verify.mutationOptions(feedback));
	const suspend = useMutation(trpc.contacts.suspend.mutationOptions(feedback));
	const lift = useMutation(
		trpc.contacts.liftSuspension.mutationOptions(feedback),
	);
	const reveal = useMutation(
		trpc.contacts.revealIdentity.mutationOptions({
			onSuccess: setRevealed,
			onError: (error) => toast.error(error.message),
		}),
	);
	const anonymize = useMutation(
		trpc.contacts.anonymize.mutationOptions(feedback),
	);

	const save = (data: IdentityChange) =>
		update.mutate({ id: contact.id, data });

	const busy =
		update.isPending ||
		verify.isPending ||
		suspend.isPending ||
		lift.isPending ||
		anonymize.isPending;
	const anonymized = contact.anonymizedAt !== null;

	return (
		<DetailSheetSection
			title={t.clients.identite}
			action={
				<ClientStatusIndicator
					status={contact.status}
					verification={contact.verification}
				/>
			}
		>
			<DetailSheetProperties>
				<InlineSelectField
					label={t.clients.typePiece}
					value={contact.identityDocumentType ?? ""}
					options={DOCUMENT_OPTIONS}
					placeholder={t.clients.aChoisir}
					onSave={(next) =>
						save({ identityDocumentType: next as DocumentType })
					}
				/>
				<InlineField
					label={t.clients.numeroPiece}
					value={null}
					placeholder={
						revealed?.identityDocumentNumber ??
						contact.identityDocumentNumber ??
						t.clients.aRenseigner
					}
					onSave={(identityDocumentNumber) => save({ identityDocumentNumber })}
				/>
				<InlineField
					label={t.clients.numeroPermis}
					value={null}
					placeholder={
						revealed?.licenseNumber ??
						contact.licenseNumber ??
						t.clients.aRenseigner
					}
					onSave={(licenseNumber) => save({ licenseNumber })}
				/>
				<DetailSheetProperty label={t.clients.expirationPermis}>
					<DatePicker
						id={expiryId}
						value={contact.licenseExpiresAt}
						placeholder={t.clients.choisirUneDate}
						onChange={(next) => save({ licenseExpiresAt: next || null })}
					/>
				</DetailSheetProperty>
				<DetailSheetProperty label={t.clients.absences}>
					<span className="tabular-nums">{contact.noShowCount}</span>
				</DetailSheetProperty>
				{contact.verificationNote ? (
					<DetailSheetProperty label={t.clients.motif} wide>
						{contact.verificationNote}
					</DetailSheetProperty>
				) : null}
			</DetailSheetProperties>

			<div className="flex flex-wrap gap-2">
				{mayVerify && contact.verification !== "VERIFIED" ? (
					<Button
						size="sm"
						disabled={busy}
						onClick={() =>
							verify.mutate({ id: contact.id, decision: "VERIFIED" })
						}
					>
						{verify.isPending ? <Spinner /> : null}
						{t.clients.verifier}
					</Button>
				) : null}
				{mayVerify && contact.verification !== "REJECTED" ? (
					<Button
						variant="outline"
						size="sm"
						disabled={busy}
						onClick={() => setAsking("reject")}
					>
						{t.clients.refuser}
					</Button>
				) : null}
				{maySuspend && contact.status === "ACTIVE" ? (
					<Button
						variant="destructive"
						size="sm"
						disabled={busy}
						onClick={() => setAsking("suspend")}
					>
						{t.clients.suspendre}
					</Button>
				) : null}
				{maySuspend && contact.status === "SUSPENDED" ? (
					<Button
						variant="outline"
						size="sm"
						disabled={busy}
						onClick={() => lift.mutate({ id: contact.id })}
					>
						{lift.isPending ? <Spinner /> : null}
						{t.clients.leverLaSuspension}
					</Button>
				) : null}
				{mayReveal &&
				!revealed &&
				(contact.identityDocumentNumber || contact.licenseNumber) ? (
					<Button
						variant="ghost"
						size="sm"
						disabled={reveal.isPending}
						onClick={() => reveal.mutate({ id: contact.id })}
					>
						{reveal.isPending ? <Spinner /> : null}
						{t.clients.voirNumeros}
					</Button>
				) : null}
				{mayAnonymize && !anonymized ? (
					<Button
						variant="ghost"
						size="sm"
						disabled={busy}
						onClick={() => setAsking("anonymize")}
					>
						{t.clients.anonymiser}
					</Button>
				) : null}
			</div>

			{asking === "anonymize" ? (
				<AlertDialog open onOpenChange={(open) => !open && setAsking(null)}>
					<AlertDialogContent>
						<AlertDialogHeader>
							<AlertDialogTitle>{t.clients.anonymiserTitre}</AlertDialogTitle>
							<AlertDialogDescription>
								{t.clients.anonymiserAide}
							</AlertDialogDescription>
						</AlertDialogHeader>
						<AlertDialogFooter>
							<AlertDialogCancel>{t.clients.annuler}</AlertDialogCancel>
							<AlertDialogAction
								variant="destructive"
								disabled={anonymize.isPending}
								onClick={() => anonymize.mutate({ id: contact.id })}
							>
								{t.clients.anonymiser}
							</AlertDialogAction>
						</AlertDialogFooter>
					</AlertDialogContent>
				</AlertDialog>
			) : null}

			{asking === "reject" ? (
				<ReasonDialog
					title={t.clients.refuserLaFiche}
					description={t.clients.refuserAide}
					pending={verify.isPending}
					onClose={() => setAsking(null)}
					onSubmit={(note) =>
						verify.mutate({ id: contact.id, decision: "REJECTED", note })
					}
				/>
			) : null}
			{asking === "suspend" ? (
				<ReasonDialog
					title={t.clients.suspendreLeClient}
					description={t.clients.suspendreAide}
					pending={suspend.isPending}
					onClose={() => setAsking(null)}
					onSubmit={(reason) => suspend.mutate({ id: contact.id, reason })}
				/>
			) : null}
		</DetailSheetSection>
	);
}

function ReasonDialog({
	title,
	description,
	pending,
	onClose,
	onSubmit,
}: {
	title: string;
	description: string;
	pending: boolean;
	onClose: () => void;
	onSubmit: (reason: string) => void;
}) {
	const reasonId = useId();
	const [reason, setReason] = useState("");

	return (
		<Dialog open onOpenChange={(next) => !next && onClose()}>
			<DialogContent>
				<DialogHeader>
					<DialogTitle>{title}</DialogTitle>
					<DialogDescription>{description}</DialogDescription>
				</DialogHeader>

				<form
					id={`${reasonId}-form`}
					className="px-4"
					onSubmit={(event) => {
						event.preventDefault();
						onSubmit(reason);
					}}
				>
					<Field>
						<FieldLabel htmlFor={reasonId}>{t.clients.motif}</FieldLabel>
						<Textarea
							id={reasonId}
							value={reason}
							onChange={(event) => setReason(event.target.value)}
							rows={3}
						/>
					</Field>
				</form>

				<DialogFooter>
					<Button
						type="submit"
						form={`${reasonId}-form`}
						disabled={pending || reason.trim() === ""}
					>
						{pending ? <Spinner /> : null}
						{t.clients.enregistrer}
					</Button>
					<Button variant="outline" onClick={onClose}>
						{t.clients.annuler}
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
}
