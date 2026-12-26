import { signUpOpen } from "@crm/auth";
import { safeReturnPath } from "@crm/auth/return-path";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect, unstable_rethrow } from "next/navigation";
import { Suspense } from "react";
import { AuthHeading, AuthShell } from "@/components/auth-shell";
import { SignInMethods } from "@/components/sign-in/sign-in-methods";
import { t } from "@/lib/i18n";
import { getSession } from "@/lib/session";

export const metadata: Metadata = {
	title: t.auth.connexion,
};

export default function SignInPage({ searchParams }: PageProps<"/sign-in">) {
	return (
		<AuthShell>
			<AuthHeading
				title={t.auth.bonRetour}
				description={t.auth.connectezVousAvecVotreComptePour}
			/>
			<Suspense fallback={null}>
				<SignIn searchParams={searchParams} />
			</Suspense>
		</AuthShell>
	);
}

async function SignIn({
	searchParams,
}: Pick<PageProps<"/sign-in">, "searchParams">) {
	const [session, { method, next, error }] = await Promise.all([
		getSession().catch((error: unknown) => {
			unstable_rethrow(error);
			console.error("Sign-in: could not read the session.", error);
			return null;
		}),
		searchParams,
	]);

	const returnTo = safeReturnPath(typeof next === "string" ? next : null);

	if (session) {
		redirect(returnTo);
	}

	return (
		<>
			{error ? (
				<p role="alert" className="rounded-2xl bg-panel p-4">
					{t.inscription.connexionRefusee}
				</p>
			) : null}
			<SignInMethods
				returnTo={returnTo}
				method={typeof method === "string" ? method : undefined}
			/>
			{signUpOpen() ? (
				<p className="text-muted-foreground">
					{t.inscription.pasEncoreDeCompte}{" "}
					<Link
						href="/inscription"
						className="font-medium text-primary-text underline-offset-4 hover:underline"
					>
						{t.inscription.creerUnCompte}
					</Link>
				</p>
			) : null}
		</>
	);
}
