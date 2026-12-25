# Rapport : interface v2 de Lokoto

Branche `feat/lokoto-interface-v2`, partie de `feat/lokoto-v1-design` (`e86732c`).

## 1. Prêt ou non

**Oui, prêt à être testé sur les données de démonstration.** Tous les écrans des maquettes sont refaits et vus à l'écran à 360, 768 et 1280 px. Les contrôles passent sans nouvel échec, le contraste est mesuré et le clavier vérifié. Trois limites : rien n'a été essayé sur un vrai téléphone, le temps de chargement sur réseau lent n'est pas mesuré, et quelques éléments des maquettes manquent parce que la donnée n'existe pas (section 3).

## 2. Ce que vous devez faire à la main

1. **Voir l'interface en local.** Depuis le dossier de la branche, avec une base locale (jamais la base Neon) :
   ```
   bun install
   bun run db:migrate
   bun run db:seed
   bun run dev
   ```
   Ouvrez `http://localhost:3000/demo` (Gérant : `gerant@demo.lokoto`, Employé : `employe@demo.lokoto`) et `http://localhost:3000/a/demo` pour la page publique.
2. **Relire la pull request** de `feat/lokoto-interface-v2`, puis la fusionner vous-même si elle vous convient. Je n'ai rien fusionné.
3. **Remplacer le logo provisoire.** Le « L » blanc sur carré vert est encore là. Un seul fichier à changer : `packages/ui/src/components/logo.tsx`, plus les icônes dans `apps/app/public/`.
4. **Essayer sur un vrai téléphone Android d'entrée de gamme**, en 3G lente : la page publique (`/a/demo`), une demande complète, puis un départ et un retour au comptoir sur tablette.
5. **Rester attentif aux dates de démonstration.** Elles sont calées autour du 28 décembre 2026 : une demande peut s'afficher « reçue dans 5 j ». C'est un effet des données, pas de l'écran.
6. **Les tâches de l'étape « fichiers privés » restent à faire** (voir `docs/rapport-design.md`, point 2) : espace de stockage privé et script de copie. Cette branche n'y touche pas.

## 3. Écarts avec les maquettes, et pourquoi

| Écran | Écart | Raison |
| --- | --- | --- |
| Contrats | Pas de numéro « CT-2026-… » | Le champ n'existe pas |
| Contrats | Le reste dû d'une demande peut dépasser le montant affiché | Le solde suit les lignes de facture, options comprises : c'est le même chiffre que la fiche |
| Accueil, en-tête | « Nouvelle réservation » en noir, pas en vert | Le prompt : la carte forte prime sur le bouton vert |
| Clients | Pas de tuile « Selfie » | La donnée n'existe pas |
| Clients | Pas de total « dépensés » | Des montants en plusieurs devises ne s'additionnent pas sans conversion (`docs/currency.md`) |
| Finance | Pas de « Jours loués » par véhicule | Absent du résultat par véhicule |
| Finance | « À encaisser » ouvre un menu des contrats, pas la liste filtrée | La liste des contrats n'a pas de filtre « non soldé » |
| Page publique | Les deux lieux (départ et retour) sont deux questions | L'API distingue le lieu de départ et le lieu de retour ; la maquette n'en montre qu'un |
| Page publique | Pas de quartier sous « À l'agence » pour la démo | L'agence de démo n'a pas de quartier renseigné ; il s'affiche s'il existe |
| Planning, disponibilité | Phrase générale sous le titre | Pas de résumé simple sans nouvelle lecture |
| Paramètres | Système actuel conservé | Pas de maquette |
| Sombre | Voiture noire éclaircie | Sinon invisible sur un panneau sombre |

## 4. Décisions prises sans vous

Celles que vous pourriez contester d'abord :

