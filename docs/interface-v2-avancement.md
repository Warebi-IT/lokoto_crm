# Avancement : interface v2

Branche `feat/lokoto-interface-v2`, partie de `feat/lokoto-v1-design` (`e86732c`).
Dossier de travail : `C:\Users\mouss\lokoto_design` (ne pas toucher au dossier principal).
Maquettes : `docs/maquettes/` (images, ecrans, vehicules). Brief complet : `docs/maquettes/PROMPT.md`.

## Contrôles de départ (e86732c)

- check-types 13/13, lint 9/9, test 9/9 (949 tests, 0 échec). Aucun échec préexistant.

## Outils

- Base locale `postgresql://postgres@localhost:55439/lokoto_dev` (démo, agence `demo`),
  tests sur `lokoto_test` (`export BDD_URL=...lokoto_test`).
- Serveurs démo : API `PORT=3101 API_URL=http://127.0.0.1:3101 APP_URL=http://127.0.0.1:3100`,
  app `next dev -p 3100 -H 127.0.0.1` depuis apps/app.
- Sessions : scratchpad `cookie-gerant.txt`, `cookie-employe.txt`.
- Captures : `node scratchpad/shot.mjs jobs.json` (Chrome headless, CDP).

## Étapes

- [x] 0 design.md Système
- [x] 1 Corrections (vu à l’écran : fiches à 360, hydratation accueil/contrats/flotte/paramètres/planning/finance, métadonnées /a)
- [x] 2 Fondations et accueil (vu à 360, 768, 1280, clair et sombre, Gérant et Employé)
- [x] 3 Contrats : liste et fiche page entière (vues à 360, 768, 1280 ; liste aussi en sombre et en Employé). Parcours départ et retour : style hérité, capture à faire à l’étape 7.
- [ ] 4 Flotte et clients
- [ ] 5 Finance et autres écrans
- [ ] 6 Page publique
- [ ] 7 Contrôle et rapport

## Décisions

- Hydratation : `HydrateClient` attend `workspace.get` et hydrate le cache tout de suite côté serveur (`server-hydration-boundary.tsx`) ; barre latérale, fiche et recherche rapide enveloppées ; requêtes `rentalContracts.pending` et `vehicles.expiring` préchargées.
- Métadonnées de la page publique en `"use cache"` (quelques minutes).
- Suppression d’un document : erreur 503 « Le document est conservé » si une copie résiste ; la copie privée déjà effacée n’est pas restaurée.
- Bandeau de chiffres des fiches : `--panel` au lieu du vert (une seule carte forte par écran).
- Tests API : une fois 2 échecs passagers en exécution parallèle, puis 0 sur deux relances.

- Bouton « Nouvelle réservation » de l’en-tête en `ink` (noir) et non vert : la carte forte prime, comme le demande le prompt (la maquette le montre vert).
- Titre de la carte forte « {client} veut louer {véhicule} », sans article : le genre du modèle n’est pas connu.
- Les anciens blocs de l’accueil (contrats actifs, tâches en retard, tendances, indicateurs détaillés avec choix de période, bascule Moi/Équipe) sont retirés de l’accueil. Les indicateurs détaillés (`kpi-section.tsx`) seront rangés sous « Analyses » dans la finance à l’étape 5.
- API : `rentalContracts.list` et `planning` renvoient en plus la catégorie, la couleur, l’état et les photos du véhicule ; `vehicles.expiring` renvoie le nom, la plaque et ces mêmes champs. Lectures existantes, déjà filtrées par agence ; aucune nouvelle route.
- Barre latérale : 112 px de 768 à 1279 px (au lieu de 80) pour que « Disponibilité » tienne sans coupure.
- Avatar : tons `muted`, `ink`, `soft`, `primary` ajoutés à `AvatarFallback`.

