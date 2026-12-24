import { type Prisma, RentalContractStatus, VehicleStatus } from "@crm/db";
import { BOOKING_RENTAL_STATUSES } from "@crm/db/rental-status";
import { NotFoundException } from "@nestjs/common";
import { BusinessRuleError } from "../crm/business-rule";

export const UNBOOKABLE_VEHICLE_STATUSES: VehicleStatus[] = [
	VehicleStatus.MAINTENANCE,
	VehicleStatus.OUT_OF_SERVICE,
	VehicleStatus.STOLEN,
];

export function conflictWhere(
	startDate: Date,
	endDate: Date,
): Prisma.RentalContractWhereInput {
	const today = new Date(new Date().toISOString().slice(0, 10));

	return {
		startDate: { lt: endDate },
		OR: [
			{
				status: { in: [...BOOKING_RENTAL_STATUSES] },
				endDate: { gt: startDate },
			},
			{ status: RentalContractStatus.LATE },
			{ status: RentalContractStatus.ACTIVE, endDate: { lt: today } },
		],
	};
}

export async function lockVehicle(
	tx: Prisma.TransactionClient,
	vehicleId: string,
): Promise<void> {
	await tx.$queryRaw`SELECT id FROM "vehicle" WHERE id = ${vehicleId} FOR UPDATE`;
}

export async function assertAvailable(
	tx: Prisma.TransactionClient,
	vehicleId: string,
	startDate: Date,
	endDate: Date,
	excludeContractId?: string,
): Promise<void> {
	const vehicle = await tx.vehicle.findUnique({
		where: { id: vehicleId },
		select: { status: true },
	});

	if (!vehicle) {
		throw new NotFoundException("Véhicule introuvable.");
	}

	if (UNBOOKABLE_VEHICLE_STATUSES.includes(vehicle.status)) {
		throw new BusinessRuleError(
			"VEHICULE_INDISPONIBLE",
			"Ce véhicule n’est pas disponible à la location.",
		);
	}

	const conflict = await tx.rentalContract.findFirst({
		where: {
			vehicleId,
			id: excludeContractId ? { not: excludeContractId } : undefined,
			...conflictWhere(startDate, endDate),
		},
		select: { startDate: true, endDate: true },
	});

	if (conflict) {
		throw new BusinessRuleError(
			"VEHICULE_INDISPONIBLE",
			`Ce véhicule est déjà réservé du ${conflict.startDate.toISOString().slice(0, 10)} au ${conflict.endDate.toISOString().slice(0, 10)}.`,
		);
	}
}
