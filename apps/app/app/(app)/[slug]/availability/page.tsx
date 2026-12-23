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
import { AvailabilityView } from "./availability-view";

export const metadata: Metadata = {
	title: t.availability.disponibiliteDesVehicules,
};

export default function AvailabilityPage() {
	return (
		<PageShell>
			<PageShellHeader>
				<PageShellHeading>
					<PageShellTitle>
						{t.availability.disponibiliteDesVehicules}
					</PageShellTitle>
					<PageShellDescription>
						{t.availability.verifiezQuelsVehiculesSontDisponiblesEntre}
					</PageShellDescription>
				</PageShellHeading>
			</PageShellHeader>
			<PageShellContent>
				<Suspense fallback={<PageShellLoading />}>
					<AvailabilityView />
				</Suspense>
			</PageShellContent>
		</PageShell>
	);
}