- Fiche contrat : page `/[slug]/rental-contracts/[id]`. `useOpenRecord` y mène pour les contrats ; un ancien lien `?record=rentalContract:…` est redirigé vers la page. L’ancien panneau latéral du contrat est supprimé ; ses sections (vue d’ensemble, paiements, états des lieux, facture, conducteurs, incidents, agent) restent sous « Détails du contrat ».
- « Refuser » une demande ouvre la fenêtre d’annulation existante (motif obligatoire) : pas de nouvelle règle.
- « Clore le litige » (Gérant) ouvre la section Litige existante, où se saisit le montant final.
- API : nouvelle lecture `invoices.balances` (reste dû par contrat, même calcul que `forContract`), avec test d’isolation dans `isolation-links.spec.ts`.
- Test `agent-session.spec.ts` : le contrôle « onglet Agent gardé monté » vise maintenant la page contrat (le panneau n’existe plus) ; une assertion ajoutée vérifie `data-[state=inactive]:hidden` sur la page.
- Bandeau « N demandes à traiter » de la liste retiré : l’onglet « À traiter » le remplace.
- Titres de section des fiches : 16 px en 600, sans majuscules espacées ni point vert (`SECTION_TITLE`).
- `DataTable` : options `compactFilters` (« Plus de filtres ») et `selectionMode="toggle"` (« Sélectionner »).

## Écarts avec les maquettes

- Contrats : pas de numéro de contrat (« CT-2026-… ») : le champ n’existe pas.
- Contrats : le « Reste » d’un contrat à traiter peut dépasser le montant affiché (le solde suit les lignes de facture, options comprises) ; c’est le même chiffre que la fiche.

- Accueil : la date de réception d’une demande de démonstration est dans le futur (données de démo calées sur le 28 décembre), d’où « reçue dans 5 j ».
- Accueil, sombre : une voiture noire se voit mal sur une carte sombre.

## Étape 4 : flotte et clients (faite, commits ba2b507 et e372411)

Vu à l'écran : flotte 1280, 768, 360 ; fiche véhicule 1280, 360 et 768 sombre en Employé ; clients 1280, 360, dossier 360 et 768 sombre en Employé.

Décisions :
- Fiche véhicule en page entière (/vehicles/[id]), même construction que le contrat. Le volet véhicule est supprimé ; les anciens liens ?record= redirigent.
- Clients : /contacts montre la liste et, à partir de 1024 px, le dossier du premier client ; /contacts/[id] montre le dossier choisi (sous 1024 px, seul, avec un retour). Tous les enregistrements sont désormais des pages : l'hôte des volets ne fait plus que rediriger.
- Les actions groupées sur les clients (enrichir, supprimer en lot) disparaissent avec le tableau ; la suppression reste dans le menu du dossier.
- Pièces demandées : pièce d'identité, permis, justificatif de domicile (la règle « dossier complet » existante). Une pièce « bloque » un départ quand le client a une réservation ou une demande et qu'il manque la pièce d'identité ou le permis : l'API n'impose aucune pièce au départ, le bouton vert est une aide, pas une règle.
- Tuile « Selfie » de la maquette retirée : la donnée n'existe pas. Statistique « dépensés » retirée : les montants de plusieurs devises ne s'additionnent pas sans conversion (docs/currency.md).
- Nouvelles lectures API : contacts.situations (isolation testée), compteur de vérification dans facetCounts des clients, champs d'image du véhicule dans les contrats d'un client, marketCategory et color dans la liste des véhicules.
- Le formulaire de réservation lit ?client= et ?vehicule= pour se préremplir depuis un dossier ou une fiche.
- Grille des propriétés en requête de conteneur : deux colonnes seulement si le bloc fait 576 px, sinon les dates étaient coupées.
- Flotte : « sur place » = véhicules qui ne sont ni loués ni volés selon leur état ; les contrats actifs de la démo ne passent pas le véhicule en RENTED, donc la phrase dit « 12 sur place ».
- Avatar : tailles xl (48) et hero (80) ajoutées dans packages/ui.

## Étape 5a : finance (faite)

Vu à l'écran : 1280 et 360 en clair, 768 en sombre, Employé (refus), et un essai à 125 000 000 FCFA (un paiement de démo gonflé puis remis à sa valeur) à 1280 et 360 : aucun montant ne sort de sa carte.

