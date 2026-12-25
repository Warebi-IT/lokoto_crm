import type { Metadata } from "next";
import {
	PageShell,
	PageShellContent,
	PageShellDescription,
	PageShellHeader,
	PageShellHeading,
	PageShellTitle,
} from "@/components/page-shell";
import { t } from "@/lib/i18n";
import { AuditLog } from "./audit-log";

export const metadata: Metadata = {
	title: t.audit.journal,
};

export default function Page() {
	return (
		<PageShell>
			<PageShellHeader>
				<PageShellHeading>
					<PageShellTitle>{t.audit.journal}</PageShellTitle>
					<PageShellDescription>{t.audit.journalAide}</PageShellDescription>
				</PageShellHeading>
			</PageShellHeader>

			<PageShellContent>
				<AuditLog />
			</PageShellContent>
		</PageShell>
	);
}
