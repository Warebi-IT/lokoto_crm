import { RentalContractStatus } from "@crm/db/enums";
import {
	isClosedRentalStatus,
	OPEN_RENTAL_STATUSES,
	RENTAL_TRANSITIONS,
} from "@crm/db/rental-status";
import type { StatusTone } from "@crm/ui/components/status-indicator";
import { t } from "@/lib/i18n";

const ORDER = [
	RentalContractStatus.DRAFT,
	RentalContractStatus.RESERVED,
	RentalContractStatus.ACTIVE,
	RentalContractStatus.LATE,
	RentalContractStatus.RETURN_CHECK,
	RentalContractStatus.DISPUTE,
	RentalContractStatus.COMPLETED,
	RentalContractStatus.CANCELLED,
] as const;

const PRESENTATION: Record<
	RentalContractStatus,
	{ label: string; tone: StatusTone }
> = {
	DRAFT: { label: t.bookings.statuts.DRAFT, tone: "neutral" },
	RESERVED: { label: t.bookings.statuts.RESERVED, tone: "info" },
	ACTIVE: { label: t.bookings.statuts.ACTIVE, tone: "warning" },
	LATE: { label: t.bookings.statuts.LATE, tone: "error" },
	RETURN_CHECK: { label: t.bookings.statuts.RETURN_CHECK, tone: "info" },
	DISPUTE: { label: t.bookings.statuts.DISPUTE, tone: "error" },
	COMPLETED: { label: t.bookings.statuts.COMPLETED, tone: "success" },
	CANCELLED: { label: t.bookings.statuts.CANCELLED, tone: "error" },
};

const MANUAL: readonly RentalContractStatus[] = [
	RentalContractStatus.RESERVED,
	RentalContractStatus.ACTIVE,
	RentalContractStatus.CANCELLED,
];

export const OPEN_STATUSES =
	OPEN_RENTAL_STATUSES as readonly RentalContractStatus[];

export const RENTAL_STATUS_OPTIONS = ORDER.map((value) => ({
	value,
	label: PRESENTATION[value].label,
}));

export function isClosedStatus(status: RentalContractStatus): boolean {
	return isClosedRentalStatus(status);
}

export function manualTargets(
	status: RentalContractStatus,
): RentalContractStatus[] {
	return ORDER.filter(
		(next) =>
			RENTAL_TRANSITIONS[status].includes(next) &&
			(MANUAL.includes(next) ||
				(status === RentalContractStatus.RETURN_CHECK &&
					next === RentalContractStatus.COMPLETED)),
	);
}

export function rentalStatusLabel(status: RentalContractStatus): string {
	return PRESENTATION[status].label;
}

export function rentalStatusPresentation(status: RentalContractStatus) {
	return PRESENTATION[status];
}
