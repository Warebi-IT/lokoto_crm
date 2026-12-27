Tu es le développeur principal du dépôt lokoto_crm (Turborepo, Bun, Next.js 16 dans apps/app, NestJS + tRPC dans apps/api, Prisma + Postgres dans packages/db, Tailwind v4 et composants shadcn dans packages/ui).

Mission : donner à Lokoto l'interface des maquettes fournies, sur toute l'application et sur la page publique, et corriger les défauts listés à l'étape 1. L'interface actuelle est propre mais plate : toutes les cartes ont le même poids, les véhicules sont des carrés gris, rien ne guide l'œil. Les maquettes règlent ça.

Travaille seul, sans me poser de question. Quand un choix se présente, prends-le et note-le dans le rapport.

=== LES MAQUETTES ===

Elles sont dans maquettes-lokoto.zip. Cherche ce fichier à la racine du dépôt, dans docs/, puis dans le dossier Téléchargements. Décompresse-le dans docs/maquettes/. Si tu ne le trouves pas, arrête-toi et dis-le-moi : c'est le seul cas où tu t'arrêtes.

- images/ : 11 écrans en PNG. Regarde-les toutes avant de coder.
- ecrans/ : les mêmes écrans en HTML. Les tailles, couleurs et espacements exacts s'y lisent. C'est une référence visuelle : ne copie pas ce HTML, reconstruis-le avec les composants de packages/ui.
- vehicules/ : 7 silhouettes SVG et le décor de la page publique.

En cas d'écart, l'ordre est : les règles de gestion du code, ce prompt, les maquettes, l'ancien docs/design.md. Les noms, montants et dates des maquettes sont des exemples : n'en écris aucun en dur.

=== LIMITES ===

- Ne pousse jamais sur main, dev ou release. Ne fusionne aucune pull request.
- Aucun déploiement. Aucune commande contre une base ou un stockage distant. Si BDD_URL ne désigne pas une base locale, crée une base Postgres locale pour tes essais et ne lance rien contre l'autre.
- Pas de db:reset, --force ni --no-verify.
- N'affaiblis aucun test ni contrôle de permission. L'Employé ne voit jamais le chiffre d'affaires, les encaissements du mois ni la finance.
- Pas de nouvelle dépendance dans les paquets livrés. Un outil de capture d'écran hors dépôt est permis.
- Tu peux ajouter à l'API des lectures filtrées par agence quand un écran en a besoin, avec leur test d'isolation. Aucune nouvelle table, aucune migration, aucune règle de gestion modifiée.
- Une donnée qui n'existe pas ne s'invente pas : retire l'élément et note-le.

=== RÈGLES DU DÉPÔT ===

- Lis AGENTS.md, docs/design.md, docs/api.md, docs/lokoto-v1-ecarts.md et les skills shadcn et nuqs de .agents/skills/.
- Aucun commentaire dans le code. Aucun « Co-Authored-By ».
- packages/ui est la seule source des composants. Aucune couleur, aucun rayon ni aucune ombre en dur dans apps/app. Les SVG des véhicules font exception pour leurs couleurs internes.
- Textes en français dans apps/app/lib/i18n/fr.
- Après une modification de routeur : bun run --filter=api trpc:generate, puis commit du fichier généré.

=== ORGANISATION ===

1. Pars de feat/lokoto-v1-design à jour. Crée feat/lokoto-interface-v2.
2. Lance check-types, lint et test avant de commencer. Note les échecs déjà présents. N'en ajoute aucun.
3. Mets d'abord à jour docs/design.md avec la section « Système » ci-dessous.
4. Un commit au moins par étape. Après chaque écran, ouvre-le dans un navigateur à 360, 768 et 1280 px et compare-le à la maquette. Corrige avant de passer au suivant. Un écran que tu n'as pas vu n'est pas terminé.
5. À la fin, pousse la branche.

=== SYSTÈME ===

Principe : une seule chose crie par écran, le véhicule est l'image, le reste se tait.

Trois niveaux de surface, sans filet ni ombre sur les cartes :

| Token | Clair | Sombre | Usage |
| --- | --- | --- | --- |
| --background | #eff3ec | #121414 | Fond de page |
| --panel (nouveau) | #dfe8db | #2a2d2d | Panneau, fond des véhicules, élément choisi dans une liste |
| --card, --popover | #ffffff | #1e2020 | Cartes, champs, menus |
| --muted, --secondary, --accent | #dfe8db | #2a2d2d | Survol, bouton secondaire |
| --foreground | #121414 | #f5f7f5 | Texte |
| --muted-foreground | #55605a | #a3aca6 | Texte secondaire |
| --border | #e3e9e0 | #343838 | Filet entre deux lignes d'une même carte |
| --primary | #007a33 | #007a33 | Carte forte et bouton principal, texte blanc |
| --primary-text | #00692c | #6ddd81 | Liens et icônes vertes |
| --brand | #008b3a | #008b3a | Logo et cercle décoratif de la carte forte |
| --highlight (nouveau) | #6ddd81 | #6ddd81 | Étiquette sur la carte forte, compteur, onglet actif du téléphone. Texte #121414 |
| --ink (nouveau) | #121414 | #f5f7f5 | Bouton d'action secondaire, filtre actif |
| --ink-foreground (nouveau) | #ffffff | #121414 | Texte sur --ink |

