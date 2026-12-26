"use client";

import { signIn } from "@crm/auth/client";
import type { MailboxProviderId } from "@crm/auth/scopes";
import GoogleLogo from "@crm/ui/components/brand-logos/google";
import MicrosoftLogo from "@crm/ui/components/brand-logos/microsoft";
import { Button } from "@crm/ui/components/button";
import { Spinner } from "@crm/ui/components/spinner";
import { useState } from "react";
import { toast } from "sonner";
import { t } from "@/lib/i18n";

const PROVIDERS = {
	google: { label: t.auth.continuerAvecGoogle, Logo: GoogleLogo },
	microsoft: { label: t.auth.continuerAvecMicrosoft, Logo: MicrosoftLogo },
} as const satisfies Record<MailboxProviderId, unknown>;

export function SocialSignIn({
	provider,
	returnTo = "/",
}: {
	provider: MailboxProviderId;
	returnTo?: string;
}) {
	const [pending, setPending] = useState(false);

	const { label, Logo } = PROVIDERS[provider];

	function fail(message?: string) {
		setPending(false);
		toast.error(message ?? t.auth.impossibleDeJoindreLeServiceDe);
	}

	async function handleClick() {
		setPending(true);

		const origin = window.location.origin;

		const { error } = await signIn.social({
			provider,
			callbackURL: `${origin}${returnTo}`,
			errorCallbackURL: `${origin}/sign-in?next=${encodeURIComponent(returnTo)}`,
		});

		if (error) fail(error.message);
	}

	return (
		<Button
			className="w-full"
			disabled={pending}
			onClick={() => {
				handleClick().catch(() => fail());
			}}
			type="button"
			variant="outline"
		>
			{pending ? (
				<Spinner data-icon="inline-start" />
			) : (
				<Logo data-icon="inline-start" className="size-4" />
			)}
			{label}
		</Button>
	);
}
