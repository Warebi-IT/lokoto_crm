import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { db } from "@crm/db";
import { runInTenant } from "@crm/db/tenant";
import { ForbiddenException } from "@nestjs/common";
import { recette } from "./recette/fixture";
import { rejectionOf } from "./rejection";

const r = recette("audit");

beforeAll(r.setup);
afterAll(r.clear);

const entries = (f: typeof r, action?: string) =>
	f.asManagerA(() =>
		f.audit.list({
			page: 1,
			pageSize: 100,
			...(action ? { action: action as never } : {}),
		}),
	);

describe("le journal d’audit", () => {
	it("inscrit un changement de tarif avec l’auteur, l’avant et l’après", async () => {
		const vehicleId = await r.car();
		await r.asManagerA(() =>
			r.vehicles.update(vehicleId, { dailyRateCents: 3_500_000 }),
		);
		const categoryId = await r.category();
		await r.asManagerA(() =>
			r.categories.update(categoryId, { depositAmountCents: 15_000_000 }),
		);

		const { rows } = await entries(r, "RATE_CHANGED");
		const vehicle = rows.find((row) => row.entityId === vehicleId);
		expect(vehicle?.actorName).toBe(r.managerA);
		expect(vehicle?.before).toEqual({ dailyRate: "30000" });
		expect(vehicle?.after).toEqual({ dailyRate: "35000" });
		const category = rows.find((row) => row.entityId === categoryId)?.after;
		expect(String(category?.depositAmount)).toBe("150000");
		expect(category?.currency).toBe("XOF");
	});

	it("inscrit annulation, suppression, retenue de caution, levée de suspension", async () => {
		const cancelled = await r.book();
		await r.asEmployeeA(() =>
			r.contracts.setStatus(
				{
					id: cancelled.id,
					status: "CANCELLED",
					cancelledReason: "Client absent",
				},
				r.employeeA,
			),
		);
		await r.asManagerA(() => r.contracts.delete(cancelled.id));

		const vehicleId = await r.car({
			categoryId: await r.category({ depositAmount: 100000 }),
		});
		const damaged = await r.book({ vehicleId, depositAmountCents: 10_000_000 });
		await r.pay(damaged.id, "DEPOSIT", 10_000_000);
		await r.depart(damaged.id);
		await r.giveBack(damaged.id, {
			damage: { description: "Rayure", estimateCents: 2_000_000 },
		});

		const suspended = await r.renter({
			status: "SUSPENDED",
			suspensionReason: "Impayé",
		});
		await r.asManagerA(() => r.contacts.liftSuspension(suspended.id));

		const actions = (await entries(r)).rows.map(
			(row) => `${row.action}:${row.entityId}`,
		);
		expect(actions).toContain(`BOOKING_CANCELLED:${cancelled.id}`);
		expect(actions).toContain(`RECORD_DELETED:${cancelled.id}`);
		expect(actions).toContain(`DEPOSIT_RETAINED:${damaged.id}`);
		expect(actions).toContain(`SUSPENSION_LIFTED:${suspended.id}`);
	});

	it("ne garde jamais un numéro de pièce", async () => {
		const client = await r.renter();
		await r.asManagerA(() =>
			r.contacts.update(client.id, { identityDocumentNumber: "1999888777666" }),
		);
		await r.asManagerA(() => r.contacts.revealIdentity(client.id));
		await r.asManagerA(() => r.contacts.delete(client.id));

		const raw = JSON.stringify(
			await runInTenant(r.orgA, () =>
				db.auditLog.findMany({ where: { entityId: client.id } }),
			),
		);
		expect(raw).toContain("IDENTITY_REVEALED");
		expect(raw).not.toContain("1999888777666");
		expect(raw).not.toContain(`SN-${r.suffix}`);
	});

	it("ne peut être ni modifié ni effacé", async () => {
		const [row] = (await entries(r)).rows;
		if (!row) throw new Error("no audit row");

		expect(
			await rejectionOf(
				runInTenant(r.orgA, () =>
					db.auditLog.update({
						where: { id: row.id },
						data: { actorName: "x" },
					}),
				),
			),
		).toBeInstanceOf(Error);
		expect(
			await rejectionOf(
				runInTenant(r.orgA, () =>
					db.auditLog.delete({ where: { id: row.id } }),
				),
			),
		).toBeInstanceOf(Error);
	});

	it("est réservé au gérant et cloisonné par agence", async () => {
		expect(
			await rejectionOf(
				r.asEmployeeA(() => r.audit.list({ page: 1, pageSize: 25 })),
			),
		).toBeInstanceOf(ForbiddenException);

		const seenByB = await r.asManagerB(() =>
			r.audit.list({ page: 1, pageSize: 100 }),
		);
		expect(seenByB.total).toBe(0);
		expect((await entries(r)).total).toBeGreaterThan(0);
	});
});
