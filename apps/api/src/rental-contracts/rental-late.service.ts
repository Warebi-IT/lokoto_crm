import { ActivityType, type Db, RentalContractStatus } from "@crm/db";
import { LATE_TOLERANCE_MS, rentalInstant } from "@crm/db/rental-status";
import { runInTenant, runUnscoped } from "@crm/db/tenant";
import { Injectable, Logger } from "@nestjs/common";
import { InjectDatabase } from "../database/database.constants";

@Injectable()
export class RentalLateService {
	private readonly logger = new Logger(RentalLateService.name);

	constructor(@InjectDatabase() private readonly db: Db) {}

	async markLate(now: Date = new Date()): Promise<{ marked: number }> {
		const candidates = await runUnscoped(
			async () =>
				await this.db.rentalContract.findMany({
					where: {
						status: RentalContractStatus.ACTIVE,
						endDate: { lte: now },
					},
					select: {
						id: true,
						organizationId: true,
						contactId: true,
						ownerId: true,
						endDate: true,
						returnTime: true,
					},
				}),
		);

		let marked = 0;

		for (const contract of candidates) {
			const due = rentalInstant(contract.endDate, contract.returnTime, "end");
			if (now.getTime() - due.getTime() <= LATE_TOLERANCE_MS) continue;

			await runInTenant(contract.organizationId, async () => {
				await this.db.$transaction(async (tx) => {
					const { count } = await tx.rentalContract.updateMany({
						where: { id: contract.id, status: RentalContractStatus.ACTIVE },
						data: { status: RentalContractStatus.LATE },
					});
					if (count !== 1) return;

					await tx.activity.create({
						data: {
							type: ActivityType.STAGE_CHANGE,
							subject: "Statut : En retard",
							occurredAt: now,
							rentalContractId: contract.id,
							contactId: contract.contactId,
							createdById: contract.ownerId,
							meta: {
								from: RentalContractStatus.ACTIVE,
								to: RentalContractStatus.LATE,
								system: true,
							},
						},
					});
					marked += 1;
				});
			});
		}

		if (marked > 0) {
			this.logger.log({ message: "Rentals marked late", marked });
		}

		return { marked };
	}
}
