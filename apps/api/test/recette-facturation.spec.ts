import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { db } from "@crm/db";
import { runInTenant } from "@crm/db/tenant";
import { ForbiddenException } from "@nestjs/common";
import { day, recette, ruleOf } from "./recette/fixture";
import { rejectionOf } from "./rejection";

const r = recette("facturation");
const k = recette("indicateurs");

beforeAll(async () => {
	await r.setup();
	await k.setup();
});
afterAll(async () => {
	await r.clear();
	await k.clear();
});

const closed = async (
	overrides: Parameters<typeof r.book>[0] = {},
	f: typeof r = r,
) => {
	const booked = await f.book(overrides);
	await f.depart(booked.id);
	await f.giveBack(booked.id);
	return booked;
};

describe("recette de la facturation", () => {
	it("T11 verrouille la facture émise, laisse le gérant l’annuler et numérote sans trou", async () => {
		const first = await closed();
		const second = await closed();
		const one = await r.issue(first.id);
		const two = await r.issue(second.id);

		expect(
			await ruleOf(r.asEmployeeA(() => r.invoices.issue(one.id, r.employeeA))),
		).toBe("FACTURE_VERROUILLEE");
		expect(
			await rejectionOf(
				r.asEmployeeA(() =>
					r.invoices.creditNote({ id: one.id, reason: "Erreur" }, r.employeeA),
				),
			),
		).toBeInstanceOf(ForbiddenException);

		const note = await r.asManagerA(() =>
			r.invoices.creditNote(
				{ id: one.id, reason: "Erreur de tarif" },
				r.managerA,
			),
		);
		expect(note.number).toStartWith("AV-");
		const sequence = (number: string) => Number(number.split("-").at(-1));
		expect(sequence(two.number)).toBe(sequence(one.number) + 1);
	});

	it("T15 calcule l’encaissé, l’occupation et les impayés vérifiables à la main sur 3 contrats", async () => {
		const vehicles = [await k.car(), await k.car(), await k.car()];
		const stay = { startDate: day(0), endDate: day(2) };
		const paidInFull = await closed({ vehicleId: vehicles[0], ...stay }, k);
		const paidHalf = await closed({ vehicleId: vehicles[1], ...stay }, k);
		await closed({ vehicleId: vehicles[2], ...stay }, k);

		await k.pay(paidInFull.id, "RENTAL_FEE", 6_000_000);
		await k.pay(paidHalf.id, "RENTAL_FEE", 3_000_000);
		await k.pay(paidHalf.id, "DEPOSIT", 5_000_000);

		const totals = await runInTenant(k.orgA, () =>
			db.rentalContract.findMany({
				where: { id: { in: [paidInFull.id, paidHalf.id] } },
				select: { totalAmount: true },
			}),
		);
		expect(totals.every((row) => row.totalAmount.toNumber() === 60_000)).toBe(
			true,
		);

		const kpis = await k.asManagerA(() => k.kpi.kpis({ period: "month" }));
		expect(kpis.collectedCents).toBe(9_000_000);
		expect(kpis.unpaid.count).toBe(2);
		expect(kpis.unpaid.cents).toBe(9_000_000);
		const rented = kpis.occupancy.byVehicle
			.filter((row) => vehicles.includes(row.vehicleId))
			.map((row) => row.rentedDays);
		expect(rented).toHaveLength(3);
		expect(new Set(rented).size).toBe(1);
		expect(rented[0]).toBeGreaterThan(0);
	});
});
