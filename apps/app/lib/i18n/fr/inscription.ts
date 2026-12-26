export const inscription = {
	titrePage: "Créer un compte",
	promesse:
		"Gérez vos voitures, vos contrats et vos paiements au même endroit.",
	creerMonCompte: "Créer mon compte",
	benefices: [
		{
			titre: "Fini les doubles réservations",
			texte:
				"Le planning montre chaque voiture, jour par jour. Une voiture déjà louée ne peut pas être réservée une deuxième fois.",
			alt: "Le planning de Lokoto : une ligne par voiture, les locations en barres de couleur sur les jours de la semaine.",
		},
		{
			titre: "Contrats et cautions suivis",
			texte:
				"Chaque contrat garde le client, la voiture, la caution et ce qu’il reste à payer, du départ jusqu’au retour.",
			alt: "Une fiche de contrat dans Lokoto : le client, la voiture, l’avancement en étapes et le reste à payer.",
		},
		{
			titre: "Sachez ce que chaque voiture vous rapporte",
			texte:
				"La finance compte, voiture par voiture, ce qui est entré et ce qui est sorti.",
			alt: "La page finance de Lokoto : ce qu’il vous reste, ce qui reste à encaisser et le détail par voiture.",
		},
	],
	choixTitre: "Quel compte voulez-vous créer ?",
	choixAide: "Vous pourrez inviter votre équipe ensuite.",
	entreprise: "Entreprise",
	entrepriseAide: "Gérer ma flotte, mes contrats et mon équipe",
	particulier: "Particulier",
	particulierAide: "Louer un véhicule",
	bientot: "Bientôt disponible",
	dejaUnCompte: "Déjà un compte ?",
	seConnecter: "Se connecter",
	pasEncoreDeCompte: "Pas encore de compte ?",
	creerUnCompte: "Créer un compte",
	connexionRefusee:
		"La connexion n’a pas abouti. Si votre entreprise ne vous a pas encore invité, utilisez l’adresse qu’elle a invitée, ou attendez l’ouverture des inscriptions.",
	fermeTitre: "Les inscriptions ouvrent bientôt",
	fermeAide:
		"Lokoto accueille pour l’instant les entreprises invitées. Si vous avez reçu une invitation ou une adresse autorisée, connectez-vous.",
	connexionTitre: "Créer votre compte entreprise",
	connexionAide:
		"Connectez-vous avec Google ou recevez un code par e-mail. Aucun mot de passe à retenir.",
	retourAuChoix: "Revenir au choix du compte",
	ou: "ou",
	code: {
		email: "Adresse e-mail",
		emailExemple: "prenom@entreprise.sn",
		emailInvalide: "Saisissez une adresse e-mail valide.",
		recevoir: "Recevoir un code",
		titre: "Saisissez le code",
		envoye: (email: string) =>
			`Si cette adresse peut se connecter, un code à 6 chiffres vient d’être envoyé à ${email}. Il est valable 10 minutes.`,
		champ: "Code à 6 chiffres",
		incomplet: "Le code a 6 chiffres.",
		faux: "Ce code n’est pas bon ou a expiré. Vérifiez-le ou demandez-en un nouveau.",
		tropDEssais: "Trop d’essais avec ce code. Demandez-en un nouveau.",
		seConnecter: "Se connecter",
		renvoyer: "Renvoyer le code",
		renvoyerDans: (secondes: number) => `Renvoyer le code dans ${secondes} s`,
		renvoye: "Un nouveau code est parti.",
		modifier: "Modifier l’adresse",
		erreur:
			"Impossible d’envoyer le code. Vérifiez votre connexion et réessayez.",
	},
	entrepriseForm: {
		titre: "Votre entreprise",
		aide: "Trois informations pour ouvrir votre espace. Vous compléterez le reste plus tard.",
		nom: "Nom de l’entreprise",
		nomExemple: "Dakar Auto Location",
		nomInvalide: "Le nom fait entre 2 et 120 caractères.",
		ville: "Ville",
		villeExemple: "Dakar",
		villeInvalide: "Indiquez la ville de l’entreprise.",
		telephone: "Téléphone",
		telephoneExemple: "77 123 45 67",
		telephoneInvalide:
			"Saisissez un numéro de téléphone valide, par exemple 77 123 45 67.",
		identifiants: "NINEA et RCCM (facultatif)",
		identifiantsAide:
			"Ils seront demandés pour la mise en ligne de votre page de réservation.",
		ninea: "NINEA",
		rccm: "RCCM",
		conditionsAvant: "J’accepte les ",
		conditions: "conditions d’utilisation",
		conditionsEntre: " et la ",
		confidentialite: "politique de confidentialité",
		conditionsApres: ".",
		conditionsRequises: "Acceptez les conditions pour continuer.",
		creer: "Créer mon entreprise",
		erreur:
			"La création n’a pas abouti. Vos informations sont conservées : réessayez.",
	},
	premiersPas: {
		titre: "Premiers pas",
		avancement: (fait: number, total: number) => `${fait} sur ${total} faits`,
		masquer: "Masquer",
		masquerAide: "Masquer les premiers pas",
		fait: "Fait",
		etapes: {
			vehicule: "Ajouter un véhicule",
			informations: "Compléter les informations de l’entreprise",
			membre: "Inviter un membre de l’équipe",
			miseEnLigne: "Demander la mise en ligne",
		},
	},
};
