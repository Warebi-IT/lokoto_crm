"use client";

import { Tabs, TabsList, TabsTrigger } from "@crm/ui/components/tabs";
import Link from "next/link";
import { t } from "@/lib/i18n";
import { useWorkspaceUrl } from "@/lib/use-workspace-url";

export function FleetTabs({ active }: { active: "vehicles" | "categories" }) {
	const workspaceUrl = useWorkspaceUrl();

	return (
		<Tabs value={active}>
			<TabsList variant="line">
				<TabsTrigger value="vehicles" asChild>
					<Link href={workspaceUrl("/vehicles")}>{t.fleet.vehicules}</Link>
				</TabsTrigger>
				<TabsTrigger value="categories" asChild>
					<Link href={workspaceUrl("/vehicles/categories")}>
						{t.fleet.categories}
					</Link>
				</TabsTrigger>
			</TabsList>
		</Tabs>
	);
}