Garde --input, --ring, --destructive et les tons d'état actuels.

Règles :
- Une carte forte verte par écran, jamais deux. Elle porte l'action attendue, avec un bouton blanc. Sur un écran qui a une carte forte, elle prime sur le bouton vert de l'en-tête.
- Barre latérale : elle perd son fond noir et repose sur le fond de page. L'élément actif est une pastille blanche de 48 px, icône verte. L'agence et le compte sont en bas, dans un panneau. Supprime l'en-tête de 64 px sur ordinateur : le titre de page prend sa place.
- Titres de page : 40/48 en 600, interlettrage -0.03em ; 32/40 sur téléphone. Titres de section : 20/32. Chiffre clé : 32/40 à 48/56 en Geist.
- Une phrase utile sous le titre, tirée des données (« 9 contrats, dont 1 à traiter et 1 en retard »). Supprime les descriptions générales comme « Liste de clients ».
- Boutons, champs et onglets : 48 px partout. 40 px seulement dans un groupe segmenté.
- Rayons : 16 cartes, 8 images et champs, 999 boutons, pastilles et recherche.
- Espacement : grille de 8, avec 4 dans un composant. Le test de la grille doit passer.
- Pas de majuscules espacées ni de point vert devant les titres : supprime ce style des fiches.
- Icônes Carbon. Pas d'emoji, de dégradé, de halo ni de verre dépoli.

Véhicules : crée packages/ui/src/components/vehicle-illustration.tsx à partir des SVG.
- Choix du dessin : marketCategory d'abord (CITY_CAR et SEDAN berline, SUV suv, PICKUP pickup, MINIBUS minibus, UTILITY camion), sinon type (CAR berline, MOTORCYCLE moto, SCOOTER scooter, TRUCK camion, MINIBUS minibus).
- Couleur : lis Vehicle.color, en français et en anglais, et associe-la à une petite palette (blanc, noir, gris, rouge, bleu, vert, jaune, beige). Couleur inconnue : blanc. Les variables sont --vehicule et --vehicule-ombre.
- Une photo ajoutée par l'agence remplace toujours le dessin, sur le même fond --panel, en object-fit cover.
- Variante « absent » : silhouette en gris à 16 %, pour un véhicule sorti.
- Décoratif quand le nom du véhicule est écrit à côté.

=== ÉTAPE 1 : CORRECTIONS ===

1. contacts.service.ts, deleteDocument : quand un document a une copie privée et une ancienne copie publique, seule la première est supprimée. Supprime les deux. Si une suppression échoue, garde la ligne en base et renvoie une erreur claire. Ajoute un test.
2. Fiche contrat à 360 px : le titre s'affiche une lettre par ligne. L'étape 3 refait cet écran ; vérifie aussi les fiches client et véhicule, qui partagent le même en-tête.
3. Pastille de caution illisible sur le bandeau vert.
4. Erreurs d'hydratation sur l'accueil, les contrats, la flotte et les paramètres.
5. Avertissement de generateMetadata sur /a/[slug].

=== ÉTAPE 2 : ACCUEIL (images 01 et 07) ===

- Titre « Bonjour » et le prénom, la date, une phrase sur ce qui attend.
- Carte forte : la demande la plus ancienne à traiter. Sinon, dans cet ordre : un contrat en retard, le prochain départ, le prochain retour. Sinon, « Tout est à jour » et le bouton Nouvelle réservation.
- « Aujourd'hui » : retards, départs et retours en une seule liste, classée par heure, retards en premier.
- « Le parc » : la signature de Lokoto. Une place par véhicule. Le véhicule présent est dessiné ; celui qui est sorti laisse sa silhouette et son heure de retour. Retard, entretien et assurance échue s'écrivent sous le nom. Au-delà de 24 véhicules, montre d'abord ceux qui ont un événement, puis « Voir la flotte ».
- « Papiers à renouveler » : les 3 plus urgents.
- Mois en cours : Gérant seulement. Pour l'Employé, « Papiers à renouveler » prend toute la largeur.

=== ÉTAPE 3 : CONTRATS (images 02, 03 et 08) ===

