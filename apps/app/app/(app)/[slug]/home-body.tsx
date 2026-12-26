"use client";

import { cn } from "@crm/ui/lib/utils";
import { usePermission } from "@/lib/use-permission";
import { HomeStrongCard, HomeToday } from "./home-board";
import { HomeFirstSteps } from "./home-first-steps";
import { HomeMonth, HomePapers } from "./home-papers";
import { HomeParc } from "./home-parc";

export function HomeBody() {
	const mayViewRevenue = usePermission("revenue.view");

	return (
		<div className="flex flex-col gap-8">
			<HomeFirstSteps />
			<div className="grid gap-8 md:gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
				<HomeStrongCard />
				<HomeToday />
			</div>
			<HomeParc />
			<div className={cn("grid gap-6", mayViewRevenue && "lg:grid-cols-2")}>
				<HomePapers />
				{mayViewRevenue ? <HomeMonth /> : null}
			</div>
		</div>
	);
}
