# Rapport : interface v2 de Lokoto, avec les finitions

Branche `fix/lokoto-interface-v2-finitions`. Elle part de `feat/lokoto-interface-v2`, dans laquelle j'ai fusionné `origin/feat/lokoto-v1-design` (`c17624a`) sans conflit.

## 1. Prêt ou non

**Oui, prêt à être testé en local sur la démonstration.** Les dix points des finitions sont faits et vus à l'écran, sauf deux limites :

- la connexion Google réelle suivie de `demo:access` n'a pas été essayée : je l'ai vérifiée avec un compte Google simulé en base ;
- rien n'a été essayé sur un vrai téléphone.

Les contrôles passent : types, lint et les 806 tests.

## 2. Ce que vous devez faire à la main

1. **Créer la démo sur une base locale vide.** Ce sont les commandes que j'ai lancées, depuis une base vide, dans le dossier de la branche. Mettez `BDD_URL` sur votre Postgres local, jamais sur Neon :
   ```
   bun install
   psql -h localhost -U postgres -c "create database lokoto_demo"
   BDD_URL="postgresql://postgres@localhost:5432/lokoto_demo" bun run db:deploy
   BDD_URL="postgresql://postgres@localhost:5432/lokoto_demo" bun run db:seed
   ```
   Le seed peut être relancé : il remet la démo au jour du lancement et ne touche à aucune autre agence. Il refuse de tourner si `NODE_ENV=production`.
2. **Lancer l'application** avec la même `BDD_URL`. Je l'ai lancée en deux commandes, l'API (`cd apps/api && bun src/main.ts`) et l'application (`cd apps/app && bunx next dev`). Je n'ai pas essayé `bun run dev` en une seule commande.
3. **Vous connecter une fois avec Google** sur `http://localhost:3000` : le compte doit être autorisé par `ALLOWED_SIGN_IN`.
4. **Vous donner un rôle dans la démo :**
   ```
   BDD_URL="postgresql://postgres@localhost:5432/lokoto_demo" bun run demo:access votre.email@gmail.com gerant
   ```
   Mettez `employe` à la place de `gerant` pour voir l'écran de l'Employé. Rechargez ensuite `http://localhost:3000/demo`. Le script refuse une base qui n'est pas sur `localhost` ou `127.0.0.1`, et un compte qui appartient déjà à une autre agence.
5. **Ouvrir la page publique** : `http://localhost:3000/a/demo`.
6. **Relire la pull request** de `fix/lokoto-interface-v2-finitions` et la fusionner vous-même si elle vous convient. Je n'ai rien fusionné.
7. **Remplacer le logo provisoire** : `packages/ui/src/components/logo.tsx` et les icônes de `apps/app/public/`.
8. **Essayer sur un vrai téléphone Android** en 3G : une demande complète sur `/a/demo`.
9. **L'espace de stockage privé et le script de copie** restent à faire (`docs/rapport-design.md`, point 2).

## 3. Les finitions, point par point

