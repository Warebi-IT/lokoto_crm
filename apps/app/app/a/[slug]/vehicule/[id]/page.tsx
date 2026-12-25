import { Skeleton } from "@crm/ui/components/skeleton";
import type { Metadata } from "next";
import { Suspense } from "react";
import { DynamicMarker } from "@/components/public-booking/dynamic-marker";
import { PublicShell } from "@/components/public-booking/shared";
import { VehicleDetail } from "@/components/public-booking/vehicle-detail";
import { publicAgencyMetadata } from "@/lib/public-agency-metadata";

export async function generateMetadata({
	params,
}: {
	params: Promise<{ slug: string }>;
}): Promise<Metadata> {
	const { slug } = await params;
	return publicAgencyMetadata(slug);
}

export default function PublicVehiclePage() {
	return (
		<Suspense
			fallback={
				<PublicShell>
					<Skeleton className="h-64 w-full" />
				</PublicShell>
			}
		>
			<VehicleDetail />
			<DynamicMarker />
		</Suspense>
	);
}
