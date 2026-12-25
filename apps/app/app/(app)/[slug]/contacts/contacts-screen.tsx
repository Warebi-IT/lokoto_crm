import { Suspense } from "react";
import {
	PageShell,
	PageShellActions,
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
import { contactsSearchParams } from "./contacts-search-params";
import { ContactsSplit, ContactsSummary } from "./contacts-split";
import { CreateContactSheet } from "./create-contact-sheet";

type SearchParams = PageProps<"/[slug]/contacts">["searchParams"];

export function ContactsScreen({
	searchParams,
	selectedId,
}: {
	searchParams: SearchParams;
	selectedId?: Promise<string>;
}) {
	return (
		<PageShell>
			<PageShellHeader>
				<PageShellHeading>
					<PageShellTitle>{t.contacts.clients}</PageShellTitle>
					<PageShellDescription>
						<Suspense fallback={null}>
							<Summary searchParams={searchParams} />
						</Suspense>
					</PageShellDescription>
				</PageShellHeading>
				<PageShellActions>
					<CreateContactSheet />
				</PageShellActions>
			</PageShellHeader>

			<PageShellContent>
				<Suspense fallback={<PageShellLoading />}>
					<Contacts searchParams={searchParams} selectedId={selectedId} />
				</Suspense>
			</PageShellContent>
		</PageShell>
	);
}

async function prefetchList(searchParams: SearchParams) {
	const [, values] = await Promise.all([
		requireSession(),
		contactsSearchParams.load(searchParams),
	]);
	await getServerQueryClient().prefetchQuery(
		getServerTrpc().contacts.list.queryOptions(
			contactsSearchParams.toInput(values),
		),
	);
}

async function Summary({ searchParams }: { searchParams: SearchParams }) {
	await prefetchList(searchParams);
	return (
		<HydrateClient>
			<ContactsSummary />
		</HydrateClient>
	);
}

async function Contacts({
	searchParams,
	selectedId,
}: {
	searchParams: SearchParams;
	selectedId?: Promise<string>;
}) {
	const [id] = await Promise.all([selectedId, prefetchList(searchParams)]);
	return (
		<HydrateClient>
			<ContactsSplit selectedId={id} />
		</HydrateClient>
	);
}
