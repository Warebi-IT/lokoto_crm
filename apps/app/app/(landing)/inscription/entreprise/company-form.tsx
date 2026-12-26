"use client";

import ChevronDown from "@carbon/icons-react/es/ChevronDown";
import { Button } from "@crm/ui/components/button";
import { Checkbox } from "@crm/ui/components/checkbox";
import {
	Collapsible,
	CollapsibleContent,
	CollapsibleTrigger,
} from "@crm/ui/components/collapsible";
import {
	Field,
	FieldDescription,
	FieldError,
	FieldGroup,
	FieldLabel,
} from "@crm/ui/components/field";
import { Icon } from "@crm/ui/components/icon";
import { Input } from "@crm/ui/components/input";
import { Spinner } from "@crm/ui/components/spinner";
import { useMutation } from "@tanstack/react-query";
import Link from "next/link";
import { useId, useRef, useState } from "react";
import { t } from "@/lib/i18n";
import { useTRPC } from "@/lib/trpc/client";
import { workspaceUrl } from "@/lib/workspace-url";

type FieldKey = "name" | "city" | "phone" | "terms";

const PHONE_PATTERN = /^[+0-9 ().-]{7,24}$/;

const copy = t.inscription.entrepriseForm;

export function CompanyForm() {
	const trpc = useTRPC();
	const id = useId();
	const refs = {
		name: useRef<HTMLInputElement>(null),
		city: useRef<HTMLInputElement>(null),
		phone: useRef<HTMLInputElement>(null),
		terms: useRef<HTMLButtonElement>(null),
	};

	const [values, setValues] = useState({
		name: "",
		city: "",
		phone: "",
		ninea: "",
		rccm: "",
	});
	const [terms, setTerms] = useState(false);
	const [errors, setErrors] = useState<Partial<Record<FieldKey, string>>>({});
	const [failure, setFailure] = useState<string | null>(null);

	const create = useMutation(
		trpc.workspace.create.mutationOptions({
			onSuccess: ({ slug }) => window.location.assign(workspaceUrl(slug)),
			onError: (error) => setFailure(error.message || copy.erreur),
		}),
	);

	const busy = create.isPending || create.isSuccess;

	const validate = (): Partial<Record<FieldKey, string>> => {
		const found: Partial<Record<FieldKey, string>> = {};
		const name = values.name.trim();
		if (name.length < 2 || name.length > 120) found.name = copy.nomInvalide;
		if (!values.city.trim()) found.city = copy.villeInvalide;
		if (!PHONE_PATTERN.test(values.phone.trim()))
			found.phone = copy.telephoneInvalide;
		if (!terms) found.terms = copy.conditionsRequises;
		return found;
	};

	const field = (
		key: "name" | "city" | "phone",
		label: string,
		props: React.ComponentProps<typeof Input>,
	) => {
		const error = errors[key];
		const errorId = `${id}-${key}-error`;
		return (
			<Field data-invalid={error ? true : undefined}>
				<FieldLabel htmlFor={`${id}-${key}`}>{label}</FieldLabel>
				<Input
					ref={refs[key]}
					id={`${id}-${key}`}
					value={values[key]}
					aria-invalid={error ? true : undefined}
					aria-describedby={error ? errorId : undefined}
					disabled={busy}
					onChange={(event) =>
						setValues({ ...values, [key]: event.target.value })
					}
					{...props}
				/>
				{error ? <FieldError id={errorId}>{error}</FieldError> : null}
			</Field>
		);
	};

	return (
		<form
			noValidate
			className="flex flex-col gap-6"
			onSubmit={(event) => {
				event.preventDefault();
				setFailure(null);
				const found = validate();
				setErrors(found);
				const first = (["name", "city", "phone", "terms"] as const).find(
					(key) => found[key],
				);
				if (first) {
					refs[first].current?.focus();
					return;
				}
				create.mutate({
					name: values.name.trim(),
					city: values.city.trim(),
					phone: values.phone.trim(),
					termsAccepted: true,
					...(values.ninea.trim() ? { ninea: values.ninea.trim() } : {}),
					...(values.rccm.trim() ? { rccm: values.rccm.trim() } : {}),
				});
			}}
		>
			<FieldGroup>
				{field("name", copy.nom, {
					autoComplete: "organization",
					placeholder: copy.nomExemple,
					maxLength: 120,
				})}
				{field("city", copy.ville, {
					autoComplete: "address-level2",
					placeholder: copy.villeExemple,
					maxLength: 80,
				})}
				{field("phone", copy.telephone, {
					type: "tel",
					inputMode: "tel",
					autoComplete: "tel",
					placeholder: copy.telephoneExemple,
					maxLength: 24,
				})}

				<Collapsible className="flex flex-col gap-4">
					<CollapsibleTrigger asChild>
						<Button
							type="button"
							variant="ghost"
							className="group w-fit px-0 hover:bg-transparent"
						>
							{copy.identifiants}
							<Icon
								icon={ChevronDown}
								data-icon="inline-end"
								className="transition-transform duration-150 group-data-[state=open]:rotate-180 motion-reduce:transition-none"
							/>
						</Button>
					</CollapsibleTrigger>
					<CollapsibleContent className="flex flex-col gap-4">
						<FieldDescription>{copy.identifiantsAide}</FieldDescription>
						{(["ninea", "rccm"] as const).map((key) => (
							<Field key={key}>
								<FieldLabel htmlFor={`${id}-${key}`}>{copy[key]}</FieldLabel>
								<Input
									id={`${id}-${key}`}
									value={values[key]}
									maxLength={40}
									autoComplete="off"
									disabled={busy}
									onChange={(event) =>
										setValues({ ...values, [key]: event.target.value })
									}
								/>
							</Field>
						))}
					</CollapsibleContent>
				</Collapsible>

				<Field
					orientation="horizontal"
					data-invalid={errors.terms ? true : undefined}
				>
					<Checkbox
						ref={refs.terms}
						id={`${id}-terms`}
						checked={terms}
						disabled={busy}
						aria-invalid={errors.terms ? true : undefined}
						aria-describedby={errors.terms ? `${id}-terms-error` : undefined}
						onCheckedChange={(checked) => setTerms(checked === true)}
					/>
					<div className="flex flex-col gap-1">
						<FieldLabel htmlFor={`${id}-terms`} className="font-normal">
							<span>
								{copy.conditionsAvant}
								<Link
									href="/conditions"
									target="_blank"
									className="font-medium text-primary-text underline"
								>
									{copy.conditions}
								</Link>
								{copy.conditionsEntre}
								<Link
									href="/confidentialite"
									target="_blank"
									className="font-medium text-primary-text underline"
								>
									{copy.confidentialite}
								</Link>
								{copy.conditionsApres}
							</span>
						</FieldLabel>
						{errors.terms ? (
							<FieldError id={`${id}-terms-error`}>{errors.terms}</FieldError>
						) : null}
					</div>
				</Field>
			</FieldGroup>

			{failure ? (
				<p role="alert" className="text-destructive-text">
					{failure}
				</p>
			) : null}

			<Button type="submit" disabled={busy}>
				{busy ? <Spinner data-icon="inline-start" /> : null}
				{copy.creer}
			</Button>
		</form>
	);
}
