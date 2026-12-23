"use client";

import { useQueryState } from "nuqs";
import { PageShellDescription, PageShellTitle } from "@/components/page-shell";
import { t } from "@/lib/i18n";
import { overviewParsers } from "./overview-search-params";

export function OverviewGreetingFallback() {
	return (
		<>
			<PageShellTitle>{t.dashboard.bonRetour}</PageShellTitle>
			<PageShellDescription>
				{t.dashboard.ceQueVousAvezClotureCe}
			</PageShellDescription>
		</>
	);
}

export function OverviewGreeting() {
	const [scope] = useQueryState("scope", overviewParsers.scope);

	return (
		<>
			<PageShellTitle>{t.dashboard.bonRetour}</PageShellTitle>
			<PageShellDescription>
				{scope === "me"
					? t.dashboard.ceQueVousAvezClotureCe
					: t.dashboard.ceQueLEquipeACloture}
			</PageShellDescription>
		</>
	);
}
