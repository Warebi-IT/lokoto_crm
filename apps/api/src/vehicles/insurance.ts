import { BadRequestException } from "@nestjs/common";

export function coverFloor(startDate: Date, now: Date = new Date()): Date {
	const from = startDate > now ? startDate : now;

	return new Date(
		Date.UTC(from.getUTCFullYear(), from.getUTCMonth(), from.getUTCDate()),
	);
}

export function assertInsured(
	insuranceExpiresAt: Date | null,
	startDate: Date,
): void {
	if (insuranceExpiresAt && insuranceExpiresAt < coverFloor(startDate)) {
		throw new BadRequestException(
			"L’assurance de ce véhicule est échue : il n’est pas réservable.",
		);
	}
}
