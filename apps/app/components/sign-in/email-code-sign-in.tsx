"use client";

import { authClient } from "@crm/auth/client";
import { Button } from "@crm/ui/components/button";
import {
	Field,
	FieldDescription,
	FieldError,
	FieldGroup,
	FieldLabel,
} from "@crm/ui/components/field";
import { Input } from "@crm/ui/components/input";
import { Spinner } from "@crm/ui/components/spinner";
import { useEffect, useId, useRef, useState } from "react";
import { toast } from "sonner";
import { t } from "@/lib/i18n";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const RESEND_AFTER_S = 60;
const CODE_LENGTH = 6;

type AuthError = { status?: number; code?: string; message?: string } | null;

function sendError(error: AuthError): string {
	if (error?.status === 429 || error?.status === 403) {
		return error.message ?? t.inscription.code.erreur;
	}
	return t.inscription.code.erreur;
}

function codeError(error: AuthError): string {
	if (error?.code === "TOO_MANY_ATTEMPTS")
		return t.inscription.code.tropDEssais;
	if (error?.status === 403 || error?.status === 429) {
		return error.message ?? t.inscription.code.faux;
	}
	return t.inscription.code.faux;
}

export function EmailCodeSignIn({ returnTo = "/" }: { returnTo?: string }) {
	const emailId = useId();
	const emailErrorId = useId();
	const codeId = useId();
	const codeHelpId = useId();
	const codeErrorId = useId();
	const emailRef = useRef<HTMLInputElement>(null);
	const codeRef = useRef<HTMLInputElement>(null);

	const [step, setStep] = useState<"email" | "code">("email");
	const [email, setEmail] = useState("");
	const [code, setCode] = useState("");
	const [error, setError] = useState<string | null>(null);
	const [pending, setPending] = useState(false);
	const [wait, setWait] = useState(0);

	useEffect(() => {
		if (wait <= 0) return;
		const timer = window.setTimeout(() => setWait((value) => value - 1), 1000);
		return () => window.clearTimeout(timer);
	}, [wait]);

	useEffect(() => {
		if (step === "code") codeRef.current?.focus();
	}, [step]);

	const send = async (again: boolean) => {
		const address = email.trim();
		if (!EMAIL_PATTERN.test(address)) {
			setError(t.inscription.code.emailInvalide);
			emailRef.current?.focus();
			return;
		}

		setPending(true);
		setError(null);
		try {
			const { error: failure } = await authClient.emailOtp.sendVerificationOtp({
				email: address,
				type: "sign-in",
			});
			if (failure) {
				const message = sendError(failure);
				if (again) toast.error(message);
				else {
					setError(message);
					emailRef.current?.focus();
				}
				return;
			}
			setEmail(address);
			setWait(RESEND_AFTER_S);
			setStep("code");
			if (again) toast.success(t.inscription.code.renvoye);
		} catch {
			const message = t.inscription.code.erreur;
			if (again) toast.error(message);
			else setError(message);
		} finally {
			setPending(false);
		}
	};

	const verify = async () => {
		const otp = code.replace(/\D/g, "");
		if (otp.length !== CODE_LENGTH) {
			setError(t.inscription.code.incomplet);
			codeRef.current?.focus();
			return;
		}

		setPending(true);
		setError(null);
		try {
			const { error: failure } = await authClient.signIn.emailOtp({
				email,
				otp,
			});
			if (failure) {
				setError(codeError(failure));
				setPending(false);
				codeRef.current?.focus();
				return;
			}
			window.location.assign(returnTo);
		} catch {
			setError(t.inscription.code.erreur);
			setPending(false);
		}
	};

	if (step === "email") {
		return (
			<form
				noValidate
				className="flex flex-col gap-4"
				onSubmit={(event) => {
					event.preventDefault();
					void send(false);
				}}
			>
				<Field data-invalid={error ? true : undefined}>
					<FieldLabel htmlFor={emailId}>{t.inscription.code.email}</FieldLabel>
					<Input
						ref={emailRef}
						id={emailId}
						type="email"
						inputMode="email"
						autoComplete="email"
						autoCapitalize="off"
						spellCheck={false}
						placeholder={t.inscription.code.emailExemple}
						value={email}
						aria-invalid={error ? true : undefined}
						aria-describedby={error ? emailErrorId : undefined}
						disabled={pending}
						onChange={(event) => setEmail(event.target.value)}
					/>
					{error ? <FieldError id={emailErrorId}>{error}</FieldError> : null}
				</Field>
				<Button type="submit" variant="outline" disabled={pending}>
					{pending ? <Spinner data-icon="inline-start" /> : null}
					{t.inscription.code.recevoir}
				</Button>
			</form>
		);
	}

	return (
		<form
			noValidate
			className="flex flex-col gap-4"
			onSubmit={(event) => {
				event.preventDefault();
				void verify();
			}}
		>
			<FieldGroup>
				<Field data-invalid={error ? true : undefined}>
					<FieldLabel htmlFor={codeId}>{t.inscription.code.champ}</FieldLabel>
					<FieldDescription id={codeHelpId}>
						{t.inscription.code.envoye(email)}
					</FieldDescription>
					<Input
						ref={codeRef}
						id={codeId}
						name="code"
						inputMode="numeric"
						autoComplete="one-time-code"
						pattern="[0-9]*"
						maxLength={CODE_LENGTH}
						className="font-numeric text-lg tracking-widest"
						value={code}
						aria-invalid={error ? true : undefined}
						aria-describedby={
							error ? `${codeHelpId} ${codeErrorId}` : codeHelpId
						}
						disabled={pending}
						onChange={(event) => {
							const digits = event.target.value
								.replace(/\D/g, "")
								.slice(0, CODE_LENGTH);
							setCode(digits);
						}}
						onPaste={(event) => {
							const digits = event.clipboardData
								.getData("text")
								.replace(/\D/g, "")
								.slice(0, CODE_LENGTH);
							if (digits) {
								event.preventDefault();
								setCode(digits);
							}
						}}
					/>
					{error ? <FieldError id={codeErrorId}>{error}</FieldError> : null}
				</Field>
			</FieldGroup>

			<Button type="submit" disabled={pending}>
				{pending ? <Spinner data-icon="inline-start" /> : null}
				{t.inscription.code.seConnecter}
			</Button>

			<div className="flex flex-wrap gap-2">
				<Button
					type="button"
					variant="ghost"
					disabled={pending || wait > 0}
					onClick={() => void send(true)}
				>
					{wait > 0
						? t.inscription.code.renvoyerDans(wait)
						: t.inscription.code.renvoyer}
				</Button>
				<Button
					type="button"
					variant="ghost"
					disabled={pending}
					onClick={() => {
						setStep("email");
						setCode("");
						setError(null);
					}}
				>
					{t.inscription.code.modifier}
				</Button>
			</div>
		</form>
	);
}
