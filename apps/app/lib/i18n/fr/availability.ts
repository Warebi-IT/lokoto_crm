export const availability = {
	diesel: "Diesel",
	essence: "Essence",
	electrique: "Électrique",
	dateDeDepart: "Date de départ",
	dateDeRetour: "Date de retour",
	aucunVehiculeTrouve: "Aucun véhicule dans la flotte.",
	choisissezLesDates:
		"Choisissez une date de retour postérieure à la date de départ.",
	disponibiliteDesVehicules: "Disponibilité des véhicules",
	verifiezQuelsVehiculesSontDisponiblesEntre:
		"Vérifiez quels véhicules sont disponibles entre deux dates.",
	resultats: (count: number, days: number) =>
		`${count} ${count > 1 ? "véhicules disponibles" : "véhicule disponible"} pour ${days} ${days > 1 ? "jours" : "jour"}`,
	aucunDisponible: "Aucun véhicule disponible à ces dates",
	aucunDisponibleAide:
		"Essayez d’autres dates : un véhicule se libère peut-être un jour plus tard.",
	erreur: "Impossible de vérifier la disponibilité.",
	erreurAide: "Vérifiez la connexion, puis réessayez.",
	reessayer: "Réessayer",
	parJour: "par jour",
	total: "Total estimé",
	pourNJours: (days: number) => `pour ${days} ${days > 1 ? "jours" : "jour"}`,
	caution: "Caution",
	sansCaution: "Aucune caution",
	sansTarif: "Tarif non renseigné",
	indisponibles: "Indisponibles à ces dates",
	pris: "Pris à ces dates",
	indisponiblesAide:
		"Loués, réservés, en entretien, hors service ou sans assurance valable.",
} as const;
