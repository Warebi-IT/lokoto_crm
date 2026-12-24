import { Spinner } from "@crm/ui/components/spinner";
import type { Metadata } from "next";
import { Suspense } from "react";
import { AgencyCatalogue } from "@/components/public-booking/agency-catalogue";
import { t } from "@/lib/i18n";

export const metadata: Metadata = {
	title: t.publicPage.titre,
};

export default function AgencyPage() {
	return (
		<Suspense fallback={<Spinner />}>
			<AgencyCatalogue />
		</Suspense>
	);
}
