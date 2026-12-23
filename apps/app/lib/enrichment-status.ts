import type { EnrichmentStatus } from "@crm/db/enums";
import type { StatusTone } from "@crm/ui/components/status-indicator";
import { t } from "@/lib/i18n";

const PRESENTATION: Record<
	EnrichmentStatus,
	{ label: string; tone: StatusTone; busy?: boolean }
> = {
	PENDING: { label: t.common.pasDeRecherche, tone: "neutral" },
	RUNNING: { label: t.common.rechercheEnCours, tone: "info", busy: true },
	COMPLETE: { label: t.common.enrichi, tone: "success" },
	FAILED: { label: t.common.laRechercheAEchoue, tone: "error" },
	SKIPPED: { label: t.common.rienTrouve, tone: "neutral" },
};

const QUEUED = {
	label: t.common.enAttente,
	tone: "neutral" as StatusTone,
	busy: false,
};

export const ENRICHMENT_POLL_MS = 3_000;

export const ENRICHMENT_FACET_OPTIONS = (
	Object.keys(PRESENTATION) as EnrichmentStatus[]
).map((value) => ({ value, label: PRESENTATION[value].label }));

export function enrichmentPresentation(
	status: EnrichmentStatus,
	queued: boolean,
) {
	return status === "PENDING" && queued ? QUEUED : PRESENTATION[status];
}

export function isEnriching(status: EnrichmentStatus, queued = false): boolean {
	return status === "RUNNING" || (status === "PENDING" && queued);
}