- Liste : les états deviennent des onglets avec leur nombre en grand, à la place des filtres. Tableau à 4 colonnes : client et véhicule avec son image, période avec barre d'avancement, état, montant et reste dû. Vendeur, canal et colonnes passent dans un menu « Plus de filtres ». Les cases à cocher n'apparaissent qu'après « Sélectionner ». Sous 768 px : des cartes.
- Fiche : elle devient une page entière, avec un retour vers la liste. À gauche : le client et le véhicule en grand, l'avancement en 5 étapes, les faits du départ et du retour, les documents, l'historique. À droite : la carte forte « Prochaine étape », puis l'argent avec le reste à payer en grand. Incidents, conducteurs, livraison et kilométrage supplémentaire restent accessibles plus bas : rien ne disparaît.
- Contrat à traiter : la carte forte propose « Confirmer » et « Refuser ». En litige : « Clore le litige », pour le Gérant.
- Téléphone : la prochaine étape est fixée en bas de l'écran.
- Les parcours de départ et de retour gardent leur logique et prennent le nouveau style.

=== ÉTAPE 4 : FLOTTE ET CLIENTS (images 04 et 05) ===

- Flotte : filtres par type avec leur dessin et leur nombre, cartes à grande image. L'état est posé sur l'image. L'alerte est une ligne de texte, pas un bandeau. Un véhicule dont l'assurance est échue affiche « Non louable ».
- Fiche véhicule : même construction que la fiche contrat.
- Clients : liste à gauche, dossier à droite à partir de 1024 px ; deux écrans séparés en dessous. La ligne sous le nom dit la situation du moment (« Retour ce soir à 18:00 »). Boutons Réserver, Appeler et WhatsApp en haut du dossier.
- Dossier : une tuile par pièce demandée, « Reçu » ou « Manquant », et un bouton vert pour la pièce qui bloque un départ. Numéro masqué sauf les 4 derniers caractères.
- Bandeau rouge et motif pour un client suspendu.

=== ÉTAPE 5 : FINANCE ET AUTRES ÉCRANS (image 06) ===

- Finance : « Ce qu'il vous reste » en carte forte, « À encaisser » en vert clair avec le lien vers les contrats non soldés, puis « Où est passé l'argent » en cascade. Tableau par véhicule ensuite. Les autres graphiques passent sous « Analyses », repliés. Un montant ne sort jamais de sa carte : vérifie avec 125 000 000 FCFA.
- Si le résultat est négatif, la carte forte passe en --card avec le chiffre en --destructive.
- Planning, disponibilité, factures, paramètres, connexion, états vides, erreurs et chargement : applique le même système. Planning : l'image du véhicule dans la première colonne, lignes de 64 px, barres de 40 px. Un état vide montre un véhicule en silhouette et une seule action.

=== ÉTAPE 6 : PAGE PUBLIQUE (images 09, 10 et 11) ===

- L'agence parle en son nom. Lokoto n'apparaît qu'en pied de page, « Propulsé par Lokoto ».
- Accueil : décor illustré à gauche, choix des dates en carte forte à droite. Sur téléphone, l'un sous l'autre. Titre : « Votre voiture à » suivi de la ville ; sans ville, « Votre voiture vous attend ».
- « À partir de » : le tarif journalier le plus bas des véhicules louables. Absent s'il n'y en a pas.
- Cartes : image, modèle, type, total pour la durée, caution, « Choisir ». Sans dates : prix par jour.
- « Comment ça se passe » en 3 étapes.
- Demande : le véhicule en haut, le lieu en deux grands choix (le supplément vient des réglages de l'agence), les coordonnées, le total fixé en bas. Garde l'option chauffeur, l'adresse, le numéro de vol, les heures et la case de consentement. La case n'est jamais cochée d'avance.
- Toujours en thème clair. Le décor et les dessins sont en SVG dans la page, sans image à télécharger. Contenu principal en moins de 3 s sur un réseau mobile lent.

=== ÉTAPE 7 : CONTRÔLE ET RAPPORT ===

1. Tous les écrans à 360, 768 et 1280 px, en clair et en sombre, en Gérant et en Employé. Aucun débordement horizontal, sauf dans le planning.
2. Contrastes mesurés : 4,5 pour le texte, 3 pour les contours utiles.
3. Clavier seul : réservation, départ, retour, demande en ligne.
4. Cas limites : aucun véhicule, 60 véhicules, nom de client de 40 caractères, agence sans ville ni logo.
5. check-types, lint et test, sans nouvel échec.
6. docs/rapport-interface-v2.md, en français simple : prêt ou non et pourquoi ; ce que je dois faire à la main ; les écarts avec les maquettes et leur raison ; les décisions prises ; ce qui n'a pas été vérifié. Captures dans docs/captures-interface-v2/, avec des données de démonstration.

N'écris « fait » que pour ce que tu as vu à l'écran. Termine en m'affichant les deux premiers points du rapport et le nom de la branche.

Commence maintenant.
