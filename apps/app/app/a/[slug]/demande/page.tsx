import { Spinner } from "@crm/ui/components/spinner";
import type { Metadata } from "next";
import { Suspense } from "react";
import { BookingForm } from "@/components/public-booking/booking-form";
import { t } from "@/lib/i18n";

export const metadata: Metadata = {
	title: t.publicPage.titre,
};

export default function BookingRequestPage() {
	return (
		<Suspense fallback={<Spinner />}>
			<BookingForm />
		</Suspense>
	);
}
