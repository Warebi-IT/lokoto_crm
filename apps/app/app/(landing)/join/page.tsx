import ArrowRight from "@carbon/icons-react/es/ArrowRight";
import { mayCreateOrganization } from "@crm/auth";
import { Button } from "@crm/ui/components/button";
import { Icon } from "@crm/ui/components/icon";
import type { Metadata } from "next";
import Link from "next/link";
import { unstable_rethrow } from "next/navigation";
import { AuthHeading, AuthShell } from "@/components/auth-shell";
import { t } from "@/lib/i18n";
import { CREATE_COMPANY_PATH } from "@/lib/onboarding";
import { requireSession } from "@/lib/session";
import { getServerQueryClient, getServerTrpc } from "@/lib/trpc/server";

export const metadata: Metadata = {
	title: t.auth.aucuneEntreprise,
};

export const instant = false;

async function myInvitations() {
	try {
		return await getServerQueryClient().fetchQuery(
			getServerTrpc().team.myInvitations.queryOptions(),
		);
	} catch (error) {
		unstable_rethrow(error);
		console.error("Join: could not read the invitations.", error);
		return [];
	}
}

export default async function JoinPage() {
	const session = await requireSession();
	const invitations = await myInvitations();
	const mayCreate = mayCreateOrganization(session.user.email);

	if (invitations.length === 0 && !mayCreate) {
		return (
			<AuthShell>
				<AuthHeading
					title={t.auth.aucuneEntreprise}
					description={t.auth.compteSansEntreprise}
				/>
			</AuthShell>
		);
	}

	if (invitations.length === 0) {
		return (
			<AuthShell>
				<AuthHeading
					title={t.auth.aucuneEntreprise}
					description={t.team.sansEntreprise.creerSeul}
				/>
				<Button asChild>
					<Link href={CREATE_COMPANY_PATH}>{t.team.sansEntreprise.creer}</Link>
				</Button>
			</AuthShell>
		);
	}

	return (
		<AuthShell>
			<AuthHeading
				title={t.team.sansEntreprise.invitations}
				description={t.team.sansEntreprise.invitationsAide}
			/>
			<ul className="flex flex-col gap-2">
				{invitations.map((invitation) => (
					<li key={invitation.id}>
						<Link
							href={`/invitation/${encodeURIComponent(invitation.id)}`}
							className="flex min-h-16 items-center justify-between gap-4 rounded-2xl bg-panel px-4 py-2 outline-hidden hover:bg-muted focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-ring focus-visible:outline-offset-2"
						>
							<span className="flex min-w-0 flex-col">
								<span className="truncate font-medium">
									{t.team.sansEntreprise.rejoindre(invitation.organizationName)}
								</span>
								<span className="text-muted-foreground">
									{t.team.roleName(invitation.role)}
								</span>
							</span>
							<Icon icon={ArrowRight} className="shrink-0 text-primary-text" />
						</Link>
					</li>
				))}
			</ul>
			{mayCreate ? (
				<Button variant="outline" asChild>
					<Link href={CREATE_COMPANY_PATH}>{t.team.sansEntreprise.creer}</Link>
				</Button>
			) : null}
		</AuthShell>
	);
}
