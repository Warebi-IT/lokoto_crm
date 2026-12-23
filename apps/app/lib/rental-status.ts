import { RentalContractStatus } from "@crm/db/enums";
import type { StatusTone } from "@crm/ui/components/status-indicator";
import { t } from "@/lib/i18n";

const ORDER = [
	RentalContractStatus.DRAFT,
	RentalContractStatus.RESERVED,
	RentalContractStatus.ACTIVE,
	RentalContractStatus.COMPLETED,
	RentalContractStatus.CANCELLED,
] as const;

const PRESENTATION: Record<
	RentalContractStatus,
	{ label: string; tone: StatusTone }
> = {
	DRAFT: { label: t.common.brouillon, tone: "neutral" },
	RESERVED: { label: t.common.reserve, tone: "info" },
	ACTIVE: { label: t.common.actif, tone: "warning" },
	COMPLETED: { label: t.common.termine, tone: "success" },
	CANCELLED: { label: t.common.annule, tone: "error" },
};

export const OPEN_STATUSES = ORDER.slice(
	0,
	3,
) as readonly RentalContractStatus[];

export const CLOSED_STATUSES: readonly RentalContractStatus[] = [
	RentalContractStatus.COMPLETED,
	RentalContractStatus.CANCELLED,
];

export const RENTAL_STATUS_OPTIONS = ORDER.map((value) => ({
	value,
	label: PRESENTATION[value].label,
}));

export function isClosedStatus(status: RentalContractStatus): boolean {
	return !OPEN_STATUSES.includes(status);
}

export function rentalStatusLabel(status: RentalContractStatus): string {
	return PRESENTATION[status].label;
}

export function rentalStatusPresentation(status: RentalContractStatus) {
	return PRESENTATION[status];
}
