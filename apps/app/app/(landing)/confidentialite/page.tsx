import type { Metadata } from "next";
import { LegalPage } from "@/components/legal-page";
import { t } from "@/lib/i18n";

export const metadata: Metadata = {
	title: t.legal.confidentialite.titre,
};

export default function Page() {
	return (
		<LegalPage
			title={t.legal.confidentialite.titre}
			sections={t.legal.confidentialite.sections}
		/>
	);
}
