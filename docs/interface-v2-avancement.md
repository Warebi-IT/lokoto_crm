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
- [ ] 3 Contrats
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

## Écarts avec les maquettes

- Accueil : la date de réception d’une demande de démonstration est dans le futur (données de démo calées sur le 28 décembre), d’où « reçue dans 5 j ».
- Accueil, sombre : une voiture noire se voit mal sur une carte sombre.
