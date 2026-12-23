import { t } from "@/lib/i18n";
import type { FieldEntity } from "./fields-entity";

export const STANDARD_FIELDS: Record<FieldEntity, readonly string[]> = {
	CONTACT: [
		t.fields.prenom,
		t.fields.nom,
		t.fields.eMail,
		t.fields.telephone,
		t.fields.responsable,
	],
	VEHICLE: [
		t.fields.type,
		t.fields.marque,
		t.fields.modele,
		t.fields.annee,
		t.fields.immatriculation,
		t.fields.statut,
		t.fields.tarifJournalier,
		t.fields.kilometrage,
		t.fields.responsable,
	],
	RENTAL_CONTRACT: [
		t.fields.vehicule,
		t.fields.locataire,
		t.fields.statut,
		t.fields.dateDeDebut,
		t.fields.dateDeFin,
		t.fields.prixParJour,
		t.fields.caution,
		t.fields.responsable,
	],
};
