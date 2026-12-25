import type { Metadata } from "next";
import { Suspense } from "react";
import {
	AgencyCatalogue,
	CatalogueSkeleton,
} from "@/components/public-booking/agency-catalogue";
import { DynamicMarker } from "@/components/public-booking/dynamic-marker";
import { PublicShell } from "@/components/public-booking/shared";
import { publicAgencyMetadata } from "@/lib/public-agency-metadata";

export async function generateMetadata({
	params,
}: PageProps<"/a/[slug]">): Promise<Metadata> {
	const { slug } = await params;
	return publicAgencyMetadata(slug);
}

export default function AgencyPage() {
	return (
		<Suspense
			fallback={
				<PublicShell>
					<CatalogueSkeleton />
				</PublicShell>
			}
		>
			<AgencyCatalogue />
			<DynamicMarker />
		</Suspense>
	);
}
