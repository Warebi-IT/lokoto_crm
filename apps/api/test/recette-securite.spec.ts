import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { db } from "@crm/db";
import { runInTenant } from "@crm/db/tenant";
import { ForbiddenException, NotFoundException } from "@nestjs/common";
import { recette } from "./recette/fixture";
import { rejectionOf } from "./rejection";

const r = recette("securite");

beforeAll(r.setup);
afterAll(r.clear);

describe("recette de la sécurité", () => {
	it("T12 renvoie 404 à l’employé de A sur un client ou un véhicule de B", async () => {
		const vehicleB = await r.car({}, r.orgB);
		const clientB = await runInTenant(r.orgB, () =>
			db.contact.create({
				data: { firstName: "Client B" },
				select: { id: true },
			}),
		);

		expect(
			await rejectionOf(r.asEmployeeA(() => r.vehicles.byId(vehicleB))),
		).toBeInstanceOf(NotFoundException);
		expect(
			await rejectionOf(r.asEmployeeA(() => r.contacts.byId(clientB.id))),
		).toBeInstanceOf(NotFoundException);
	});

	it("T13 refuse à l’employé la liste noire, les tarifs, les indicateurs et le journal", async () => {
		const client = await r.renter();
		const categoryId = await r.category();
		const vehicleId = await r.car();

		const calls: Array<() => Promise<unknown>> = [
			() => r.contacts.suspend({ id: client.id, reason: "Impayé" }),
			() => r.contacts.liftSuspension(client.id),
			() => r.categories.update(categoryId, { dailyRateCents: 4_000_000 }),
			() => r.vehicles.update(vehicleId, { dailyRateCents: 4_000_000 }),
			() => r.kpi.kpis({ period: "month" }),
			() => r.audit.list({ page: 1, pageSize: 25 }),
			() => r.trash.list({ kind: "vehicle", page: 1, pageSize: 25 }),
		];
		for (const call of calls) {
			expect(await rejectionOf(r.asEmployeeA(call))).toBeInstanceOf(
				ForbiddenException,
			);
		}
	});
});
