import { ClientStatus, ClientVerification, type Db } from "@crm/db";
import { BusinessRuleError } from "../crm/business-rule";

const DAY_MS = 24 * 60 * 60 * 1000;

const ELIGIBILITY_SELECT = {
	firstName: true,
	lastName: true,
	status: true,
	suspensionReason: true,
	verification: true,
	licenseExpiresAt: true,
} as const;

function dayOf(date: Date): number {
	return Math.floor(date.getTime() / DAY_MS);
}

export function licenseCovers(expiresAt: Date, endDate: Date): boolean {
	return dayOf(expiresAt) > dayOf(endDate);
}

async function assertEligible(
	db: Pick<Db, "contact">,
	contactIds: string[],
	endDate: Date,
	departing: boolean,
): Promise<void> {
	const clients = await db.contact.findMany({
		where: { id: { in: contactIds } },
		select: ELIGIBILITY_SELECT,
	});

	for (const client of clients) {
		const name = [client.firstName, client.lastName].filter(Boolean).join(" ");

		if (client.status === ClientStatus.SUSPENDED) {
			throw new BusinessRuleError(
				"CLIENT_SUSPENDU",
				`${name} est suspendu : ${client.suspensionReason ?? "aucun motif enregistré"}. Seul le gérant peut lever la suspension.`,
			);
		}

		if (
			client.licenseExpiresAt &&
			!licenseCovers(client.licenseExpiresAt, endDate)
		) {
			throw new BusinessRuleError(
				"PERMIS_EXPIRE",
				`Le permis de ${name} expire avant la fin de la location.`,
			);
		}

		if (
			departing &&
			(client.verification !== ClientVerification.VERIFIED ||
				!client.licenseExpiresAt)
		) {
			throw new BusinessRuleError(
				"CLIENT_NON_VERIFIE",
				`Le permis et la pièce d’identité de ${name} doivent être vérifiés avant le départ.`,
			);
		}
	}
}

export async function assertCanBook(
	db: Pick<Db, "contact">,
	contactIds: string[],
	endDate: Date,
): Promise<void> {
	await assertEligible(db, contactIds, endDate, false);
}

export async function assertCanDepart(
	db: Pick<Db, "contact">,
	contactIds: string[],
	endDate: Date,
): Promise<void> {
	await assertEligible(db, contactIds, endDate, true);
}
