# Fusion du design avec les lots V1

Branche `feat/lokoto-v1-design`, créée depuis `feat/lokoto-v1-lot8` le 25 décembre 2026.
Elle réunit le lot 8 (journal d'audit, archivage, pièces d'identité, recette) et la
branche `feat/lokoto-design` jusqu'au commit `34caa63`.

## Ce qui a été fusionné

Les dix commits de `feat/lokoto-design` absents du lot 8 :

| Commit | Contenu |
| --- | --- |
| `7ee2b9b` | Règles de design et journal d'avancement |
| `aac11b8` | Stockage privé des fichiers clients, servi par une route authentifiée |
| `390d882` | Fondations du design Lokoto |
| `0fa5ba1` | Marque, navigation et connexion |
| `d3fa44c` | Accueil comptoir, contrats en cartes, départ et retour guidés |
| `99edf76` | Planning, flotte, clients et paramètres |
| `8571f26` | Page publique de l'agence pour téléphones et réseaux lents |
| `2f60812` | Correction du rendu en production |
| `eca49f5` | Rapport de design |
| `34caa63` | Finances par période, disponibilités, photos et échéances de la fiche véhicule |

Avant de fusionner, la session design a commité et poussé son travail en cours :
rien n'a été repris d'un dossier non commité.

## Conflits et décisions

Six fichiers en conflit. Une seule décision de fond : les fichiers privés.

### Fichiers privés : l'approche du design est gardée

Le lot 8 et le commit `aac11b8` réglaient le même besoin de deux façons.

| | Lot 8 | Design, gardé |
| --- | --- | --- |
| Fichiers couverts | Pièces d'identité | Pièces d'identité, photos d'incident, contrats signés, factures |
| Stockage | Même Blob que les photos publiques, en accès privé | Blob privé dédié (`BLOB_PRIVATE_READ_WRITE_TOKEN`) |
| Accès | Lien signé de 5 minutes, lié à la personne | Route `/api/files/*`, session obligatoire, 404 hors de l'agence active |
| Contrôle du fichier | Type déclaré par le navigateur | Type vérifié sur les premiers octets |
| Anciens fichiers | `identity:secure` | `files:migrate-private` |

Raisons : il couvre plus de fichiers (ce qui ferme l'issue #6 et l'écart CON-04), il
vérifie le contenu réel des fichiers, et une seule approche évite deux chemins à
maintenir.

Retiré du lot 8 : `contact-document-file.controller.ts`, `document-links.ts`,
`stored-documents.ts`, la procédure `contacts.documentLink` et la partie « fichiers »
de `identity:secure`, qui ne chiffre plus que les numéros.

Écart avec la demande du lot 8 (« URL de téléchargement à durée limitée ») : l'adresse
`/api/files/...` n'expire pas, mais elle ne sert à rien sans une session ouverte d'un
membre de l'agence. Une adresse qui fuit ne donne donc pas accès au fichier.

Gardé du lot 8 : chiffrement et masquage des numéros, affichage audité pour le Gérant,
anonymisation, consentement, journal d'audit, archivage, corbeille. L'anonymisation
supprime désormais les fichiers dans le stockage privé du design.

### Autres conflits

| Fichier | Résolution |
| --- | --- |
| `apps/api/package.json` | Les deux commandes gardées : `files:migrate-private` et `identity:secure` |
| `contacts.service.ts` | Envoi et lecture des pièces du design ; anonymisation du lot 8 adaptée |
| `contract-document.service.ts` | Import du déchiffrement du permis gardé pour le PDF |
| `client-identity.tsx` | Imports des deux côtés : alerte du design, confirmation d'anonymisation du lot 8 |
| `contact-documents.tsx` | Version du design, lien direct vers `/api/files/...` |
| `booking-form.tsx` | Formulaire en étapes du design, case de consentement du lot 8 ajoutée à l'étape « note », bouton d'envoi bloqué sans elle |

## Corrections faites après la fusion

