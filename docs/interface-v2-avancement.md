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
- [ ] 2 Accueil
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

## Écarts avec les maquettes
