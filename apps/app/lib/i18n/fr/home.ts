const plural = (count: number, one: string, many: string) =>
	count > 1 ? many : one;

export const home = {
	bonjour: (firstName: string) =>
		firstName ? `Bonjour ${firstName}` : "Bonjour",
	nouvelleReservation: "Nouvelle réservation",
	demandes: (count: number) =>
		count === 1
			? "une demande attend votre réponse"
			: `${count} demandes attendent votre réponse`,
	retards: (count: number) =>
		`${count} ${plural(count, "contrat en retard", "contrats en retard")}`,
	departs: (count: number) => `${count} ${plural(count, "départ", "départs")}`,
	retours: (count: number) => `${count} ${plural(count, "retour", "retours")}`,
	aujourdhuiSuffixe: "aujourd’hui",
	rienNePresse: "Rien ne presse aujourd’hui.",
	nouvelleDemande: "Nouvelle demande, reçue",
	veutLouer: (client: string, vehicle: string) =>
		`${client} veut louer ${vehicle}`,
	jours: (count: number) => `${count} ${plural(count, "jour", "jours")}`,
	repondre: "Répondre",
	enRetardTag: "En retard",
	nAPasRendu: (client: string, vehicle: string) =>
		`${client} n’a pas encore rendu ${vehicle}`,
	retourPrevuLe: "Retour prévu le",
	voirLeContrat: "Voir le contrat",
	prochainDepart: "Prochain départ",
	partAvec: (client: string, vehicle: string) =>
		`${client} part avec ${vehicle}`,
	prochainRetour: "Prochain retour",
	rend: (client: string, vehicle: string) => `${client} rend ${vehicle}`,
	preparerLeDepart: "Préparer le départ",
	preparerLeRetour: "Préparer le retour",
	enregistrerLeRetour: "Enregistrer le retour",
	toutEstAJour: "Tout est à jour",
	toutEstAJourTexte:
		"Aucune demande ni retard. Le comptoir est prêt pour la suite.",
	aujourdhui: "Aujourd’hui",
	nRetards: (count: number) => `${count} ${plural(count, "retard", "retards")}`,
	depart: "Départ",
	retour: "Retour",
	retourAttendu: "Retour attendu",
	appeler: "Appeler",
	aucunMouvement: "Aucun départ ni retour aujourd’hui.",
	chargementImpossible: "Ces informations n’ont pas pu être chargées.",
	reessayer: "Réessayer",
	leParc: "Le parc",
	voirLaFlotte: "Voir la flotte",
	surPlace: (count: number) =>
		`${count} ${plural(count, "véhicule sur place", "véhicules sur place")}`,
	chezClients: (count: number) => `${count} chez des clients`,
	enEntretienCompte: (count: number) => `${count} en entretien`,
	horsServiceCompte: (count: number) => `${count} hors service`,
	volesCompte: (count: number) =>
		`${count} ${plural(count, "déclaré volé", "déclarés volés")}`,
	aucunVehicule: "Aucun véhicule dans la flotte pour le moment.",
	ajouterUnVehicule: "Ajouter un véhicule",
	rentreA: (time: string) => `Rentre à ${time}`,
	rentreLe: "Rentre le",
	enRetard: "En retard",
	enEntretien: "En entretien",
	horsService: "Hors service",
	assuranceEchue: "Assurance échue",
	partA: (time: string) => `Part à ${time}`,
	court: {
		retard: "Retard",
		entretien: "Entretien",
		bloque: "Bloqué",
		horsService: "Hors service",
	},
	papiers: "Papiers à renouveler",
	voirLes: (count: number) => `Voir les ${count}`,
	echueLe: "Échue le",
	aucunPapier: "Aucun papier à renouveler dans les 30 jours.",
	encaissesDepuis: (month: string) => `encaissés depuis le 1er ${month}`,
	facture: "Facturé",
	resteAEncaisser: "Reste à encaisser",
	occupation: "Occupation de la flotte",
	voirLesFinances: "Voir les finances",
} as const;