- **Départ guidé et photos.** Le départ guidé du design n'envoyait aucune photo et
  affichait « photos pas encore prises en charge ». Avec le stockage configuré, le
  serveur du lot 8 refuse un départ sans 4 photos (`PHOTOS_MANQUANTES`) : le départ
  serait devenu impossible. L'étape « Véhicule » demande maintenant les 4 photos quand
  le stockage est configuré, et l'étape reste à faire tant qu'elles manquent.
- **Grille de 8 px.** Le test d'espacement ajouté par le design refusait les cellules
  du journal d'audit et de la corbeille (`px-3 py-2.5`). Elles suivent maintenant la
  convention des tableaux du design (`px-4 py-2`).
- **Documentation.** `docs/api.md`, `docs/setup.md` et `docs/lokoto-v1-ecarts.md`
  décrivent l'approche gardée.

## Base de données

Aucune migration modifiée. La migration du design `20261231000000_lokoto_private_files`
(colonnes facultatives `storagePath`, `pdfPath`, `contractDocumentPath`) passe après
les trois du lot 8.

## Vérifications

Sur une copie de la branche, Windows 11, Bun 1.3.12, Postgres 17 local migré :

| Vérification | Résultat |
| --- | --- |
| `bun run check-types` | Passe, 13 tâches sur 13 (sans cache) |
| `bun run test` | Passe, 9 tâches sur 9 : api 438, app 138, agent 209, telemetry 61, db 54, auth 32, env 17, soit 949 tests, 0 échec |
| Biome | Aucune erreur ; 7 avertissements `!important` dans `globals.css`, déjà présents sur les deux branches |

Les tests de recette T1 à T15 du lot 8 et les tests des fichiers privés du design
(`private-files.spec.ts`) passent ensemble. `identity-security.spec.ts` vérifie
maintenant la route `/api/files/contact-documents/:id` : refus pour une autre agence,
aucune adresse de stockage renvoyée.

## À regarder à l'écran

- Accueil comptoir, liste des contrats en cartes, planning, flotte, finances.
- Départ et retour guidés depuis un contrat confirmé.
- Fiche client : numéros masqués, bouton pour les voir (Gérant), « Anonymiser ».
- Paramètres → Journal d'audit et Paramètres → Corbeille, dans le nouveau design.
- Page publique `/a/{slug}` : demande en étapes avec la case de consentement.

## Reste à faire

- Configurer `BLOB_PRIVATE_READ_WRITE_TOKEN` pour stocker pièces, contrats et factures ;
  sans lui, l'envoi de pièces est refusé avec un message clair. Les photos de départ
  dépendent de l'autre stockage (`BLOB_READ_WRITE_TOKEN`) : sans lui, elles ne sont pas
  demandées.
- Lancer `bun run --filter=api files:migrate-private` sur une base qui a déjà des
  fichiers publics.

## Mise à jour du 26 décembre 2026

### Lenteur du site (`c17624a`)

| Cause | Correction | Mesure |
| --- | --- | --- |
| Le pool de connexions fermait une connexion inactive après 10 s ; la rouvrir vers Neon (Francfort) coûte environ 220 ms | Connexions gardées 5 minutes (`packages/db/src/client.ts`) | 23 ms au lieu de 232 ms après une pause |
| Chaque appel lisait deux fois l'appartenance à l'agence | Une seule lecture (`resolveRequestMembership`) | Un aller-retour de moins par appel |
| Le site tournait en mode développement, compilé à la première visite de chaque page | Site lancé en mode production (`bun run build` puis `bun run start`) | Page publique : 0,9 s avant, 0,1 s après |

En mode production, une modification de l'interface demande un nouveau `bun run build`.

### Interface v2

La branche a avancé, sans conflit, jusqu'à `fix/lokoto-interface-v2-finitions`
(`8fe3274`) : 30 commits de la session design, qui avait déjà intégré `c17624a`.
Ni migration, ni dépendance, ni variable d'environnement ; un script `demo:access`.
Les données de démonstration de Neon n'ont pas été rechargées : la nouvelle agence de
démonstration du script de remplissage n'y figure donc pas.

