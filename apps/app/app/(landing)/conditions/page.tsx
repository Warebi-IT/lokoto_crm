import type { Metadata } from "next";
import { LegalPage } from "@/components/legal-page";
import { t } from "@/lib/i18n";

export const metadata: Metadata = {
	title: t.legal.conditions.titre,
};

export default function Page() {
	return (
		<LegalPage
			title={t.legal.conditions.titre}
			sections={t.legal.conditions.sections}
		/>
	);
}
