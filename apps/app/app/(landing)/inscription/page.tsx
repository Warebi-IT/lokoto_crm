import { signUpOpen } from "@crm/auth";
import { Button } from "@crm/ui/components/button";
import type { Metadata } from "next";
import Link from "next/link";
import { unstable_rethrow } from "next/navigation";
import { Suspense } from "react";
import {
	AccountChoice,
	SignInLink,
} from "@/components/inscription/account-choice";
import { InscriptionShell } from "@/components/inscription/inscription-shell";
import { SignInMethods } from "@/components/sign-in/sign-in-methods";
import { t } from "@/lib/i18n";
import { CREATE_COMPANY_PATH } from "@/lib/onboarding";
import { getSession } from "@/lib/session";

export const metadata: Metadata = {
	title: t.inscription.titrePage,
	description: t.inscription.promesse,
};

export default function InscriptionPage({
	searchParams,
}: PageProps<"/inscription">) {
	const open = signUpOpen();

	return (
		<InscriptionShell
			cta={
				open ? (
					<Button asChild className="w-full sm:w-auto">
						<Link href="#choix">{t.inscription.creerMonCompte}</Link>
					</Button>
				) : null
			}
		>
			{open ? (
				<Suspense fallback={null}>
					<OpenPanel searchParams={searchParams} />
				</Suspense>
			) : (
				<ClosedPanel />
			)}
		</InscriptionShell>
	);
}

function ClosedPanel() {
	return (
		<>
			<div className="flex flex-col gap-1">
				<h2 className="font-semibold text-xl leading-8">
					{t.inscription.fermeTitre}
				</h2>
				<p className="text-muted-foreground">{t.inscription.fermeAide}</p>
			</div>
			<SignInLink />
		</>
	);
}

async function OpenPanel({
	searchParams,
}: Pick<PageProps<"/inscription">, "searchParams">) {
	const [{ etape }, session] = await Promise.all([
		searchParams,
		getSession().catch((error: unknown) => {
			unstable_rethrow(error);
			return null;
		}),
	]);

	if (etape === "connexion" && !session) {
		return (
			<>
				<div className="flex flex-col gap-1">
					<h2 className="font-semibold text-xl leading-8">
						{t.inscription.connexionTitre}
					</h2>
					<p className="text-muted-foreground">{t.inscription.connexionAide}</p>
				</div>
				<SignInMethods returnTo={CREATE_COMPANY_PATH} />
				<Link
					href="/inscription#choix"
					className="w-fit font-medium text-primary-text underline-offset-4 hover:underline"
				>
					{t.inscription.retourAuChoix}
				</Link>
			</>
		);
	}

	return (
		<>
			<AccountChoice
				companyHref={
					session ? CREATE_COMPANY_PATH : "/inscription?etape=connexion#choix"
				}
			/>
			{session ? null : <SignInLink />}
		</>
	);
}
