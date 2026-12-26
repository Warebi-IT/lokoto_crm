import type { MailboxProviderId } from "@crm/auth/scopes";
import { Separator } from "@crm/ui/components/separator";
import { unstable_rethrow } from "next/navigation";
import { AuthHeading } from "@/components/auth-shell";
import { t } from "@/lib/i18n";
import { getServerQueryClient, getServerTrpc } from "@/lib/trpc/server";
import { EmailCodeSignIn } from "./email-code-sign-in";
import { SocialSignIn } from "./social-sign-in";
import { type SsoProvider, SsoSignIn } from "./sso-sign-in";

type SignInOptions = {
	google: boolean;
	microsoft: boolean;
	emailCode: boolean;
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

export async function SignInMethods({
	returnTo,
	method,
}: {
	returnTo: string;
	method?: string;
}) {
	const options = await signInOptions();

	const configured: MailboxProviderId[] = [];
	if (options?.google ?? true) configured.push("google");
	if (options?.microsoft ?? false) configured.push("microsoft");

	const providers = options?.providers ?? [];
	const emailCode = options?.emailCode ?? false;

	const insisted = configured.find((provider) => provider === method);
	const showSso = providers.length > 0 && insisted === undefined;
	const social =
		insisted !== undefined
			? [insisted]
			: providers.length === 0
				? configured
				: [];

	if (!showSso && social.length === 0 && !emailCode) {
		return (
			<>
				<AuthHeading
					title={t.auth.aucunMoyenDeConnexion}
					description={t.auth.aucuneMethodeDeConnexionNEst}
				/>
				<p className="text-muted-foreground">
					{t.auth.definissezGoogleClientIdEtGoogle}
				</p>
			</>
		);
	}

	const hasButtons = showSso || social.length > 0;

	return (
		<div className="flex flex-col gap-4">
			{showSso ? <SsoSignIn providers={providers} returnTo={returnTo} /> : null}
			{social.map((provider) => (
				<SocialSignIn key={provider} provider={provider} returnTo={returnTo} />
			))}
			{hasButtons && emailCode ? (
				<div className="flex items-center gap-4 text-muted-foreground">
					<Separator className="flex-1" />
					<span>{t.inscription.ou}</span>
					<Separator className="flex-1" />
				</div>
			) : null}
			{emailCode ? <EmailCodeSignIn returnTo={returnTo} /> : null}
		</div>
	);
}