| Vérification | Résultat |
| --- | --- |
| `bun run check-types` | Passe, 13 tâches sur 13 (sans cache) |
| `bun run test` | Passe : api 456, app 141, agent 209, telemetry 61, db 54, auth 32, env 17, soit 970 tests, 0 échec |
| Construction de production | Passe |

### Corrections de sécurité (`e0a5b3b`)

Branche `fix/lokoto-securite` (`0e1ba1e`), fusionnée par `e0a5b3b` après l'inscription
libre de la session design (`b4a1902`). La branche est poussée sur `origin` ; son
dernier commit est `4a1781a`. Elle corrige les failles F1 à F13 de
[l'audit de sécurité](../audits/audit-securite.md), où chaque faille est détaillée dans la
partie « Corrections du 26 décembre 2026 ».

| Faille | État |
| --- | --- |
| F1 SSO, F4 photos, F5 adresse IP, F6 en-têtes, F7 secret, F9 type de fichier, F10 relais, F11 liens | Corrigées |
| F2 dépendances | 0 alerte critique au lieu de 10 ; 89 alertes au lieu de 195, dont 20 hautes |
| F3 demandes en ligne | Plafond de 20 demandes en attente par agence ; les autres mesures sont des règles métier, à décider |
| F12 limite de débit | 30 PDF ou exports par utilisateur toutes les 10 minutes |
| F8 membre retiré, F13 cloisonnement | Rien à corriger aujourd'hui ; tests `Member` et `Invitation` à écrire |

En corrigeant F1, une autre faille est apparue : les routes Better Auth du SSO et de
l'organisation (retirer un membre, changer un rôle, supprimer l'agence) pouvaient être
appelées depuis le navigateur sans les règles de rôle de Lokoto. Après la fusion, deux
protections les ferment : le garde de la session design (`packages/auth/src/guards.ts`,
réponse 404, ou 403 pour le SSO quand l'inscription est ouverte) et le refus des appels
venus du navigateur (403). Quand l'inscription est ouverte, toute configuration SSO
est refusée ; sinon, seul le domaine de l'adresse du gérant est accepté.

Ni migration, ni écriture dans Neon. Mises à jour : `next` 16.4.6, `better-auth` et
`@better-auth/sso` 1.7.32, et des versions imposées à la racine pour plusieurs
dépendances indirectes. Deux nouvelles variables optionnelles :
`IDENTITY_ENCRYPTION_KEY` (avec `PREVIOUS_IDENTITY_ENCRYPTION_KEY`) et
`CLIENT_IP_HEADER`.

Vérifications faites sur une base Postgres locale de test :

| Vérification | Résultat |
| --- | --- |
| `bun run check-types` | Passe, 13 tâches sur 13 |
| `bun run test` | Passe : api 472, app 143, agent 209, telemetry 61, db 56, auth 38, env 17, soit 996 tests, 0 échec |
| Construction de production | Passe |
| Biome | Passe sur les fichiers modifiés |

Après la fusion dans `feat/lokoto-v1-design` :

| Vérification | Résultat |
| --- | --- |
| `bun run check-types` | Passe, 13 tâches sur 13 |
| `bun run test` | Passe : api 513, app 145, agent 209, telemetry 61, db 56, auth 69, env 17, 0 échec |
| Construction de production | Passe |

La migration de l'inscription libre (`20270101000000_lokoto_self_sign_up`) a été appliquée
à Neon le 26/12/2026, avec votre accord. Prisma confirme que la base est à jour.

Non vérifié : une vraie connexion SSO avec un fournisseur OIDC, et le script
`auth:generate`, qui ne charge pas le client Prisma généré sous Windows.

Sous Windows dans OneDrive, `bun install` peut laisser des paquets vides dans
`node_modules`. Si « Cannot find module '@prisma/client/runtime/client' » apparaît,
relancer `bun install` ou recopier les paquets depuis `~/.bun/install/cache`.
