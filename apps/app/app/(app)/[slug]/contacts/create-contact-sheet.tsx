"use client";

import Add from "@carbon/icons-react/es/Add";
import { Alert, AlertDescription } from "@crm/ui/components/alert";
import { Button } from "@crm/ui/components/button";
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
import { useMutation, useQuery } from "@tanstack/react-query";
import { parseAsBoolean, useQueryState } from "nuqs";
import { type ComponentProps, Suspense, useId, useState } from "react";
import { toast } from "sonner";
import { contactName } from "@/components/crm/contact-name";
import { useOpenRecord } from "@/components/crm/record-sheet/record-stack";
import { t } from "@/lib/i18n";
import { useCrmCache } from "@/lib/trpc/cache";
import { useTRPC } from "@/lib/trpc/client";

function AddButton(props: ComponentProps<typeof Button>) {
	return (
		<Button {...props}>
			<Icon icon={Add} data-icon="inline-start" />
			{t.contacts.nouveauClient}
		</Button>
	);
}

export function CreateContactSheet() {
	return (
		<Suspense fallback={<AddButton disabled />}>
			<CreateContactForm />
		</Suspense>
	);
}

function CreateContactForm() {
	const openRecord = useOpenRecord();
	const trpc = useTRPC();
	const cache = useCrmCache();

	const [open, setOpen] = useQueryState(
		"new",
		parseAsBoolean.withDefault(false),
	);
	const [firstName, setFirstName] = useState("");
	const [lastName, setLastName] = useState("");
	const [gender, setGender] = useState<"H" | "F">("H");
	const [email, setEmail] = useState("");
	const [phone, setPhone] = useState("");
	const [checkedPhone, setCheckedPhone] = useState("");

	const firstNameId = useId();
	const lastNameId = useId();
	const emailId = useId();
	const phoneId = useId();

	const owner = useQuery({
		...trpc.contacts.byPhone.queryOptions({ phone: checkedPhone }),
		enabled: checkedPhone !== "",
	});
	const existing = checkedPhone === phone.trim() ? owner.data : null;

	const create = useMutation(
		trpc.contacts.create.mutationOptions({
			onSuccess: async (contact) => {
				await cache.contact(contact.id);
				toast.success(
					t.contacts.added(
						[contact.firstName, contact.lastName].filter(Boolean).join(" "),
					),
				);
				await setOpen(null);
				setFirstName("");
				setLastName("");
				setGender("H");
				setEmail("");
				setPhone("");
				setCheckedPhone("");
				openRecord({ kind: "contact", id: contact.id });
			},
			onError: (error) => toast.error(error.message),
		}),
	);

	return (
		<Sheet open={open} onOpenChange={(next) => setOpen(next || null)}>
			<SheetTrigger asChild>
				<AddButton />
			</SheetTrigger>
			<SheetContent side="right">
				<SheetHeader>
					<SheetTitle>{t.contacts.nouveauClient}</SheetTitle>
					<SheetDescription>
						{t.contacts.lAdresseEMailEstUnique}
					</SheetDescription>
				</SheetHeader>

				<form
					id="create-contact"
					className="flex-1 overflow-y-auto px-4"
					onSubmit={(event) => {
						event.preventDefault();
						create.mutate({
							firstName,
							lastName: lastName || undefined,
							gender,
							email: email || undefined,
							phone: phone || undefined,
						});
					}}
				>
					<FieldGroup>
						<Field>
							<FieldLabel htmlFor={firstNameId}>{t.contacts.prenom}</FieldLabel>
							<Input
								id={firstNameId}
								value={firstName}
								onChange={(event) => setFirstName(event.target.value)}
								autoComplete="off"
								required
							/>
						</Field>

						<Field>
							<FieldLabel htmlFor={lastNameId}>{t.contacts.nom}</FieldLabel>
							<Input
								id={lastNameId}
								value={lastName}
								onChange={(event) => setLastName(event.target.value)}
								autoComplete="off"
							/>
						</Field>

						<Field>
							<FieldLabel htmlFor="create-contact-gender">
								{t.contacts.sexe}
							</FieldLabel>
							<Select
								value={gender}
								onValueChange={(value) => setGender(value as "H" | "F")}
							>
								<SelectTrigger id="create-contact-gender">
									<SelectValue />
								</SelectTrigger>
								<SelectContent>
									<SelectItem value="H">{t.contacts.homme}</SelectItem>
									<SelectItem value="F">{t.contacts.femme}</SelectItem>
								</SelectContent>
							</Select>
						</Field>

						<Field>
							<FieldLabel htmlFor={phoneId}>{t.clients.telephone}</FieldLabel>
							<Input
								id={phoneId}
								type="tel"
								value={phone}
								onChange={(event) => setPhone(event.target.value)}
								onBlur={() => setCheckedPhone(phone.trim())}
								autoComplete="off"
							/>
						</Field>

						{existing ? (
							<Alert>
								<AlertDescription>
									{t.clients.ficheExistante(contactName(existing))}
								</AlertDescription>
								<Button
									type="button"
									variant="outline"
									size="sm"
									onClick={async () => {
										await setOpen(null);
										openRecord({ kind: "contact", id: existing.id });
									}}
								>
									{t.clients.ouvrirLaFiche}
								</Button>
							</Alert>
						) : null}

						<Field>
							<FieldLabel htmlFor={emailId}>{t.contacts.eMail}</FieldLabel>
							<Input
								id={emailId}
								type="email"
								value={email}
								onChange={(event) => setEmail(event.target.value)}
								autoComplete="off"
							/>
						</Field>
					</FieldGroup>
				</form>

				<SheetFooter>
					<Button
						type="submit"
						form="create-contact"
						disabled={create.isPending || firstName.trim() === ""}
					>
						{create.isPending ? <Spinner /> : null}
						{t.contacts.ajouterLeClient}
					</Button>
					<SheetClose asChild>
						<Button variant="outline">{t.contacts.annuler}</Button>
					</SheetClose>
				</SheetFooter>
			</SheetContent>
		</Sheet>
	);
}
