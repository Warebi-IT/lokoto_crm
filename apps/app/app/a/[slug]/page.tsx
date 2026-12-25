import type { Metadata } from "next";
import { Suspense } from "react";
import {
	AgencyCatalogue,
	CatalogueSkeleton,
} from "@/components/public-booking/agency-catalogue";
import { DynamicMarker } from "@/components/public-booking/dynamic-marker";
import { PublicShell } from "@/components/public-booking/shared";
import { publicAgencyMetadata } from "@/lib/public-agency-metadata";
import { stayInput } from "@/lib/public-stay";
import { HydrateClient } from "@/lib/trpc/hydrate";
import { getServerQueryClient, getServerTrpc } from "@/lib/trpc/server";

export async function generateMetadata({
	params,
}: PageProps<"/a/[slug]">): Promise<Metadata> {
	const { slug } = await params;
	return publicAgencyMetadata(slug);
}

export default function AgencyPage(props: PageProps<"/a/[slug]">) {
	return (
		<Suspense
			fallback={
				<PublicShell>
					<CatalogueSkeleton />
				</PublicShell>
			}
		>
			<PrefetchedCatalogue {...props} />
			<DynamicMarker />
		</Suspense>
	);
}

async function PrefetchedCatalogue({
	params,
	searchParams,
}: PageProps<"/a/[slug]">) {
	const [{ slug }, query] = await Promise.all([params, searchParams]);
	const first = (value: string | string[] | undefined) =>
		(Array.isArray(value) ? value[0] : value) ?? "";
	const input = stayInput(first(query.from), first(query.to));

	await getServerQueryClient().prefetchQuery(
		getServerTrpc().publicBooking.agency.queryOptions({ slug, ...input }),
	);

	return (
		<HydrateClient>
			<AgencyCatalogue />
		</HydrateClient>
	);
}
