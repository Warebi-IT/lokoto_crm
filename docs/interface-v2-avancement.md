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
