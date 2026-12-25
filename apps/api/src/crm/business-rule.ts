import { UnprocessableEntityException } from "@nestjs/common";

export type RuleCode =
	| "CLIENT_NON_VERIFIE"
	| "PERMIS_EXPIRE"
	| "CLIENT_SUSPENDU"
	| "TRANSITION_INTERDITE"
	| "VEHICULE_INDISPONIBLE"
	| "DUREE_INVALIDE"
	| "CAUTION_MANQUANTE"
	| "DEPART_REFUSE"
	| "RETOUR_INVALIDE"
	| "ANNULATION_REFUSEE"
	| "LITIGE_OUVERT"
	| "VOL_MANQUANT"
	| "FACTURE_VERROUILLEE"
	| "PENALITE_A_VALIDER"
	| "REFERENCE_MANQUANTE"
	| "LOCATION_EN_COURS"
	| "FICHE_SUPPRIMEE"
	| "PHOTOS_MANQUANTES";

export class BusinessRuleError extends UnprocessableEntityException {
	constructor(
		readonly ruleCode: RuleCode,
		message: string,
	) {
		super(message);
	}
}
