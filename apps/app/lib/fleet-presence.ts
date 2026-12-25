import { t } from "@/lib/i18n";
import type { RouterOutputs } from "@/lib/trpc/types";

export type FleetPresence = RouterOutputs["vehicles"]["presence"];

export function presenceSummary(counts: FleetPresence["counts"]): string {
	return [
		t.home.surPlace(counts.onSite),
		counts.rented > 0 ? t.home.chezClients(counts.rented) : null,
		counts.maintenance > 0
			? t.home.enEntretienCompte(counts.maintenance)
			: null,
		counts.outOfService > 0
			? t.home.horsServiceCompte(counts.outOfService)
			: null,
		counts.stolen > 0 ? t.home.volesCompte(counts.stolen) : null,
	]
		.filter(Boolean)
		.join(", ");
}
