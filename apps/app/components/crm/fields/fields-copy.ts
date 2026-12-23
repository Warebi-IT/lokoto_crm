import type { RecordKind } from "@/components/crm/record-sheet/record-stack";
import { t } from "@/lib/i18n";
import type { FieldEntity } from "./fields-entity";

export const SHEET_TITLE = t.fields.champs;

const SUBTITLE: Record<RecordKind, string> = {
	contact: t.fields.ceReglageSAppliqueAToutes,
	vehicle: t.fields.ceReglageSAppliqueATous,
	rentalContract: t.fields.ceReglageSAppliqueATous2,
};

export function subtitleFor(kind: RecordKind): string {
	return SUBTITLE[kind];
}

export const STANDARD_ROW = t.fields.champsStandard;
export const STANDARD_NOTE = t.fields.reorganiserEtMasquerSeulement;
export const CUSTOM_GROUP = t.fields.champsPersonnalises;
export const DRAG_NOTE = t.fields.glissezPourOrdonner;
export const ARCHIVED_ROW = t.fields.archives;
export const ARCHIVED_NOTE = t.fields.valeursConserveesMasquesPartout;
export const NEW_FIELD = t.fields.nouveauChamp;
export const ORDER_NOTE = t.fields.lOrdreIciEstCeluiDe;
export const MANUAL_ONLY = t.fields.saisieManuelleSeulement;
export const TABLE_NOTE = t.fields.aussiUneColonneDuTableau;

export const EMPTY_TITLE = t.fields.aucunChampPersonnalise;
export const EMPTY_BODY = t.fields.creezDesChampsQueLesAgents;

export const ERROR_TITLE = t.fields.impossibleDeChargerVosChamps;
export const ERROR_BODY = t.fields.vosChampsSontToujoursLaReessayez;
export const RETRY = t.fields.reessayer;

export const LABEL_LABEL = t.fields.libelle;
export const KEY_LABEL = t.fields.cle;
export const KEY_HELP = t.fields.leNomUtiliseParLApi;
export const AGENT_LABEL = t.fields.laisserLesAgentsRemplirCeChamp;
export const AGENT_HELP = t.fields.ilsProposentUneValeurAvecSa;
export const BRIEF_LABEL = t.fields.ceQuiCompteCommeReponse;
export const BRIEF_HELP = t.fields.laissezVidePourQueLesAgents;
export const TYPE_LABEL = t.fields.type;
export const OPTIONS_LABEL = t.fields.options;
export const ADD_OPTION = t.fields.ajouterUneOption;
export const ALL_FILLED = t.fields.plusRienARemplir;

export function optionLabel(index: number): string {
	return t.fields.optionNumber(index + 1);
}
export const ADD_FIELD = t.fields.creerLeChamp;
export const CANCEL = t.fields.annuler;
export const SAVE = t.fields.enregistrerLesModifications;
export const ARCHIVE = t.fields.archiver;
export const FILL_REST = t.fields.remplirLeReste;

const SHEET_PLACEMENT: Record<FieldEntity, string> = {
	CONTACT: t.fields.afficherSurLaFicheClient,
	VEHICLE: t.fields.afficherSurLaFicheVehicule,
	RENTAL_CONTRACT: t.fields.afficherSurLaFicheContrat,
};

const TABLE_PLACEMENT: Record<FieldEntity, string> = {
	CONTACT: t.fields.proposerCommeColonneDuTableauClients,
	VEHICLE: t.fields.proposerCommeColonneDuTableauVehicules,
	RENTAL_CONTRACT: t.fields.proposerCommeColonneDuTableauContrats,
};

export function sheetPlacement(entity: FieldEntity): string {
	return SHEET_PLACEMENT[entity];
}

export function tablePlacement(entity: FieldEntity): string {
	return TABLE_PLACEMENT[entity];
}

export const ENTITY_TABS = [
	{ kind: "contact", label: t.fields.clients },
	{ kind: "vehicle", label: t.fields.vehicules },
	{ kind: "rentalContract", label: t.fields.contratsDeLocation },
] as const satisfies readonly { kind: RecordKind; label: string }[];
