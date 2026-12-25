export const marketplace = {
	titre: "Adresse et marketplace",
	description:
		"Les coordonnées de l’agence et sa future présence sur la marketplace.",
	ville: "Ville",
	quartier: "Quartier",
	adresse: "Adresse",
	telephone: "Téléphone",
	agenceVisible: "Agence visible sur la marketplace",
	agenceVisibleAide:
		"La marketplace n’est pas encore ouverte. Ce réglage sera pris en compte à son lancement.",
	horaires: "Horaires d’ouverture",
	pagePublique: "Page de réservation publique",
	adresseDeLaPage: "Adresse de la page publique",
	copierLeLien: "Copier le lien",
	lienCopie: "Lien copié.",
	copieImpossible:
		"Impossible de copier le lien. Sélectionnez l’adresse et copiez-la.",
	pagePubliqueAide: (adresse: string) =>
		`Quand elle est activée, toute personne peut voir vos véhicules et envoyer une demande à l’adresse ${adresse}.`,
	enregistrer: "Enregistrer",
	enregistre: "Coordonnées enregistrées.",
	categorieMarche: "Catégorie marché",
	nonRenseignee: "Non renseignée",
	publie: "Publié sur la marketplace",
	oui: "Oui",
	non: "Non",
	categories: {
		CITY_CAR: "Citadine",
		SEDAN: "Berline",
		SUV: "SUV",
		PICKUP: "Pick-up",
		MINIBUS: "Minibus",
		UTILITY: "Utilitaire",
	},
} as const;
