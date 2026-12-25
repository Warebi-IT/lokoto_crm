import type { Metadata } from "next";
import { Suspense } from "react";
import {
	PageShell,
	PageShellActions,
	PageShellContent,
	PageShellDescription,
	PageShellHeader,
	PageShellHeading,
	PageShellLoading,
	PageShellTitle,
} from "@/components/page-shell";
import { t } from "@/lib/i18n";
import { requireSession } from "@/lib/session";
import { HydrateClient } from "@/lib/trpc/hydrate";
import { getServerQueryClient, getServerTrpc } from "@/lib/trpc/server";
import { FleetTabs } from "../fleet-tabs";
import { CategoriesTable } from "./categories-table";
import { CreateCategory } from "./category-sheet";

export const metadata: Metadata = {
	title: t.fleet.categories,
};

export default function CategoriesPage() {
	return (
		<PageShell className="min-h-0">
			<PageShellHeader>
				<PageShellHeading>
					<PageShellTitle>{t.fleet.flotte}</PageShellTitle>
					<PageShellDescription>{t.fleet.description}</PageShellDescription>
				</PageShellHeading>
				<PageShellActions>
					<CreateCategory />
				</PageShellActions>
			</PageShellHeader>

			<PageShellContent className="min-h-0">
				<Suspense fallback={null}>
					<FleetTabs active="categories" />
				</Suspense>
				<Suspense fallback={<PageShellLoading />}>
					<Categories />
				</Suspense>
			</PageShellContent>
		</PageShell>
	);
}

async function Categories() {
	await requireSession();
	await getServerQueryClient().prefetchQuery(
		getServerTrpc().vehicleCategories.list.queryOptions(),
	);

	return (
		<HydrateClient>
			<CategoriesTable />
		</HydrateClient>
	);
}