Décisions :
- « Ce qu'il vous reste » = résultat net de la période (byPeriod), « Encaissé » = paiements hors cautions. La cascade a cinq lignes : encaissé, entretien-assurances-taxes, autres charges et incidents, crédits et leasings, reste.
- « À encaisser » reprend le calcul existant des impayés (contrats terminés non soldés, dashboard.kpis). La lecture renvoie désormais aussi la liste (20 au plus) ; le bouton ouvre un menu vers chaque contrat, car la liste des contrats n'a pas de filtre « non soldé ».
- « Jours loués » de la maquette retiré : la donnée n'est pas dans le résultat par véhicule.
- Indicateurs de la période, chiffre d'affaires depuis le début, financement, graphiques, classements et tableau détaillé passent sous « Analyses », replié. L'ouverture du repli n'a pas été vue à l'écran (l'outil de capture ne clique pas).
- Sélecteur de période en groupe segmenté (variante segmented du ToggleGroup, 40 px), libellés « Ce mois » et « Choisir ».
- En-tête de page : titre et actions côte à côte seulement à partir de 1024 px ; avant, les actions passent dessous (sinon le titre s'écrivait une lettre par ligne).
- Liste des contrats : la colonne Période se cache sous 1024 px ; le reste dû s'affiche dans la devise du total, au taux enregistré sur le contrat (avant : 10,66 € sous un total en FCFA).

## Étape 5b : autres écrans (faite, commits 7c7b0de et suivant)

Vu à l'écran : planning 1280 clair, 768 sombre en Employé, 360 (liste du jour) ; disponibilité 1280 et 360 ; factures 1280 et 360 (vide) ; connexion 1280 et 360 ; paramètres 1280.

Décisions :
- Planning : dessin du véhicule dans la première colonne (256 px), lignes de 64 px, barres de 40 px arrondies ; sélecteur semaine/mois en groupe segmenté. Erreur d'hydratation corrigée (indicateur de chargement affiché seulement après l'hydratation). Sur téléphone, chaque carte du jour porte le dessin.
- Véhicule noir éclairci en mode sombre (sinon invisible sur le panneau sombre).
- État vide commun VehicleEmpty (packages/ui) : silhouette, une phrase, une action. Posé sur contrats (Nouvelle réservation), flotte (Ajouter un véhicule, seulement avec le droit d'écrire), factures (Voir les contrats) et disponibilité. Quand une recherche ou un filtre est actif, une phrase seule.
- Factures : la phrase sous le titre vient des données (« N factures, dont X en attente de paiement »).
- Connexion : panneau vert avec le cercle décoratif et un SUV dessiné.
- Paramètres : pas de maquette ; laissés dans le système actuel (une colonne, un bouton par groupe).
- Phrases générales restantes sous les titres du planning et de la disponibilité : laissées, faute de donnée simple à résumer sans nouvel appel.

## Étape 6 : page publique (faite)

Vu à l'écran : accueil 1280, 768 et 360 (avec et sans dates) ; fiche véhicule 1280 et 360 ; demande 1280 et 360. Thème sombre demandé : la page reste claire. Aucun débordement horizontal.

Décisions :
- Accueil : décor SVG dans la page (AgencyScenery, packages/ui) à gauche avec « Votre voiture à {ville} » ou « Votre voiture vous attend » ; carte forte « Quand partez-vous ? » à droite. Sur téléphone, l'un sous l'autre.
- « À partir de » : plus petit tarif journalier des véhicules affichés (donc louables), dans la devise la plus fréquente du catalogue. Absent s'il n'y en a aucun.
- Sur téléphone, 3 véhicules puis « Voir les N autres », comme la maquette 10 ; tablette et ordinateur montrent tout.
- La lecture publique renvoie désormais type, marketCategory et color (pour choisir le dessin). Test « returns public fields and nothing else » mis à jour : la liste reste exacte.
- Demande : le véhicule et les dates en haut, puis heures, « Où récupérer la voiture ? » et « Où la rendre ? » en deux grands choix (composant ChoiceCards, packages/ui), chauffeur, coordonnées, message, consentement jamais coché d'avance, total fixé en bas sur téléphone. Le supplément aéroport vient des réglages de l'agence ; si la devise du véhicule n'est pas le FCFA et qu'un supplément existe, seul le choix « À l'agence » est proposé (règle existante).
- Récapitulatif : colonne de droite à partir de 1024 px ; sur téléphone il est remplacé par la barre fixe (total, caution, bouton).
- Champs de date : option « short » (« 28 déc. » pour l'année en cours) sur la page publique ; texte des sélecteurs en --foreground (il devenait blanc sur la carte verte).
- Avertissement generateMetadata corrigé par le marqueur dynamique recommandé par Next (await connection() dans le Suspense).
- Initiales de l'agence : la ponctuation est ignorée (« D( » devenait l'initiale).