| Point | État | Ce qui a été vu |
| --- | --- | --- |
| 1. FCFA seulement | Fait | Plus de choix de devise à l'écran. L'API refuse toute autre devise que XOF à la création et à la modification. Un ancien montant dans une autre devise est converti à l'affichage, le même dans la liste, la fiche et la finance. 7 tests dans `currency-fcfa-only.spec.ts` |
| 2. Démonstration | Fait | « Dakar Auto Location (démo) », adresse `demo`, Mermoz, Dakar, téléphone, horaires, page publique active. 12 véhicules avec un type précis, 14 clients, 14 contrats datés par rapport au jour du lancement : une demande, un départ et un retour aujourd'hui, un retard. Montants ronds en FCFA, textes en français. Relancé deux fois sans erreur. Refus vérifié quand l'adresse `demo` appartient à une autre agence |
| 3. `demo:access` | Fait, avec une limite | 7 cas essayés : les deux rôles, et les refus prévus (base qui n'est pas locale, `NODE_ENV=production`, compte sans connexion Google, compte d'une autre agence). Le compte Google était simulé en base. Aucune connexion par mot de passe ni route de secours ajoutée |
| 4. Véhicules sur place | Fait | Un seul calcul, `vehicles.presence` côté API, pour l'accueil et la flotte. Loué, en entretien, hors service et volé sont comptés à part : « 6 véhicules sur place, 4 chez des clients, 1 en entretien, 1 hors service ». 2 tests |
| 5. Dossier client | Fait | Pièces demandées : identité et permis. Le justificatif de domicile est « Facultatif » et ne compte pas comme manquant. Un client vérifié sans photo affiche « Numéro vérifié, photo absente ». 3 tests |
| 6. Ordre des clients | Fait | Retards, puis départs et retours du jour, demandes, locations en cours, réservations, puis les autres par nom. 2 tests |
| 7. Type de voiture | Fait | Citadine, berline, SUV, pick-up, avec les dessins, obligatoire pour une voiture. Une voiture sans type affiche « Type à préciser » sur sa fiche. 1 test |
| 8. Le parc | Fait | Vu à 360, 768 et 1280 px avec « Mercedes-Benz Sprinter » : deux lignes, ou coupé proprement par « … » à 360. Dates courtes (« 29 déc. ») jamais coupées |
| 9. Parcours de bout en bout | Fait | Dans Chrome, sur la base locale, en Employé : départ (signature, kilométrage), retour avec un dégât (le contrat passe en litige, règle existante), demande en ligne à 360 px avec aéroport et numéro de vol. Agence sans véhicule : accueil, flotte, planning et page publique s'affichent sans erreur |
| 9. Vitesse de la page publique | Fait sur 4G lente | Version de production, 360 px, processeur ralenti 4 fois. 4G lente (150 ms, 1,6 Mbit/s) : contenu principal en 1,5 à 2,2 s, objectif tenu. 3G lente (400 ms, 400 kbit/s) : environ 4,7 s. Aucun saut de mise en page. Environ 448 ko transférés |
| 10. Contrôles et captures | Fait | Voir sections 6 et 8 |

Corrigé en chemin, avec un test quand c'est de la logique :

- **Fiche client :** chaque location s'affichait deux fois. L'API crée une ligne « conducteur principal » à chaque contrat, et la fiche la comptait en plus du contrat lui-même. La lecture retire le doublon ; un test le vérifie.
- **Pastilles coupées :** « Numéro vérifié, photo absente » et « Nouveau » (dégât au retour) passent à la ligne au lieu d'être coupées, grâce à une option `wrap` de `StatusIndicator` dans `packages/ui`.
- **Page publique :** le catalogue est préchargé côté serveur. Sur 4G lente, le contenu principal arrivait en 4,6 s, il arrive maintenant en 2 s environ.
- **Parcours de retour :** l'étape des dégâts dit ce qui la bloque (description manquante).

## 4. Écarts avec les maquettes, et pourquoi

| Écran | Écart | Raison |
| --- | --- | --- |
| Contrats | Pas de numéro « CT-2026-… » | Le champ n'existe pas |
| Contrats | Le reste dû d'une demande peut dépasser le montant affiché | Le solde suit les lignes de facture, options comprises : c'est le même chiffre que la fiche |
| Accueil, en-tête | « Nouvelle réservation » en noir, pas en vert | Le prompt : la carte forte prime sur le bouton vert |
| Clients | Pas de tuile « Selfie » | La donnée n'existe pas |
| Clients | Pas de total « dépensés » | Pas de lecture de ce total dans l'API |
| Finance | Pas de « Jours loués » par véhicule | Absent du résultat par véhicule |
| Finance | « À encaisser » ouvre un menu des contrats, pas la liste filtrée | La liste des contrats n'a pas de filtre « non soldé » |
| Page publique | Les deux lieux (départ et retour) sont deux questions | L'API distingue le lieu de départ et le lieu de retour ; la maquette n'en montre qu'un |
| Planning, disponibilité | Phrase générale sous le titre | Pas de résumé simple sans nouvelle lecture |
| Paramètres | Système actuel conservé | Pas de maquette |
| Sombre | Voiture noire éclaircie | Sinon invisible sur un panneau sombre |

