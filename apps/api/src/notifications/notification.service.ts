import { mailConfigured, sendMail } from "@crm/auth/mail";
import { type Db } from "@crm/db";
import { Injectable, Logger } from "@nestjs/common";
import { InjectDatabase } from "../database/database.constants";

export interface BookingRequestNotice {
	agencyId: string;
	vehicle: string;
	from: string;
	to: string;
}

@Injectable()
export class NotificationService {
	private readonly logger = new Logger(NotificationService.name);

	constructor(@InjectDatabase() private readonly db: Db) {}

	async bookingRequested(notice: BookingRequestNotice): Promise<boolean> {
		if (!mailConfigured()) return false;

		try {
			const managers = await this.db.member.findMany({
				where: {
					organizationId: notice.agencyId,
					role: { in: ["owner", "admin"] },
				},
				select: { user: { select: { email: true } } },
			});
			if (managers.length === 0) return false;

			return await sendMail({
				to: managers.map((manager) => manager.user.email),
				subject: "Nouvelle demande de réservation",
				text: `Une demande de réservation en ligne attend votre réponse.\n\nVéhicule : ${notice.vehicle}\nDu ${notice.from} au ${notice.to}\n\nOuvrez Lokoto, rubrique Contrats, « Demandes à traiter ».`,
			});
		} catch (error) {
			this.logger.warn({
				message: "Booking notification failed",
				error: error instanceof Error ? error.message : String(error),
			});
			return false;
		}
	}
}
