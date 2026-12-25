import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { db } from "@crm/db";
import { withDeleted } from "@crm/db/soft-delete";
import { runInTenant } from "@crm/db/tenant";
import {
	ConflictException,
	ForbiddenException,
	NotFoundException,
} from "@nestjs/common";
import { vehicleListInput } from "../src/vehicles/vehicles.contracts";
import { recette, ruleOf } from "./recette/fixture";
import { rejectionOf } from "./rejection";

const r = recette("corbeille");

beforeAll(r.setup);
afterAll(r.clear);

const exists = (model: "vehicle" | "contact" | "rentalContract", id: string) =>
	runInTenant(r.orgA, () =>
		withDeleted(async () => {
			const delegate = db[model] as unknown as {
				findUnique: (
					args: unknown,
				) => Promise<{ deletedAt: Date | null } | null>;
			};
			return await delegate.findUnique({
				where: { id },
				select: { deletedAt: true },
			});
		}),
	);

describe("la suppression logique", () => {
	it("efface pour de bon une fiche sans historique", async () => {
		const vehicleId = await r.car();
		const result = await r.asManagerA(() => r.vehicles.delete(vehicleId));

		expect(result.archived).toBe(false);
		expect(await exists("vehicle", vehicleId)).toBeNull();
	});

	it("garde en corbeille un véhicule, un client et un contrat qui ont un historique", async () => {
		const { id, vehicleId, contactId } = await r.book();
		await r.depart(id);
		await r.giveBack(id);

		expect((await r.asManagerA(() => r.contracts.delete(id))).archived).toBe(
			true,
		);
		expect(
			(await r.asManagerA(() => r.vehicles.delete(vehicleId))).archived,
		).toBe(true);
		await r.asManagerA(() => r.contacts.delete(contactId));

		for (const [model, recordId] of [
			["vehicle", vehicleId],
			["contact", contactId],
			["rentalContract", id],
		] as const) {
			expect((await exists(model, recordId))?.deletedAt).not.toBeNull();
		}
		expect(
			await rejectionOf(r.asEmployeeA(() => r.vehicles.byId(vehicleId))),
		).toBeInstanceOf(NotFoundException);
		expect(
			await rejectionOf(r.asEmployeeA(() => r.contacts.byId(contactId))),
		).toBeInstanceOf(NotFoundException);
		const listed = await r.asEmployeeA(() =>
			r.vehicles.list(vehicleListInput.parse({ pageSize: 100 })),
		);
		expect(listed.rows.map((row: { id: string }) => row.id)).not.toContain(
			vehicleId,
		);

		const trash = await r.asManagerA(() =>
			r.trash.list({ kind: "vehicle", page: 1, pageSize: 25 }),
		);
		expect(trash.rows.map((row) => row.id)).toContain(vehicleId);
		const invoices = await runInTenant(r.orgA, () =>
			db.invoice.count({ where: { rentalContractId: id } }),
		);
		expect(invoices).toBeGreaterThan(0);
	});

	it("restaure une fiche de la corbeille, au gérant seulement", async () => {
		const { id, vehicleId } = await r.book();
		await r.depart(id);
		await r.giveBack(id);
		await r.asManagerA(() => r.vehicles.delete(vehicleId));

		expect(
			await rejectionOf(
				r.asEmployeeA(() =>
					r.trash.restore({ kind: "vehicle", id: vehicleId }),
				),
			),
		).toBeInstanceOf(ForbiddenException);
		await r.asManagerA(() =>
			r.trash.restore({ kind: "vehicle", id: vehicleId }),
		);
		expect((await r.asEmployeeA(() => r.vehicles.byId(vehicleId))).id).toBe(
			vehicleId,
		);
	});

	it("refuse de supprimer ce qui a une location en cours", async () => {
		const { id, vehicleId, contactId } = await r.book();
		await r.depart(id);

		expect(await ruleOf(r.asManagerA(() => r.vehicles.delete(vehicleId)))).toBe(
			"LOCATION_EN_COURS",
		);
		expect(await ruleOf(r.asManagerA(() => r.contacts.delete(contactId)))).toBe(
			"LOCATION_EN_COURS",
		);
		expect(await ruleOf(r.asManagerA(() => r.contracts.delete(id)))).toBe(
			"LOCATION_EN_COURS",
		);
	});

	it("dit qu’un numéro appartient à un client supprimé, et le réactive sur une demande en ligne", async () => {
		const { id, contactId } = await r.book();
		await r.asEmployeeA(() =>
			r.contracts.setStatus(
				{ id, status: "CANCELLED", cancelledReason: "Doublon" },
				r.employeeA,
			),
		);
		await r.asManagerA(() => r.contacts.delete(contactId));
		const { phone } = await runInTenant(r.orgA, () =>
			withDeleted(() =>
				db.contact.findUniqueOrThrow({
					where: { id: contactId },
					select: { phone: true },
				}),
			),
		);

		const conflict = await rejectionOf(
			r.asEmployeeA(() =>
				r.contacts.create({
					firstName: "Nouveau",
					phone: phone ?? "",
				} as never),
			),
		);
		expect(conflict).toBeInstanceOf(ConflictException);
		expect((conflict as Error).message).toContain("Corbeille");

		await r.request(await r.car(), { phone });
		expect((await exists("contact", contactId))?.deletedAt).toBeNull();
	});

	it("ne montre pas la corbeille d’une agence à une autre", async () => {
		const trash = await r.asManagerB(() =>
			r.trash.list({ kind: "vehicle", page: 1, pageSize: 25 }),
		);
		expect(trash.total).toBe(0);
	});
});