## 5. Décisions prises sans vous

Pour les finitions, celles que vous pourriez contester d'abord :

- **Anciens montants convertis à l'affichage**, au taux figé sur la ligne s'il existe, sinon au taux du jour. Les colonnes de devise restent. Un ancien contrat dans une autre devise ne peut plus être retarifé ; une ancienne catégorie doit recevoir ses trois montants en FCFA à la modification ; un ancien véhicule passe en FCFA quand on change son tarif. Pour revenir en arrière : commit `d6474ec`.
- **La démo est reconnue par une marque dans ses réglages** (`seed: lokoto-demo`) et par son nom. Si l'adresse `demo` appartient à une autre agence, le seed s'arrête sans rien modifier. Relancer le seed remet les contrats de démonstration au jour du lancement.
- **`demo:access` donne le rôle Gérant par défaut** et refuse un compte déjà membre d'une autre agence, pour ne jamais déplacer un vrai compte.
- **Ordre de priorité de la présence** : volé, puis loué (contrat en cours ou état), entretien, hors service, et enfin sur place.
- **Ordre des clients calculé en mémoire** pour la pagination. C'est suffisant pour quelques milliers de clients par agence ; au-delà, il faudra une lecture SQL dédiée.
- **Citadine et berline partagent le même dessin** : il n'y a que 7 silhouettes.
- **Le parc passe à 3 colonnes sur téléphone**, et les dates y sont courtes (« 28 déc. ») comme demandé, au lieu du JJ/MM/AAAA de `docs/design.md`.
- **Le dégât au retour s'appelle « Nouveau »** dans la colonne Écart, plus court que « Nouveau dommage ».
- **Le test `currency-totals` ne supprime plus que sa propre ligne de réglages** au lieu de modifier toutes les lignes. Il ne vérifie rien de moins.

Pour l'interface v2, celles que vous pourriez contester d'abord :

