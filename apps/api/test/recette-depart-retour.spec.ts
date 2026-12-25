import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { db } from "@crm/db";
import { rentalInstant } from "@crm/db/rental-status";
import { runInTenant } from "@crm/db/tenant";
import { day, HOUR, recette, ruleOf } from "./recette/fixture";
import { rejectionOf } from "./rejection";

const r = recette("depart-retour");

beforeAll(r.setup);
afterAll(r.clear);

const vehicleOf = (id: string) =>
	runInTenant(r.orgA, () =>
		db.vehicle.findUniqueOrThrow({
			where: { id },
			select: { status: true, mileage: true },
		}),
	);

const contractOf = (id: string) =>
	runInTenant(r.orgA, () =>
		db.rentalContract.findUniqueOrThrow({
			where: { id },
			select: {
				status: true,
				depositRetainedAmount: true,
				depositReturnedAmount: true,
			},
		}),
	);

describe("recette du départ et du retour", () => {
	it("T4 bloque le départ si le permis expire avant la fin", async () => {
		const client = await r.renter({ licenseExpiresAt: new Date(day(2)) });
		const { id } = await r
			.book({
				contactId: client.id,
				startDate: day(0),
				endDate: day(3),
			})
			.catch(() => ({ id: "" }));

		if (id) {
			expect(await ruleOf(r.depart(id))).toBe("PERMIS_EXPIRE");
		} else {
			expect(
				await ruleOf(
					r.book({ contactId: client.id, startDate: day(0), endDate: day(3) }),
				),
			).toBe("PERMIS_EXPIRE");
		}
	});

	it("T6 exige la caution de la catégorie, puis laisse partir une fois encaissée", async () => {
		const vehicleId = await r.car({
			categoryId: await r.category({ depositAmount: 100000 }),
		});
		const { id } = await r.book({ vehicleId, depositAmountCents: 10_000_000 });

		expect(await ruleOf(r.depart(id))).toBe("CAUTION_MANQUANTE");
		await r.pay(id, "DEPOSIT", 10_000_000);
		await r.depart(id);
		expect((await contractOf(id)).status).toBe("ACTIVE");
	});

	it("T7 un départ validé loue le véhicule, produit le PDF et fige la réservation", async () => {
		const { id, vehicleId } = await r.book();
		await r.depart(id);

		expect((await contractOf(id)).status).toBe("ACTIVE");
		expect((await vehicleOf(vehicleId)).status).toBe("RENTED");
		const pdf = await r.asManagerA(() => r.documents.pdf(id));
		expect(JSON.stringify(pdf).length).toBeGreaterThan(100);
		expect(
			await rejectionOf(
				r.asManagerA(() =>
					r.contracts.update(
						id,
						{ startDate: day(1), pickupPlace: "AIRPORT" },
						r.managerA,
					),
				),
			),
		).toBeInstanceOf(Error);
	});

	it("T7 exige 4 photos de l’état des lieux quand le stockage est configuré", async () => {
		const { id } = await r.book();
		const previous = process.env.BLOB_READ_WRITE_TOKEN;
		process.env.BLOB_READ_WRITE_TOKEN = "recette";
		const photos = (count: number) =>
			Array.from(
				{ length: count },
				(_, index) => `https://x.public.blob.vercel-storage.com/p${index}.jpg`,
			);
		try {
			const create = (photoUrls: string[]) =>
				r.asEmployeeA(() =>
					r.inspections.create(
						{
							rentalContractId: id,
							type: "CHECK_OUT",
							odometer: 1000,
							fuelLevel: "FULL",
							photoUrls,
						},
						r.employeeA,
					),
				);
			expect(await ruleOf(create(photos(3)))).toBe("PHOTOS_MANQUANTES");
			expect(await ruleOf(r.depart(id))).toBe("PHOTOS_MANQUANTES");
		} finally {
			if (previous === undefined) delete process.env.BLOB_READ_WRITE_TOKEN;
			else process.env.BLOB_READ_WRITE_TOKEN = previous;
		}
		await r.depart(id);
		expect((await contractOf(id)).status).toBe("ACTIVE");
	});

	it("T8 (adapté, D2) passe en retard après 2 h de tolérance et le tableau de bord le signale", async () => {
		const { id } = await r.book({ endDate: day(1) });
		await r.depart(id);
		const due = rentalInstant(new Date(day(1)), "18:00", "end").getTime();

		await r.late.markLate(new Date(due + 2 * HOUR));
		expect((await contractOf(id)).status).toBe("ACTIVE");
		await r.late.markLate(new Date(due + 2 * HOUR + 60_000));
		expect((await contractOf(id)).status).toBe("LATE");

		const kpis = await r.asManagerA(() => r.kpi.kpis({ period: "today" }));
		expect(kpis.late.map((row) => row.id)).toContain(id);
	});

	it("T9 un retour sans dommage clôt le contrat, libère le véhicule et prépare la facture", async () => {
		const { id, vehicleId } = await r.book();
		await r.depart(id);
		await r.giveBack(id);

		expect((await contractOf(id)).status).toBe("COMPLETED");
		const vehicle = await vehicleOf(vehicleId);
		expect(vehicle.status).toBe("AVAILABLE");
		expect(vehicle.mileage).toBe(1250);
		const history = await runInTenant(r.orgA, () =>
			db.activity.findMany({
				where: { rentalContractId: id, type: "STAGE_CHANGE" },
				select: { meta: true },
			}),
		);
		expect(history.map((row) => (row.meta as { to?: string }).to)).toContain(
			"RETURN_CHECK",
		);
		const state = await r.asEmployeeA(() => r.invoices.forContract(id));
		expect(state.invoices.some((row) => row.status === "DRAFT")).toBe(true);
	});

	it("T10 un dommage ouvre un litige, retient la caution et met le véhicule en sinistre", async () => {
		const vehicleId = await r.car({
			categoryId: await r.category({ depositAmount: 100000 }),
		});
		const { id } = await r.book({ vehicleId, depositAmountCents: 10_000_000 });
		await r.pay(id, "DEPOSIT", 10_000_000);
		await r.depart(id);
		await r.giveBack(id, {
			damage: { description: "Pare-choc", estimateCents: 4_000_000 },
		});

		expect((await contractOf(id)).status).toBe("DISPUTE");
		expect((await contractOf(id)).depositRetainedAmount?.toNumber()).toBe(
			40_000,
		);
		expect((await vehicleOf(vehicleId)).status).toBe("MAINTENANCE");
		const accident = await runInTenant(r.orgA, () =>
			db.maintenanceRecord.count({ where: { vehicleId, type: "ACCIDENT" } }),
		);
		expect(accident).toBe(1);

		await r.asManagerA(() =>
			r.contracts.closeDispute({ id, finalAmountCents: 4_000_000 }, r.managerA),
		);
		const closed = await contractOf(id);
		expect(closed.status).toBe("COMPLETED");
		expect(closed.depositReturnedAmount?.toNumber()).toBe(60_000);
	});
});
