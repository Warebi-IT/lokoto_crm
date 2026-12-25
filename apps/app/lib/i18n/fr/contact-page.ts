export const contactPage = {
	resume: (total: number, toCheck: number) =>
		`${total} ${total > 1 ? "clients" : "client"}${toCheck > 0 ? `, ${toCheck} ${toCheck > 1 ? "dossiers" : "dossier"} à vérifier` : ""}.`,
	rechercher: "Nom ou téléphone",
	liste: "Liste des clients",
	nouveauClient: "Nouveau client",
	tousLesClients: "Tous les clients",
	choisir: "Choisissez un client pour ouvrir son dossier.",
	aucunClient: "Aucun client ne correspond à cette recherche.",
	aucunClientEncore: "Aucun client pour l’instant.",
	reserver: "Réserver",
	appeler: "Appeler",
	whatsapp: "WhatsApp",
	locations: (count: number) => (count > 1 ? "locations" : "location"),
	absences: (count: number) => (count > 1 ? "absences" : "absence"),
	resteAPayer: "reste à payer",
	depenses: "dépensés",
	dossier: "Dossier",
	dossierComplet: "Toutes les pièces demandées sont reçues.",
	pieceManquante: (piece: string) =>
		`${piece} manquant pour le prochain départ.`,
	piecesManquantes: (count: number) =>
		`${count} ${count > 1 ? "pièces manquantes" : "pièce manquante"}.`,
	recu: "Reçu",
	manquant: "Manquant",
	facultatif: "Facultatif",
	numeroVerifiePhotoAbsente: "Numéro vérifié, photo absente",
	dossierNumerosVerifies:
		"Pièces vérifiées par leur numéro. Les photos n’ont pas été jointes.",
	ajouter: (piece: string) => `Ajouter : ${piece.toLowerCase()}`,
	finitPar: (masked: string) => `Numéro ${masked}`,
	pieces: {
		ID_CARD: "Pièce d’identité",
		DRIVERS_LICENSE: "Permis de conduire",
		PROOF_OF_ADDRESS: "Justificatif de domicile",
	},
	aucuneLocation: "Aucune location pour l’instant.",
	historique: "Locations",
	details: "Détails du client",
	situation: {
		LATE: (day: string) => `Retour en retard, attendu le ${day}`,
		ACTIVE_TODAY: (time: string | null) =>
			time ? `Retour aujourd’hui à ${time}` : "Retour aujourd’hui",
		ACTIVE: (day: string) => `En location jusqu’au ${day}`,
		DRAFT: "Demande en attente",
		RESERVED_TODAY: (time: string | null) =>
			time ? `Départ aujourd’hui à ${time}` : "Départ aujourd’hui",
		RESERVED: (from: string, to: string) => `Réservé du ${from} au ${to}`,
		COMPLETED: (day: string) => `Dernière location le ${day}`,
		NONE: "Aucune location",
	},
	retourListe: "Tous les clients",
};
