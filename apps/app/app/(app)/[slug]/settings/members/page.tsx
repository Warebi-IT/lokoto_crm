import { can } from "@crm/auth/permissions";
import type { Metadata } from "next";
import { Suspense } from "react";
import {
	PageShell,
	PageShellContent,
	PageShellDescription,
	PageShellHeader,
	PageShellHeading,
	PageShellLoading,
	PageShellTitle,
} from "@/components/page-shell";
import { t } from "@/lib/i18n";
import { requireSession } from "@/lib/session";
import { HydrateClient } from "@/lib/trpc/hydrate";
import { getServerQueryClient, getServerTrpc } from "@/lib/trpc/server";
import { InviteDialog } from "./invite-dialog";
import { membersSearchParams } from "./members-search-params";
import { MembersTable } from "./members-table";
import { PendingInvitations } from "./pending-invitations";

export const metadata: Metadata = {
	title: t.settings.membres,
};

export default function MembersSettingsPage({
	searchParams,
}: PageProps<"/[slug]/settings/members">) {
	return (
		<PageShell className="min-h-0">
			<PageShellHeader>
				<PageShellHeading>
					<PageShellTitle>{t.settings.membres}</PageShellTitle>
					<PageShellDescription>
						{t.settings.toutesLesPersonnesQuiOntAcces}
					</PageShellDescription>
				</PageShellHeading>
			</PageShellHeader>

			<PageShellContent className="min-h-0">
				<Suspense fallback={<PageShellLoading />}>
					<Members searchParams={searchParams} />
				</Suspense>
			</PageShellContent>
		</PageShell>
	);
}

async function Members({
	searchParams,
}: Pick<PageProps<"/[slug]/settings/members">, "searchParams">) {
	await requireSession();

	const values = await membersSearchParams.load(searchParams);

	const trpc = getServerTrpc();
	const queryClient = getServerQueryClient();

	const [workspace] = await Promise.all([
		queryClient.fetchQuery(trpc.workspace.get.queryOptions()),
		queryClient.prefetchQuery(
			trpc.workspace.members.queryOptions(membersSearchParams.toInput(values)),
		),
	]);
	const manager = can(workspace.viewerRole, "team.manage");
	if (manager) {
		await queryClient.prefetchQuery(trpc.team.invitations.queryOptions());
	}

	return (
		<HydrateClient>
			<div className="flex min-h-0 flex-col gap-8">
				{manager ? (
					<div className="flex justify-end">
						<InviteDialog organization={workspace.name} />
					</div>
				) : null}
				<MembersTable />
				{manager ? <PendingInvitations /> : null}
			</div>
		</HydrateClient>
	);
}
