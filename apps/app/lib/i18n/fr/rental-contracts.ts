export const rentalContracts = {
	nouveauContratDeLocation: "Nouveau contrat de location",
	contratDeLocationCree: "Contrat de location créé.",
	reservezUnVehiculePourUnClient:
		"Réservez un véhicule pour un client sur une période donnée.",
	lePrixParJourDoitEtre: "Le prix par jour doit être un nombre.",
	laCautionDoitEtreUnNombre: "La caution doit être un nombre.",
	leForfaitKilometriqueDoitEtreUn:
		"Le forfait kilométrique doit être un nombre entier.",
	verifiezLesTranchesKilometriques: "Vérifiez les tranches kilométriques.",
	laDerniereTrancheDoitEtreSans: "La dernière tranche doit être sans limite.",
	vehicule: "Véhicule",
	choisissezDAbordLesDates: "Choisissez d’abord les dates",
	rechercheDesDisponibilites: "Recherche des disponibilités…",
	choisirUnVehiculeDisponible: "Choisir un véhicule disponible",
	aucunVehiculeNEstDisponibleA: "Aucun véhicule n’est disponible à ces dates.",
	availableForPeriod: (count: number) =>
		`${count} véhicule${count < 2 ? "" : "s"} disponible${count < 2 ? "" : "s"} pour cette période.`,
	client: "Client",
	choisirUnClient: "Choisir un client",
	vendeur: "Vendeur",
	choisirUnVendeur: "Choisir un vendeur",
	dateDeDepart: "Date de départ",
	heureDeDepart: "Heure de départ",
	heureDeRetour: "Heure de retour",
	dateDeRetour: "Date de retour",
	prixParJour: "Prix par jour",
	caution: "Caution",
	kilometresInclusParJour: "Kilomètres inclus par jour",
	tarificationDesKilometresSupplementaires:
		"Tarification des kilomètres supplémentaires",
	ajouterUneTranche: "Ajouter une tranche",
	kmDansLaTranche: "Km dans la tranche",
	illimite: "Illimité",
	prixKm: "Prix / km",
	supprimer: "Supprimer",
	creerLeContrat: "Créer le contrat",
	annuler: "Annuler",
	agence: "Agence",
	enLigne: "En ligne",
	statut: "Statut",
	enRetard: "En retard",
	dates: "Dates",
	montant: "Montant",
	derniereActivite: "Dernière activité",
	canal: "Canal",
	rechercherUnVehiculeOuUnClient: "Rechercher un véhicule ou un client…",
	aucunContratDeLocationNeCorrespond:
		"Aucun contrat de location ne correspond à cette vue.",
	contrats: "contrats ·",
	nonComptabiliseSAucunTauxPour: "non comptabilisé(s) (aucun taux pour",
	contrats2: "contrats",
	reassigned: (count: string) => `${count} : réaffectation effectuée.`,
	bulkDeleted: (count: string) => `${count} : suppression effectuée.`,
	confirmDelete: (count: string) => `Supprimer ${count} ?`,
	leursPaiementsIncidentsEtEtatsDes:
		"Leurs paiements, incidents et états des lieux seront aussi supprimés. Cette action est définitive.",
	contratsDeLocation: "Contrats de location",
	reservationsLocationsEnCoursEtRetours:
		"Réservations, locations en cours et retours de véhicules.",
	contrats3: "Contrats",
	resume: (total: number, pending: number, late: number) => {
		const parts = [];
		if (pending > 0) parts.push(`${pending} à traiter`);
		if (late > 0) parts.push(`${late} en retard`);
		const head = `${total} ${total > 1 ? "contrats" : "contrat"}`;
		return parts.length > 0
			? `${head}, dont ${parts.join(" et ")}.`
			: `${head}.`;
	},
	etats: "États des contrats",
	onglets: {
		all: "Tous",
		DRAFT: "À traiter",
		RESERVED: "Confirmés",
		ACTIVE: "En cours",
		LATE: "En retard",
		RETURN_CHECK: "À vérifier",
		DISPUTE: "Litiges",
		COMPLETED: "Terminés",
		CANCELLED: "Annulés",
	},
	clientEtVehicule: "Client et véhicule",
	periode: "Période",
	etat: "État",
	joursDeRetard: (days: number) =>
		days > 1 ? `${days} jours de retard` : "1 jour de retard",
	jourSur: (day: number, total: number) => `Jour ${day} sur ${total}`,
	partA: (time: string) => `Part à ${time}`,
	jours: (count: number) => (count > 1 ? `${count} jours` : "1 jour"),
	reste: (amount: string) => `Reste ${amount}`,
	paye: "Payé",
	affiches: (shown: number, total: number) =>
		`${shown} ${shown > 1 ? "contrats affichés" : "contrat affiché"} sur ${total}`,
	rechercher: "Client ou plaque",
	nouvelleReservation: "Nouvelle réservation",
} as const;
