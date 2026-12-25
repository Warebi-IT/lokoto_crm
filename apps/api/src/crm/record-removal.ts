import type { Prisma } from "@crm/db";
import { OPEN_RENTAL_STATUSES } from "@crm/db/rental-status";
import { BusinessRuleError } from "./business-rule";

export async function assertNoOpenRental(
	tx: Prisma.TransactionClient,
	where: { vehicleId: string } | { contactId: string },
	message: string,
): Promise<void> {
	const open = await tx.rentalContract.findFirst({
		where: { ...where, status: { in: [...OPEN_RENTAL_STATUSES] } },
		select: { id: true },
	});

	if (open) throw new BusinessRuleError("LOCATION_EN_COURS", message);
}

export function hasHistory(counts: Record<string, number>): boolean {
	return Object.values(counts).some((count) => count > 0);
}

export function contractLabel(contract: {
	vehicle: { plateNumber: string };
	contact: { firstName: string; lastName: string | null };
}): string {
	const client = [contract.contact.firstName, contract.contact.lastName]
		.filter(Boolean)
		.join(" ");

	return `${contract.vehicle.plateNumber} · ${client}`;
}
