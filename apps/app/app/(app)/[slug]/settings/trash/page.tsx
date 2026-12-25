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
import { TrashList } from "./trash-list";

export const metadata: Metadata = {
	title: t.audit.corbeille,
};

export default function Page() {
	return (
		<PageShell>
			<PageShellHeader>
				<PageShellHeading>
					<PageShellTitle>{t.audit.corbeille}</PageShellTitle>
					<PageShellDescription>{t.audit.corbeilleAide}</PageShellDescription>
				</PageShellHeading>
			</PageShellHeader>

			<PageShellContent>
				<TrashList />
			</PageShellContent>
		</PageShell>
	);
}
