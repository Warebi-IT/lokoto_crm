"use client";

import { Button } from "@crm/ui/components/button";
import { Spinner } from "@crm/ui/components/spinner";
import { useMutation } from "@tanstack/react-query";
import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";
import { t } from "@/lib/i18n";
import { signOutAndRedirect } from "@/lib/sign-out";
import { useTRPC } from "@/lib/trpc/client";
import { workspaceUrl } from "@/lib/workspace-url";

export function InvitationActions({
	id,
	state,
	signedIn,
}: {
	id: string;
	state: string;
	signedIn: boolean;
}) {
	const trpc = useTRPC();
	const [leaving, setLeaving] = useState(false);
	const here = `/invitation/${encodeURIComponent(id)}`;
	const signInHref = `/sign-in?next=${encodeURIComponent(here)}`;

	const accept = useMutation(
		trpc.team.accept.mutationOptions({
			onSuccess: ({ slug }) => {
				toast.success(t.team.invitation.acceptee);
				window.location.assign(workspaceUrl(slug));
			},
			onError: (error) => toast.error(error.message),
		}),
	);

	const switchAccount = () => {
		setLeaving(true);
		signOutAndRedirect(signInHref).catch(() => setLeaving(false));
	};

	if (state === "valid" && !signedIn) {
		return (
			<Button asChild>
				<Link href={signInHref}>{t.team.invitation.seConnecter}</Link>
			</Button>
		);
	}

	if (state === "valid") {
		return (
			<Button
				disabled={accept.isPending || accept.isSuccess}
				onClick={() => accept.mutate({ id })}
			>
				{accept.isPending || accept.isSuccess ? (
					<Spinner data-icon="inline-start" />
				) : null}
				{t.team.invitation.accepter}
			</Button>
		);
	}

	if (state === "wrongEmail" || state === "unverified") {
		return (
			<Button disabled={leaving} onClick={switchAccount}>
				{leaving ? <Spinner data-icon="inline-start" /> : null}
				{t.team.invitation.changerDeCompte}
			</Button>
		);
	}

	if (state === "alreadyMember" || (state === "used" && signedIn)) {
		return (
			<Button asChild>
				<Link href="/">{t.team.invitation.ouvrirMonEspace}</Link>
			</Button>
		);
	}

	if (!signedIn) {
		return (
			<Button variant="outline" asChild>
				<Link href="/sign-in">{t.auth.connexion}</Link>
			</Button>
		);
	}

	return null;
}
