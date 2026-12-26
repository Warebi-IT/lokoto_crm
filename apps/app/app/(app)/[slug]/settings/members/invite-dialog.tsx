"use client";

import Chat from "@carbon/icons-react/es/Chat";
import Copy from "@carbon/icons-react/es/Copy";
import UserFollow from "@carbon/icons-react/es/UserFollow";
import { Button } from "@crm/ui/components/button";
import { ChoiceCard, ChoiceCards } from "@crm/ui/components/choice-cards";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
	DialogTrigger,
} from "@crm/ui/components/dialog";
import {
	Field,
	FieldError,
	FieldGroup,
	FieldLabel,
	FieldLegend,
	FieldSet,
} from "@crm/ui/components/field";
import { Icon } from "@crm/ui/components/icon";
import { Input } from "@crm/ui/components/input";
import { Spinner } from "@crm/ui/components/spinner";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useId, useRef, useState } from "react";
import { toast } from "sonner";
import { t } from "@/lib/i18n";
import { useTRPC } from "@/lib/trpc/client";
import type { RouterOutputs } from "@/lib/trpc/types";

type Sent = RouterOutputs["team"]["invite"];
type InvitedRole = "admin" | "member";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function whatsappLink(organization: string, link: string): string {
	return `https://wa.me/?text=${encodeURIComponent(
		t.team.messageWhatsapp(organization, link),
	)}`;
}

export function copyInvitationLink(link: string) {
	navigator.clipboard
		.writeText(link)
		.then(() => toast.success(t.team.lienCopie))
		.catch(() => toast.error(t.team.copieImpossible));
}

export function InviteDialog({ organization }: { organization: string }) {
	const trpc = useTRPC();
	const queryClient = useQueryClient();
	const emailId = useId();
	const errorId = useId();
	const linkId = useId();
	const emailRef = useRef<HTMLInputElement>(null);

	const [open, setOpen] = useState(false);
	const [email, setEmail] = useState("");
	const [role, setRole] = useState<InvitedRole>("member");
	const [error, setError] = useState<string | null>(null);
	const [sent, setSent] = useState<Sent | null>(null);

	const invite = useMutation(
		trpc.team.invite.mutationOptions({
			onSuccess: async (result) => {
				setSent(result);
				await queryClient.invalidateQueries({
					queryKey: trpc.team.invitations.queryKey(),
				});
			},
			onError: (failure) => {
				setError(failure.message);
				emailRef.current?.focus();
			},
		}),
	);

	const reset = () => {
		setEmail("");
		setRole("member");
		setError(null);
		setSent(null);
		invite.reset();
	};

	return (
		<Dialog
			open={open}
			onOpenChange={(next) => {
				setOpen(next);
				if (!next) reset();
			}}
		>
			<DialogTrigger asChild>
				<Button>
					<Icon icon={UserFollow} data-icon="inline-start" />
					{t.team.inviter}
				</Button>
			</DialogTrigger>

			<DialogContent>
				{sent ? (
					<>
						<DialogHeader>
							<DialogTitle>
								{sent.emailSent
									? t.team.envoyee(sent.email)
									: t.team.creee(sent.email)}
							</DialogTitle>
							<DialogDescription>
								{sent.emailSent ? null : `${t.team.sansEmail} `}
								{t.team.rappel(sent.email)}
							</DialogDescription>
						</DialogHeader>

						<Field>
							<FieldLabel htmlFor={linkId}>{t.team.lien}</FieldLabel>
							<Input
								id={linkId}
								readOnly
								value={sent.link}
								className="font-numeric"
								onFocus={(event) => event.currentTarget.select()}
							/>
						</Field>

						<div className="flex flex-wrap gap-2">
							<Button
								type="button"
								variant="outline"
								onClick={() => copyInvitationLink(sent.link)}
							>
								<Icon icon={Copy} data-icon="inline-start" />
								{t.team.copierLeLien}
							</Button>
							<Button variant="outline" asChild>
								<a
									href={whatsappLink(organization, sent.link)}
									target="_blank"
									rel="noopener noreferrer"
								>
									<Icon icon={Chat} data-icon="inline-start" />
									{t.team.partagerWhatsapp}
								</a>
							</Button>
						</div>

						<DialogFooter>
							<Button type="button" variant="ghost" onClick={reset}>
								{t.team.inviterUnAutre}
							</Button>
							<Button type="button" onClick={() => setOpen(false)}>
								{t.team.fermer}
							</Button>
						</DialogFooter>
					</>
				) : (
					<form
						noValidate
						className="flex flex-col gap-6"
						onSubmit={(event) => {
							event.preventDefault();
							const value = email.trim();
							if (!EMAIL_PATTERN.test(value)) {
								setError(t.team.emailInvalide);
								emailRef.current?.focus();
								return;
							}
							setError(null);
							invite.mutate({ email: value, role });
						}}
					>
						<DialogHeader>
							<DialogTitle>{t.team.inviterTitre}</DialogTitle>
							<DialogDescription>{t.team.inviterAide}</DialogDescription>
						</DialogHeader>

						<FieldGroup>
							<Field data-invalid={error ? true : undefined}>
								<FieldLabel htmlFor={emailId}>{t.team.email}</FieldLabel>
								<Input
									ref={emailRef}
									id={emailId}
									type="email"
									inputMode="email"
									autoComplete="off"
									autoCapitalize="off"
									spellCheck={false}
									placeholder={t.team.emailExemple}
									value={email}
									aria-invalid={error ? true : undefined}
									aria-describedby={error ? errorId : undefined}
									disabled={invite.isPending}
									onChange={(event) => setEmail(event.target.value)}
								/>
								{error ? <FieldError id={errorId}>{error}</FieldError> : null}
							</Field>

							<FieldSet>
								<FieldLegend variant="label">{t.team.role}</FieldLegend>
								<ChoiceCards
									value={role}
									onValueChange={(value) => setRole(value as InvitedRole)}
									className="grid-cols-1 sm:grid-cols-2"
									disabled={invite.isPending}
								>
									{(["member", "admin"] as const).map((value) => (
										<ChoiceCard
											key={value}
											value={value}
											title={t.team.roles[value]}
											description={t.team.rolesAide[value]}
										/>
									))}
								</ChoiceCards>
							</FieldSet>
						</FieldGroup>

						<DialogFooter>
							<Button type="submit" disabled={invite.isPending}>
								{invite.isPending ? <Spinner data-icon="inline-start" /> : null}
								{t.team.envoyer}
							</Button>
						</DialogFooter>
					</form>
				)}
			</DialogContent>
		</Dialog>
	);
}
