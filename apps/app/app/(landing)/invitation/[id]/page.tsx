import type { Metadata } from "next";
import { unstable_rethrow } from "next/navigation";
import { AuthHeading, AuthShell } from "@/components/auth-shell";
import { t } from "@/lib/i18n";
import { getSession } from "@/lib/session";
import { getServerQueryClient, getServerTrpc } from "@/lib/trpc/server";
import { InvitationActions } from "./invitation-actions";

export const metadata: Metadata = {
	title: t.team.invitation.introuvable,
	robots: { index: false },
};

export const instant = false;

async function readInvitation(id: string) {
	try {
		return await getServerQueryClient().fetchQuery(
			getServerTrpc().team.invitation.queryOptions({ id }),
		);
	} catch (error) {
		unstable_rethrow(error);
		console.error("Invitation: could not read the invitation.", error);
		return null;
	}
}

export default async function InvitationPage({
	params,
}: PageProps<"/invitation/[id]">) {
	const { id } = await params;
	const [invitation, session] = await Promise.all([
		readInvitation(id),
		getSession().catch((error: unknown) => {
			unstable_rethrow(error);
			return null;
		}),
	]);

	if (!invitation) {
		return (
			<AuthShell>
				<AuthHeading
					title={t.team.invitation.chargementImpossible}
					description={t.team.invitation.introuvableAide}
				/>
			</AuthShell>
		);
	}

	const copy = screenFor(invitation, session !== null);

	return (
		<AuthShell>
			<AuthHeading title={copy.title} description={copy.description} />
			<InvitationActions
				id={id}
				state={invitation.state}
				signedIn={session !== null}
			/>
		</AuthShell>
	);
}

function screenFor(
	invitation: {
		state: string;
		organizationName: string | null;
		role: string | null;
		signedInEmail: string | null;
	},
	signedIn: boolean,
): { title: string; description: string } {
	const copy = t.team.invitation;
	const organization = invitation.organizationName ?? "";

	switch (invitation.state) {
		case "valid":
			return {
				title: copy.titre(organization),
				description: signedIn
					? copy.roleOffert(t.team.roleName(invitation.role ?? "member"))
					: `${copy.roleOffert(t.team.roleName(invitation.role ?? "member"))} ${copy.connectezVous}`,
			};
		case "expired":
			return { title: copy.expiree, description: copy.expireeAide };
		case "cancelled":
			return { title: copy.annulee, description: copy.annuleeAide };
		case "used":
			return { title: copy.utilisee, description: copy.utiliseeAide };
		case "wrongEmail":
			return {
				title: copy.mauvaiseAdresse,
				description: copy.mauvaiseAdresseAide(invitation.signedInEmail ?? ""),
			};
		case "unverified":
			return { title: copy.nonVerifiee, description: copy.nonVerifieeAide };
		case "alreadyMember":
			return { title: copy.dejaMembre, description: copy.dejaMembreAide };
		default:
			return { title: copy.introuvable, description: copy.introuvableAide };
	}
}