- **Fiches en pages entières** pour les contrats, les véhicules et les clients (`/rental-contracts/[id]`, `/vehicles/[id]`, `/contacts/[id]`). Les anciens volets sont supprimés ; un ancien lien `?record=` redirige vers la page. Pour revenir en arrière : `PAGE_PATH` dans `record-stack.ts` et les commits `2502abe`, `ba2b507` et `e372411`.
- **Actions groupées sur les clients retirées** (enrichir ou supprimer en lot) avec l'ancien tableau. La suppression reste dans le menu du dossier.
- **Anciens blocs de l'accueil retirés** (contrats actifs, tâches, tendances, bascule Moi/Équipe). Les indicateurs détaillés sont rangés sous « Analyses » dans la finance.
- **Pièce « qui bloque »** : une pièce d'identité ou un permis manquant pour un client qui a une réservation. C'est une aide à l'écran : l'API n'impose toujours aucune pièce au départ.
- **« Refuser » une demande** ouvre la fenêtre d'annulation existante, motif obligatoire. **« Clore le litige »** (Gérant) ouvre la section Litige existante.
- **« À partir de »** sur la page publique : le plus petit tarif journalier des véhicules affichés, en FCFA.
- **Sur téléphone, la page publique montre 3 véhicules puis « Voir les N autres »**, comme la maquette.
- **Contour de focus corrigé partout.** En Tailwind 4, `outline-none` annulait le contour de 2 px : le focus était presque invisible dans toute l'application. Remplacé par `outline-hidden` et `focus-visible:outline-solid`. Commit `aa84693`.
- **Nouveau jeton `--destructive-text`** (#ff8a80 en sombre) : le rouge plein ne donnait que 2,49 de contraste sur une carte sombre. Ajouté dans `docs/design.md`.
- **Coût de l'agent dans les paramètres** : chargé seulement pour le Gérant. Avant, la page déclenchait une erreur côté Employé ; la vérification de l'API ne change pas.
- **Barre latérale à 112 px** de 768 à 1279 px, au lieu de 80, pour que « Disponibilité » tienne sur une ligne.
- **Onglets des fiches sur deux lignes** à partir de 768 px, au lieu d'être coupés. Sur téléphone, ils défilent.

Lectures ajoutées à l'API, toutes filtrées par agence :

- `vehicles.presence` (finitions), avec son test ;
- `contacts.situations` et `invoices.balances`, chacune avec son test d'isolation ;
- des champs en plus dans des lectures existantes : catégorie, couleur et photos du véhicule, liste des impayés ;
- la page publique renvoie le type, la catégorie et la couleur du véhicule pour choisir le dessin. Le test « returns public fields and nothing else » est mis à jour et reste une liste exacte : la plaque et le numéro de série restent cachés.

Aucune table, aucune migration, aucune règle de gestion modifiée.

## 6. Contrôles

| | Avant les finitions (`bb65a4c`) | Après |
| --- | --- | --- |
| check-types | 13/13 | 13/13 |
| lint | 9/9 (avertissements déjà présents) | 9/9 (mêmes avertissements) |
| tests (9 paquets) | 9/9 | 9/9 |
| tests API | | 456, 0 échec |
| tests app | | 141, 0 échec (dont la grille de 8) |
| tests agent | | 209, 0 échec |

**Test fragile, déjà présent avant mon travail.** Le test de l'agent « keeps one row… » partage la base de test avec les autres paquets. Lancé en même temps qu'eux, il a échoué une fois sur deux pendant mes essais ; seul, il passe à chaque fois. Je ne l'ai pas modifié.

Vu à l'écran, dans Chrome sans interface, sur la démo recréée depuis une base vide :

- **En Gérant, en clair :** accueil, contrats, fiche contrat, flotte, formulaire véhicule, fiche véhicule, clients, dossier client, client suspendu, finance, planning, disponibilité, factures, page publique.
- **Aussi :** l'Employé en sombre sur l'accueil, l'Employé sur la finance (refusé), la fiche contrat en sombre.
- **Débordement horizontal :** aucun sur la page. Seuls défilent sur le côté la grille du planning et les bandes d'onglets ou de puces, ce qui est voulu.
- **Erreurs console :** aucune sur ces écrans après la correction du doublon de la fiche client.

Défauts vus, déjà là avant les finitions, non corrigés :

- **Détails du contrat :** le mode de caution s'affiche brut (« MOBILE_MONEY ») et le prix par jour est coupé (« 50 00… ») dans la colonne étroite.
- **Accueil :** la démo n'a pas de facture, donc l'accueil affiche « Facturé 0 FCFA » et « Reste à encaisser 0 FCFA ».
- **Parcours de retour :** l'étape « Dégâts » reste « à faire » quand on la passe sans dégât.
- **Catalogue public :** le sous-titre des cartes montre le nom de la catégorie de l'agence, pas le type de véhicule.

## 7. Ce qui n'a pas été vérifié

- **Connexion Google :** une vraie connexion suivie de `demo:access`.
- **Démarrage :** `bun run dev` en une seule commande, et `bun run db:migrate` (j'ai utilisé `db:deploy`, qui applique les migrations existantes sans en créer).
- **Vrai téléphone :** le toucher, le zoom à 200 %, la 3G réelle.
- **Objectif de 3 s :** tenu sur 4G lente, pas sur 3G lente (environ 4,7 s).
- **Sombre et rôles :** le Gérant en sombre et l'Employé en clair sur chaque écran.

## 8. Captures

`docs/captures-interface-v2/` : 64 captures, données de démonstration uniquement, refaites sur la nouvelle démo.

- Écrans 01 à 13 : à 360, 768 et 1280 px selon l'écran.
- 17 et 18 : dossier client et client suspendu.
- 19 : formulaire véhicule avec le type de voiture.
- 20 : le parc avec « Mercedes-Benz Sprinter » aux trois largeurs.
- 21 : les parcours de départ, de retour, de demande en ligne, et l'agence sans véhicule.