- **Fiches en pages entières** pour les contrats, les véhicules et les clients (`/rental-contracts/[id]`, `/vehicles/[id]`, `/contacts/[id]`). Les anciens volets sont supprimés ; un ancien lien `?record=` redirige vers la page. Pour revenir en arrière : `PAGE_PATH` dans `record-stack.ts` et les commits `2502abe`, `ba2b507` et `e372411`.
- **Actions groupées sur les clients retirées** (enrichir ou supprimer en lot) avec l'ancien tableau. La suppression reste dans le menu du dossier.
- **Anciens blocs de l'accueil retirés** (contrats actifs, tâches, tendances, bascule Moi/Équipe). Les indicateurs détaillés sont rangés sous « Analyses » dans la finance.
- **Pièce « qui bloque »** : une pièce d'identité ou un permis manquant pour un client qui a une réservation. C'est une aide à l'écran : l'API n'impose toujours aucune pièce au départ.
- **« Refuser » une demande** ouvre la fenêtre d'annulation existante, motif obligatoire. **« Clore le litige »** (Gérant) ouvre la section Litige existante.
- **« À partir de »** sur la page publique : le plus petit tarif journalier des véhicules affichés, dans la devise la plus fréquente du catalogue.
- **Sur téléphone, la page publique montre 3 véhicules puis « Voir les N autres »**, comme la maquette.
- **Contour de focus corrigé partout.** En Tailwind 4, `outline-none` annulait le contour de 2 px : le focus était presque invisible dans toute l'application. Remplacé par `outline-hidden` et `focus-visible:outline-solid`. Commit `aa84693`.
- **Nouveau jeton `--destructive-text`** (#ff8a80 en sombre) : le rouge plein ne donnait que 2,49 de contraste sur une carte sombre. Ajouté dans `docs/design.md`.
- **Coût de l'agent dans les paramètres** : chargé seulement pour le Gérant. Avant, la page déclenchait une erreur côté Employé ; la vérification de l'API ne change pas.
- **Barre latérale à 112 px** de 768 à 1279 px, au lieu de 80, pour que « Disponibilité » tienne sur une ligne.
- **Onglets des fiches sur deux lignes** à partir de 768 px, au lieu d'être coupés. Sur téléphone, ils défilent.

Lectures ajoutées à l'API, toutes filtrées par agence :

- `contacts.situations` et `invoices.balances`, chacune avec son test d'isolation ;
- des champs en plus dans des lectures existantes : catégorie, couleur et photos du véhicule, liste des impayés ;
- la page publique renvoie le type, la catégorie et la couleur du véhicule pour choisir le dessin. Le test « returns public fields and nothing else » est mis à jour et reste une liste exacte : la plaque et le numéro de série restent cachés.

Aucune table, aucune migration, aucune règle de gestion modifiée.

## 5. Contrôles

| | Avant (`e86732c`) | Après |
| --- | --- | --- |
| check-types | 13/13 | 13/13 |
| lint | 9/9 | 9/9 |
| tests (9 paquets) | 949, 0 échec | 954, 0 échec |
| tests app | | 138, 0 échec (dont la grille de 8) |
| tests API | | 443, 0 échec |

Vu à l'écran, avec Chrome sans interface sur les données de démonstration :

- **Écrans de l'application** (accueil, contrats, deux fiches contrat, planning, disponibilité, flotte, fiche véhicule, clients, dossier, factures, finance, paramètres) :
  - à 360, 768 et 1280 px ;
  - en Gérant clair et en Employé sombre.
- **Page publique** (accueil, fiche véhicule, demande) à 360, 768 et 1280 px. Elle reste claire quand le téléphone est en sombre.
- **Débordement horizontal :** aucun. Seuls défilent sur le côté :
  - la grille du planning (permis) ;
  - les bandes de puces (onglets de contrats, types de véhicules, menu des paramètres, onglets des fiches sur téléphone), voulu.
- **Cas limites :**
  - 60 véhicules : l'accueil montre d'abord ceux qui ont un événement, puis « Voir la flotte » ;
  - nom de client de 40 caractères : coupé proprement, sans débordement ;
  - agence sans ville ni logo : « Votre voiture vous attend » et initiales.

  Les données ajoutées pour ces essais sont retirées.
- **Montant de 125 000 000 FCFA :** reste dans sa carte en finance.
- **Contrastes mesurés** sur les jetons, en clair et en sombre :
  - texte : 4,5 au moins partout ;
  - contours de champ : 3,22 au moins ;
  - pastilles d'état : 6,29 au moins.
- **Clavier seul :**
  - ordre du focus et contour visible sur la connexion, la liste des contrats (lien « Aller au contenu » en premier), l'accueil public et le formulaire de demande en entier ;
  - les parcours de départ et de retour s'ouvrent et affichent leurs étapes.
- **Erreurs console :** aucune sur ces écrans après correction.

## 6. Ce qui n'a pas été vérifié

- Un vrai téléphone, le toucher et le zoom à 200 %.
- Le temps de chargement sur réseau mobile lent (objectif : 3 s). La page publique dessine tout en SVG, sans image à télécharger, mais rien n'est mesuré.
- Un départ ou un retour enregistré de bout en bout au clavier : l'outil de capture ne remplit pas de formulaire. Seuls l'ouverture des parcours et l'ordre du focus sont vérifiés.
- L'état « aucun véhicule » d'une agence vide : pas d'agence vide dans la démo.
- L'ouverture du repli « Analyses » en finance.
- Le Gérant en sombre et l'Employé en clair sur chaque écran : chaque écran est vu dans une seule des deux combinaisons (Gérant clair, Employé sombre).

## 7. Captures

`docs/captures-interface-v2/` : 39 captures, données de démonstration uniquement. Elles couvrent l'accueil, les contrats, la fiche contrat, la flotte, les clients, la finance et le planning à 360, 768 et 1280 px, plus le sombre, l'Employé, la connexion, la page publique, la demande, et les parcours de départ et de retour.
