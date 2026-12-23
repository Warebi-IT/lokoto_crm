export const sso = {
	sso: "SSO",
	vosCollaborateursSeConnectentAvecVotre:
		"Vos collaborateurs se connectent avec votre propre fournisseur d’identité. Tant qu’un fournisseur est configuré, la page de connexion le propose à la place de Google.",
	fournisseur: "Fournisseur",
	openidConnect: "OpenID Connect",
	clientSuffix: (digits: string | null) => ` · client …${digits}`,
	domaineEMail: "Domaine e-mail",
	emetteur: "Émetteur",
	uriDeRedirection: "URI de redirection",
	actions: "Actions",
	supprimer: "Supprimer",
	plusPersonneNePourraSeConnecter:
		"Plus personne ne pourra se connecter par ce fournisseur. S’il est le seul, la page de connexion revient à Google.",
	annuler: "Annuler",
	fournisseurDIdentiteSupprime: "Fournisseur d’identité supprimé.",
	rechercherParNomDomaineOuEmetteur: "Rechercher par nom, domaine ou émetteur…",
	aucunFournisseurDIdentitePourLe:
		"Aucun fournisseur d’identité pour le moment : tout le monde se connecte avec Google.",
	ajouterUnFournisseur: "Ajouter un fournisseur",
	providerSaved: (name: string) => `${name} enregistré.`,
	ajouterUnFournisseurDIdentite: "Ajouter un fournisseur d’identité",
	configurezUnFournisseurOpenidConnect:
		"Configurez un fournisseur OpenID Connect.",
	nom: "Nom",
	nomDuBoutonDeConnexionIl:
		"Nom du bouton de connexion. Il ne pourra plus être modifié.",
	urlDeLEmetteur: "URL de l’émetteur",
	adresseOuSeTrouveLaDecouverte: "Adresse où se trouve la découverte.",
	separezLesParDesVirgules: "Séparez-les par des virgules.",
	identifiantClient: "Identifiant client",
	secretClient: "Secret client",
	ilNeSeraPlusJamaisAffiche: "Il ne sera plus jamais affiché.",
	ajoutezLaChezVotreFournisseurAvant:
		"Ajoutez-la chez votre fournisseur avant d’enregistrer.",
	ajouterLeFournisseur: "Ajouter le fournisseur",
	copyFailed: (label: string) =>
		`Impossible de copier ${label}. Sélectionnez la valeur à la main.`,
	copied: (label: string) => `${label} : copié.`,
	copier: "Copier",
} as const;
