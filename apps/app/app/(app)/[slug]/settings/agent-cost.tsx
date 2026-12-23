"use client";

import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@crm/ui/components/card";
import type { ChartConfig } from "@crm/ui/components/chart";
import { BarTrend } from "@crm/ui/components/dashboard-chart";
import { useQuery } from "@tanstack/react-query";
import { t } from "@/lib/i18n";
import { useTRPC } from "@/lib/trpc/client";

const tokens = new Intl.NumberFormat("fr-FR");

const CONFIG: ChartConfig = {
	tokens: { label: t.agentCost.jetons, color: "var(--primary)" },
};

export function AgentCost() {
	const trpc = useTRPC();
	const usage = useQuery(trpc.workspace.agentUsage.queryOptions());

	if (!usage.data) return null;

	const { pricing, month, totalTokens, days } = usage.data;

	return (
		<Card>
			<CardHeader>
				<CardTitle>{t.agentCost.agentDeRecherche}</CardTitle>
				<CardDescription>{t.agentCost.tokensBrulesCeMoisCiLes}</CardDescription>
			</CardHeader>

			<CardContent className="flex flex-col gap-4">
				<p className="text-sm">
					<span className="font-medium">{tokens.format(totalTokens)}</span>{" "}
					<span className="text-muted-foreground">
						{t.agentCost.tokensConsommesEn} {month}
					</span>
				</p>

				<BarTrend
					data={days}
					config={CONFIG}
					xKey="day"
					height={160}
					formatX={(value) => value.slice(8)}
					formatValue={(value) => tokens.format(Number(value))}
				/>

				<p className="text-muted-foreground text-xs">
					${pricing.inputPerMillion} {t.agentCost.enEntree}
					{pricing.outputPerMillion} {t.agentCost.enSortieParMillionDeJetons}
				</p>
			</CardContent>
		</Card>
	);
}
