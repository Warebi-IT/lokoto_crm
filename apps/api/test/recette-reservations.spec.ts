import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { db } from "@crm/db";
import { runInTenant } from "@crm/db/tenant";
import { ForbiddenException } from "@nestjs/common";
import { day, HOUR, recette, ruleOf } from "./recette/fixture";
import { rejectionOf } from "./rejection";

const r = recette("reservations");

beforeAll(r.setup);
afterAll(r.clear);

describe("recette des réservations", () => {
	it("T1 refuse une réservation qui chevauche une berline confirmée", async () => {
		const vehicleId = await r.car();
		await r.book({ vehicleId, startDate: day(10), endDate: day(12) });

		expect(
			await ruleOf(r.book({ vehicleId, startDate: day(11), endDate: day(13) })),
		).toBe("VEHICULE_INDISPONIBLE");
	});

	it("T2 crée une demande en attente, bloque le véhicule et la montre à l’agence", async () => {
		const vehicleId = await r.car();
		const before = await r.asEmployeeA(() => r.contracts.pending());
		const { trackingCode } = await r.request(vehicleId);

		const [contract] = await runInTenant(r.orgA, () =>
			db.rentalContract.findMany({
				where: { vehicleId },
				select: {
					status: true,
					channel: true,
					trackingCode: true,
					consentAt: true,
				},
			}),
		);
		expect(contract?.status).toBe("DRAFT");
		expect(contract?.channel).toBe("ONLINE");
		expect(contract?.trackingCode).toBe(trackingCode);
		expect(contract?.consentAt).not.toBeNull();
		expect((await r.asEmployeeA(() => r.contracts.pending())).count).toBe(
			before.count + 1,
		);
		expect(
			await ruleOf(r.book({ vehicleId, startDate: day(11), endDate: day(12) })),
		).toBe("VEHICULE_INDISPONIBLE");
	});

	it("T3 (adapté, D1) signale une demande non traitée après 2 h, sans l’annuler", async () => {
		const vehicleId = await r.car();
		await r.request(vehicleId);
		const before = await r.asEmployeeA(() => r.contracts.pending());
		await runInTenant(r.orgA, () =>
			db.rentalContract.updateMany({
				where: { vehicleId },
				data: { createdAt: new Date(Date.now() - 2 * HOUR - 60_000) },
			}),
		);

		const after = await r.asEmployeeA(() => r.contracts.pending());
		expect(after.overdue).toBe(before.overdue + 1);
		expect(after.count).toBe(before.count);
	});

	it("T5 estime 3 jours, chauffeur et livraison à l’aéroport à 125 000 FCFA", async () => {
		const vehicleId = await r.car({ categoryId: await r.category() });
		const { id } = await r.book({
			vehicleId,
			startDate: day(20),
			endDate: day(23),
			withDriver: true,
			pickupPlace: "AIRPORT",
			flightNumber: "HC301",
		});

		const contract = await runInTenant(r.orgA, () =>
			db.rentalContract.findUniqueOrThrow({
				where: { id },
				select: { totalAmount: true },
			}),
		);
		expect(contract.totalAmount.toNumber()).toBe(125_000);
	});

	it("T14 refuse la demande en ligne d’un client qui a 3 absences", async () => {
		const client = await r.renter({ noShowCount: 3 });

		expect(
			await rejectionOf(r.request(await r.car(), { phone: client.phone })),
		).toBeInstanceOf(ForbiddenException);
	});
});
