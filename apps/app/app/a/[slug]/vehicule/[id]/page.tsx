import { Spinner } from "@crm/ui/components/spinner";
import type { Metadata } from "next";
import { Suspense } from "react";
import { VehicleDetail } from "@/components/public-booking/vehicle-detail";
import { t } from "@/lib/i18n";

export const metadata: Metadata = {
	title: t.publicPage.titre,
};

export default function PublicVehiclePage() {
	return (
		<Suspense fallback={<Spinner />}>
			<VehicleDetail />
		</Suspense>
	);
}
