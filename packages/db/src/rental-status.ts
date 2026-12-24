import { RentalContractStatus } from "./generated/prisma/enums";

export const RENTAL_TRANSITIONS: Record<
	RentalContractStatus,
	readonly RentalContractStatus[]
> = {
	DRAFT: [RentalContractStatus.RESERVED, RentalContractStatus.CANCELLED],
	RESERVED: [RentalContractStatus.ACTIVE, RentalContractStatus.CANCELLED],
	ACTIVE: [RentalContractStatus.LATE, RentalContractStatus.RETURN_CHECK],
	LATE: [RentalContractStatus.RETURN_CHECK],
	RETURN_CHECK: [RentalContractStatus.COMPLETED, RentalContractStatus.DISPUTE],
	DISPUTE: [RentalContractStatus.COMPLETED],
	COMPLETED: [],
	CANCELLED: [],
};

export const PENDING_RENTAL_STATUSES = [
	RentalContractStatus.DRAFT,
	RentalContractStatus.RESERVED,
] as const;

export const ON_ROAD_RENTAL_STATUSES = [
	RentalContractStatus.ACTIVE,
	RentalContractStatus.LATE,
] as const;

export const BOOKING_RENTAL_STATUSES = [
	RentalContractStatus.DRAFT,
	RentalContractStatus.RESERVED,
	RentalContractStatus.ACTIVE,
	RentalContractStatus.LATE,
	RentalContractStatus.RETURN_CHECK,
] as const;

export const OPEN_RENTAL_STATUSES = [
	...BOOKING_RENTAL_STATUSES,
	RentalContractStatus.DISPUTE,
] as const;

export const CLOSED_RENTAL_STATUSES = [
	RentalContractStatus.COMPLETED,
	RentalContractStatus.CANCELLED,
] as const;

export const LATE_TOLERANCE_MS = 2 * 60 * 60 * 1000;
export const PENDING_ALERT_MS = 2 * 60 * 60 * 1000;

const DAY_MS = 24 * 60 * 60 * 1000;

export function canTransition(
	from: RentalContractStatus,
	to: RentalContractStatus,
): boolean {
	return RENTAL_TRANSITIONS[from].includes(to);
}

export function isClosedRentalStatus(status: RentalContractStatus): boolean {
	return RENTAL_TRANSITIONS[status].length === 0;
}

export function rentalInstant(
	date: Date,
	time: string | null,
	fallback: "start" | "end",
): Date {
	const day = date.toISOString().slice(0, 10);
	if (time) return new Date(`${day}T${time}:00.000Z`);

	const midnight = new Date(`${day}T00:00:00.000Z`).getTime();

	return new Date(fallback === "start" ? midnight : midnight + DAY_MS);
}

export function lateDays(dueAt: Date, at: Date): number {
	const delay = at.getTime() - dueAt.getTime();

	return delay > LATE_TOLERANCE_MS ? Math.ceil(delay / DAY_MS) : 0;
}
