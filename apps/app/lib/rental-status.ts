import Alarm from "@carbon/icons-react/es/Alarm";
import Car from "@carbon/icons-react/es/Car";
import CheckmarkOutline from "@carbon/icons-react/es/CheckmarkOutline";
import CloseOutline from "@carbon/icons-react/es/CloseOutline";
import EventSchedule from "@carbon/icons-react/es/EventSchedule";
import ListChecked from "@carbon/icons-react/es/ListChecked";
import Scales from "@carbon/icons-react/es/Scales";
import Time from "@carbon/icons-react/es/Time";
import { RentalContractStatus } from "@crm/db/enums";
import {
	isClosedRentalStatus,
	OPEN_RENTAL_STATUSES,
	RENTAL_TRANSITIONS,
} from "@crm/db/rental-status";
import type { CarbonIcon } from "@crm/ui/components/icon";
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
	{ label: string; tone: StatusTone; icon: CarbonIcon }
> = {
	DRAFT: { label: t.bookings.statuts.DRAFT, tone: "warning", icon: Time },
	RESERVED: {
		label: t.bookings.statuts.RESERVED,
		tone: "info",
		icon: EventSchedule,
	},
	ACTIVE: { label: t.bookings.statuts.ACTIVE, tone: "success", icon: Car },
	LATE: { label: t.bookings.statuts.LATE, tone: "error", icon: Alarm },
	RETURN_CHECK: {
		label: t.bookings.statuts.RETURN_CHECK,
		tone: "warning",
		icon: ListChecked,
	},
	DISPUTE: { label: t.bookings.statuts.DISPUTE, tone: "dispute", icon: Scales },
	COMPLETED: {
		label: t.bookings.statuts.COMPLETED,
		tone: "neutral",
		icon: CheckmarkOutline,
	},
	CANCELLED: {
		label: t.bookings.statuts.CANCELLED,
		tone: "neutral",
		icon: CloseOutline,
	},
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
