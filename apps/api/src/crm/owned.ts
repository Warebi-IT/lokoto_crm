import type { Db } from "@crm/db";
import { requireTenant } from "@crm/db/tenant";
import { NotFoundException } from "@nestjs/common";

export interface OwnedRefs {
	contactId?: string | null;
	vehicleId?: string | null;
	rentalContractId?: string | null;
	incidentId?: string | null;
	categoryId?: string | null;
}

function refuse(label: string, id: string): never {
	const none = label === "catégorie" ? "Aucune" : "Aucun";
	throw new NotFoundException(`${none} ${label} avec l’identifiant ${id}.`);
}

export async function requireOwned(db: Db, refs: OwnedRefs): Promise<void> {
	const { contactId, vehicleId, rentalContractId, incidentId, categoryId } =
		refs;
	const select = { id: true } as const;

	if (contactId) {
		const row = await db.contact.findUnique({
			where: { id: contactId },
			select,
		});
		if (!row) refuse("client", contactId);
	}

	if (vehicleId) {
		const row = await db.vehicle.findUnique({
			where: { id: vehicleId },
			select,
		});
		if (!row) refuse("véhicule", vehicleId);
	}

	if (rentalContractId) {
		const row = await db.rentalContract.findUnique({
			where: { id: rentalContractId },
			select,
		});
		if (!row) refuse("contrat", rentalContractId);
	}

	if (incidentId) {
		const row = await db.incident.findUnique({
			where: { id: incidentId },
			select,
		});
		if (!row) refuse("incident", incidentId);
	}

	if (categoryId) {
		const row = await db.vehicleCategory.findUnique({
			where: { id: categoryId },
			select,
		});
		if (!row) refuse("catégorie", categoryId);
	}
}

export async function requireOwnedAnnotation(
	db: Db,
	id: string,
): Promise<void> {
	const row = await db.incidentDamageAnnotation.findFirst({
		where: { id, incident: { organizationId: requireTenant() } },
		select: { id: true },
	});
	if (!row) refuse("dommage", id);
}
