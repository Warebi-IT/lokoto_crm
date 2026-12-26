const ROLES = {
	owner: "Propriétaire",
	admin: "Gérant",
	member: "Employé",
};

export const team = {
	roles: ROLES,
	roleName: (role: string): string =>
		(ROLES as Record<string, string>)[role] ?? ROLES.member,
	rolesAide: {
		admin: "Gère la flotte, les contrats, la finance et l’équipe.",
		member:
			"Fait les réservations, les départs et les retours. Ne voit pas la finance.",
	} as Record<string, string>,
	inviter: "Inviter un membre",
	inviterTitre: "Inviter un membre",
	inviterAide:
		"La personne reçoit un lien. Elle se connecte avec cette adresse pour rejoindre votre entreprise.",
	email: "Adresse e-mail",
	emailExemple: "prenom@exemple.com",
	emailInvalide: "Saisissez une adresse e-mail valide.",
	role: "Rôle",
	envoyer: "Envoyer l’invitation",
	envoyee: (email: string) => `Invitation envoyée à ${email}.`,
	creee: (email: string) => `Invitation créée pour ${email}.`,
	sansEmail:
		"L’envoi d’e-mails n’est pas configuré. Partagez le lien ci-dessous.",
	rappel: (email: string) =>
		`Rappelez-lui de se connecter avec l’adresse ${email}.`,
	lien: "Lien d’invitation",
	copierLeLien: "Copier le lien",
	lienCopie: "Lien copié.",
	copieImpossible:
		"Impossible de copier le lien. Sélectionnez-le et copiez-le.",
	partagerWhatsapp: "Partager sur WhatsApp",
	messageWhatsapp: (organisation: string, lien: string) =>
		`Bonjour, je vous invite à rejoindre ${organisation} sur Lokoto. Connectez-vous avec l’adresse à laquelle je vous ai invité : ${lien}`,
	inviterUnAutre: "Inviter une autre personne",
	fermer: "Fermer",
	enAttente: "Invitations en attente",
	enAttenteAide: "Elles expirent 7 jours après l’envoi.",
	aucuneEnAttente: "Aucune invitation en attente.",
	expireLe: (date: string) => `Expire le ${date}`,
	expiree: "Expirée",
	renvoyer: "Renvoyer",
	renvoyee: "Invitation renvoyée pour 7 jours.",
	annuler: "Annuler",
	annulerInvitation: (email: string) => `Annuler l’invitation de ${email}`,
	annulee: "Invitation annulée.",
	chargementImpossible: "Impossible de charger les invitations.",
	reessayer: "Réessayer",
	retirer: "Retirer l’accès",
	retirerTitre: (nom: string) => `Retirer l’accès de ${nom} ?`,
	retirerAide:
		"Cette personne ne pourra plus ouvrir l’application de votre entreprise. Ses contrats, paiements et actions passées restent enregistrés.",
	retire: "Accès retiré.",
	actionsPour: (nom: string) => `Actions pour ${nom}`,
	invitation: {
		titre: (organisation: string) => `Rejoindre ${organisation}`,
		roleOffert: (role: string) =>
			`Vous êtes invité comme ${role.toLowerCase()}.`,
		connectezVous:
			"Connectez-vous avec l’adresse e-mail à laquelle vous avez reçu l’invitation.",
		seConnecter: "Se connecter pour accepter",
		accepter: "Accepter l’invitation",
		acceptee: "Bienvenue dans l’équipe.",
		expiree: "Cette invitation a expiré",
		expireeAide: "Demandez à votre gérant de vous la renvoyer.",
		annulee: "Cette invitation a été annulée",
		annuleeAide: "Demandez à votre gérant de vous en envoyer une nouvelle.",
		utilisee: "Cette invitation a déjà été utilisée",
		utiliseeAide:
			"Si c’est vous qui l’avez acceptée, connectez-vous pour ouvrir votre espace.",
		introuvable: "Invitation introuvable",
		introuvableAide:
			"Le lien est incomplet ou n’existe pas. Vérifiez-le ou demandez-en un nouveau.",
		mauvaiseAdresse: "Cette invitation est pour une autre adresse",
		mauvaiseAdresseAide: (email: string) =>
			`Vous êtes connecté avec ${email}. Connectez-vous avec l’adresse qui a reçu l’invitation.`,
		changerDeCompte: "Changer de compte",
		nonVerifiee: "Adresse non vérifiée",
		nonVerifieeAide:
			"Connectez-vous avec Google ou avec un code reçu par e-mail pour confirmer votre adresse.",
		dejaMembre: "Vous faites déjà partie d’une entreprise",
		dejaMembreAide:
			"Dans cette version, un compte ne peut appartenir qu’à une seule entreprise.",
		ouvrirMonEspace: "Ouvrir mon espace",
		chargementImpossible: "Impossible de lire cette invitation.",
	},
	sansEntreprise: {
		invitations: "Vos invitations",
		invitationsAide: "Choisissez l’entreprise que vous rejoignez.",
		rejoindre: (organisation: string) => `Rejoindre ${organisation}`,
		creer: "Créer mon entreprise",
		creerSeul:
			"Votre adresse peut créer l’espace de votre entreprise. Votre équipe vous rejoindra ensuite sur invitation.",
		creerAide: "Vous pouvez aussi créer l’espace de votre propre entreprise.",
	},
};
