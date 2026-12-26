import { safeReturnPath } from "@crm/auth/return-path";
import type { MailboxProviderId } from "@crm/auth/scopes";
import type { Metadata } from "next";
import { redirect, unstable_rethrow } from "next/navigation";
import { Suspense } from "react";
import { AuthHeading, AuthShell } from "@/components/auth-shell";
import { t } from "@/lib/i18n";
import { getSession } from "@/lib/session";
import { getServerQueryClient, getServerTrpc } from "@/lib/trpc/server";
import { SocialSignIn } from "./social-sign-in";
import { type SsoProvider, SsoSignIn } from "./sso-sign-in";

export const metadata: Metadata = {
	title: t.auth.connexion,
};

type SignInOptions = {
	google: boolean;
	microsoft: boolean;
	providers: SsoProvider[];
};

async function signInOptions(): Promise<SignInOptions | null> {
	try {
		return await getServerQueryClient().fetchQuery(
			getServerTrpc().sso.signInOptions.queryOptions(),
		);
	} catch (error) {
		unstable_rethrow(error);
		console.error("Sign-in: could not read the sign-in options.", error);
		return null;
	}
}

export default function SignInPage({ searchParams }: PageProps<"/sign-in">) {
	return (
		<AuthShell>
			<Suspense
				fallback={
					<AuthHeading
						title={t.auth.bonRetour}
						description={t.auth.connectezVousAvecVotreComptePour}
					/>
				}
			>
				<SignIn searchParams={searchParams} />
			</Suspense>
		</AuthShell>
	);
}

async function SignIn({
	searchParams,
}: Pick<PageProps<"/sign-in">, "searchParams">) {
	const [session, options, { method, next }] = await Promise.all([
		getSession().catch((error: unknown) => {
			unstable_rethrow(error);
			console.error("Sign-in: could not read the session.", error);
			return null;
		}),
		signInOptions(),
		searchParams,
	]);

	const returnTo = safeReturnPath(typeof next === "string" ? next : null);

	if (session) {
		redirect(returnTo);
	}

	const configured: MailboxProviderId[] = [];
	if (options?.google ?? true) configured.push("google");
	if (options?.microsoft ?? false) configured.push("microsoft");

	const providers = options?.providers ?? [];

	const insisted = configured.find((provider) => provider === method);
	const showSso = providers.length > 0 && insisted === undefined;
	const social =
		insisted !== undefined
			? [insisted]
			: providers.length === 0
				? configured
				: [];

	if (!showSso && social.length === 0) {
		return (
			<>
				<AuthHeading
					title={t.auth.aucunMoyenDeConnexion}
					description={t.auth.aucuneMethodeDeConnexionNEst}
				/>

				<p className="text-center text-muted-foreground text-sm/5">
					{t.auth.definissezGoogleClientIdEtGoogle}
				</p>
			</>
		);
	}

	return (
		<>
			<AuthHeading
				title={t.auth.bonRetour}
				description={t.auth.connectezVousAvecVotreComptePour}
			/>

			{showSso ? <SsoSignIn providers={providers} returnTo={returnTo} /> : null}
			{social.map((provider) => (
				<SocialSignIn key={provider} provider={provider} returnTo={returnTo} />
			))}
		</>
	);
}
