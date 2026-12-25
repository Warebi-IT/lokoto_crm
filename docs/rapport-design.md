# Rapport : design Lokoto et fichiers privés

Branche à tester : **`feat/lokoto-v1-design`**. Elle réunit le lot 8 et le design
(`feat/lokoto-design`, partie de `feat/lokoto-v1-lot7`, `aa38f65`). La fusion a été
faite par la session des lots V1 ; le détail est dans `docs/lokoto-design-fusion.md`.

## En une phrase

**Oui, c'est prêt à être testé en local** : les fichiers clients sont privés, la
compilation de production passe et tous les contrôles automatiques sont verts. Mais
**aucun écran n'a été regardé dans un navigateur** (aucun n'était disponible) : le
contrôle visuel reste entièrement à faire avant une mise en production.

## 1. Ce que vous devez faire à la main

1. **Créer l'espace de stockage privé.** Sur Vercel : Storage → Create → Blob, accès
   « Private ». Copiez son jeton dans `BLOB_PRIVATE_READ_WRITE_TOKEN` : dans le
   `.env` à la racine, et dans les variables d'environnement de l'API là où elle
   tourne. Redémarrez l'API. Tant que la variable manque, l'envoi des pièces, des
   photos d'incident, des contrats signés et des factures stockées est refusé avec
   un message clair. Rien n'est jamais envoyé dans l'espace public.
2. **Vérifier la migration** `20261231000000_lokoto_private_files`. La session des
   lots V1 dit l'avoir **déjà appliquée à la base Neon**. Confirmez que cette base
   pouvait la recevoir (ce n'est pas une base locale). Sur une autre base :
   `bun run db:deploy`. Elle ajoute des colonnes et rend `url` facultatif, sans rien
   supprimer.
3. **Copier les anciens fichiers vers l'espace privé** (jamais lancé). Depuis la
   racine, avec `BDD_URL` sur la base visée et les deux jetons Blob dans le `.env` :
   - `bun run --filter=api files:migrate-private -- --dry-run` : liste ce qui serait
     copié, ne change rien ;
   - `bun run --filter=api files:migrate-private` : copie, relit la copie et compare
     son empreinte, puis enregistre le nouveau chemin. Relançable sans risque ;
   - `bun run --filter=api files:migrate-private -- --delete-public` : supprime les
     originaux publics déjà copiés et vérifiés. À lancer seulement après avoir
     vérifié quelques fichiers dans l'application.
4. **Remplacer le logo provisoire.** Tout est dans
   `packages/ui/src/components/logo.tsx` (`Logo`, `Wordmark`, `LogoLockup`). Les
   icônes de `apps/app/public` (`favicon.svg`, `favicon.ico`, `favicon-96x96.png`,
   `apple-touch-icon.png`, `web-app-manifest-192x192.png`,
   `web-app-manifest-512x512.png`) et `apps/app/app/favicon.ico` sont à régénérer
   depuis le vrai logo.
5. **Faire le contrôle visuel** : `bun run dev`, puis chaque écran à 360, 768 et
   1280 px, en clair et en sombre, en Gérant puis en Employé (voir section 7).
6. **Relire la fusion avec le lot 8** (`docs/lokoto-design-fusion.md`). Elle est faite
   et poussée ; à regarder surtout : le départ guidé avec les 4 photos, la case de
   consentement de la demande en ligne, le journal d'audit et la corbeille dans le
   nouveau design. Pour continuer le design, partir de `feat/lokoto-v1-design`.
7. **Vérifier la CI sous Linux** : tous mes contrôles ont tourné sous Windows.

## 2. Les étapes

| Étape | État | Détail |
| --- | --- | --- |
| Organisation | Faite | lot8 n'avait aucun commit au-delà de lot7 et du travail en cours : départ de lot7. Travail dans un dossier séparé (`C:\Users\mouss\lokoto_design`) pour ne pas toucher à l'autre session. |
| 1 Fichiers privés | Faite | Second espace privé, chemins en base, route authentifiée `/api/files/...`, type vérifié sur les premiers octets, script de copie, 6 tests. |
| 2 Fondations | Faite | Tokens des deux thèmes, Poppins + Geist pour les chiffres, thème clair par défaut, composants, pastilles d'état, test de la grille de 8. Espacements convertis par règle, pas relus écran par écran. |
| 3 Marque, navigation, connexion | Faite | Logo provisoire centralisé, icônes et manifeste, navigation 240 / 80 px / barre du bas, en-tête 64 px, connexion en aplat vert, lien « Aller au contenu ». |
| 4 Accueil, contrats, départ, retour | Faite | Accueil « Au comptoir », liste en cartes sous 768 px, action suivante en vert, solde dû en tête, départ et retour en étapes, signature de 240 px, confirmation avant de quitter. |
| 5 Autres écrans | Faite | Planning, flotte, bandeau de suspension, réglages ; puis finance (période en haut, chiffres, graphiques avec bascule « Graphique / Tableau » et unités), disponibilité (dates en haut, cartes avec photo, prix par jour, total, caution) et fiche véhicule (photos, état, tarif, échéances avec alerte, puis identification ; historique et entretien en onglets). Pas vus dans un navigateur. |
| 6 Page publique | Faite | En-tête agence, dates collantes, catalogue 1/2/3 colonnes, fiche avec barre fixe, demande dans l'ordre demandé, confirmation avec « Référence de votre demande » et « Copier ». |
| 7 Contrôle qualité | Partielle | Contrastes mesurés, compilation de production corrigée, recherche des restes. **Pas de contrôle visuel, clavier, tactile ni réseau lent** : pas de navigateur. |
| 8 Rapport | Faite | Ce document. |
| Fusion avec le lot 8 | Faite (par la session des lots V1) | Branche `feat/lokoto-v1-design`, commit `dd8c1ce`. Six fichiers en conflit, une seule approche gardée pour les fichiers privés. Pas relue écran par écran. |

## 3. Les décisions prises sans vous

Celles que vous pourriez contester d'abord.

- **Fusion : une seule approche pour les fichiers privés, celle du design.** Les
  liens signés de 5 minutes du lot 8 sont retirés (`documentLink`,
  `contact-document-file.controller.ts`, `document-links.ts`,
  `stored-documents.ts`). Raison : elle couvre aussi contrats, factures et photos
  d'incident, et vérifie le vrai type du fichier. Écart avec la demande du lot 8 :
  l'adresse `/api/files/...` n'expire pas, mais elle ne s'ouvre qu'avec une session
  d'un membre de l'agence. `identity:secure` ne chiffre plus que les numéros.
- **Fusion : le départ guidé demande 4 photos** à l'étape « Véhicule » quand le
  stockage est configuré. Sans cela, le serveur du lot 8 refuse le départ
  (`PHOTOS_MANQUANTES`). Sans stockage, les photos ne sont pas demandées.
- **Fusion : case de consentement obligatoire** dans la demande en ligne, à l'étape
  « note » ; le bouton d'envoi reste bloqué tant qu'elle n'est pas cochée.

- **Finance, graphiques en tableau** : chaque graphique a un sélecteur
  « Graphique / Tableau » (nouveau composant `packages/ui/src/components/chart-view.tsx`,
  nouvelle variante `plain` de `SimpleTable`). Retour : remettre `ChartCard`.
- **Fiche véhicule** : la vue d'ensemble suit l'ordre photos, exploitation,
  échéances, identification ; les échéances proches s'affichent en bandeau sous le
  titre. Retour : `git revert` du commit de l'étape 5.

- **La signature n'empêche pas le départ.** L'API ne l'exige pas ; l'étape 4 affiche
  « non signé » sans bloquer. Pour la rendre obligatoire, c'est une règle de gestion
  à ajouter dans l'API.
- **Les contrôles du départ (client, caution) sont répétés dans l'écran** pour être
  expliqués en clair ; l'API reste juge. La caution affichée est celle du contrat,
  alors que l'API prend le maximum avec celle de la catégorie : un refus de l'API
  est alors affiché tel quel. Revenir : `contract-handover.tsx`.
- **Accueil composé avec les requêtes existantes** : « départs du jour » = contrats
  en attente ou réservés qui commencent aujourd'hui, « retours du jour » = en cours
  ou en retard qui finissent aujourd'hui. Revenir : `counter-today.tsx`.
- **Thème clair imposé par une classe CSS** (`theme-light`) sur la connexion et la
  page publique. Les menus qui s'ouvrent par-dessus (calendrier, listes) restent au
  thème de l'utilisateur : un client de la page publique est toujours en clair, mais
  un employé passé en sombre verrait ces menus en sombre. Revenir : `globals.css`.
- **Le suffixe « CRM » après le nom de l'agence est supprimé** ; une agence sans nom
  s'appelle « Lokoto ». Revenir : `lib/workspace-label.ts`.
- **R3 (photos de pièces obligatoires) suit l'espace privé** et non plus l'espace
  public. Sans jeton privé, les photos ne sont pas exigées.
- **Les PDF de contrat et de facture** se téléchargent toujours par tRPC, qui lit
  désormais le fichier privé s'il existe ; la route `/api/files/` existe aussi.
- **Les anciens fichiers publics restent lisibles** par la route authentifiée
  jusqu'à la migration. Leur lien public n'est plus envoyé au navigateur.
- **Bouton WhatsApp seulement si le numéro devient un numéro international valide**
  (mêmes règles sénégalaises que l'API). Carbon n'a pas de logo WhatsApp : icône
  « Chat ».
- **Images de la page publique** : optimisées seulement pour les hôtes déjà
  autorisés (Blob, OVH), les autres restent non optimisées pour ne pas casser.
- **Caution absente côté API** affichée « à voir avec l'agence », zéro affiché
  « Sans caution ».
- **Badge par défaut neutre**, spinner en cercle simple (l'ancien avait la forme du
  logo Comp AI), ombres de repos retirées.
- **Icônes lucide** encore présentes dans quelques composants de `packages/ui`
  (select, case à cocher) : non remplacées par Carbon.
- **Textes de l'agent** (en anglais, hors périmètre) : « CRM » remplacé par
  « Lokoto ». Pied de page marketing : mention Comp AI retirée.
- **Planning** : vue par véhicule par défaut ; la vue calendrier reste accessible.
- **Deux composants mis sous Suspense** (`FleetTabs`, `PendingRequests`) : sans
  cela la compilation de production échouait. Je n'ai pas pu prouver que l'échec
  existait avant moi (voir section 5).

## 4. Ce qui manque dans l'API

- **Liste des contrats** : ni numéro de contrat, ni solde restant dû. La liste
  affiche le montant total. La fiche, elle, affiche le solde
  (`invoices.forContract`).
- **Photos au départ** (CON-01) : apportées par le lot 8 et branchées sur le départ
  guidé à la fusion. **Comparaison automatique** départ / retour (CON-02) : toujours
  absente de l'API.
- **Caution exigée** : la caution de la catégorie n'est pas renvoyée avec le
  contrat, d'où la différence possible décrite plus haut.
- **Planning** : la requête ne renvoie pas la photo du véhicule (colonne sans photo).
- **Kilométrage inclus et frais au retour** : l'écart affiché est en km et en
  quarts de réservoir ; le coût n'est pas calculé à l'écran (règle de l'API).
- **Clients** : les listes n'affichent aucun numéro de pièce, rien à masquer.
- **Finance** : seuls les résultats par véhicule acceptent une période
  (`profitability.byPeriod`). Les autres chiffres et les graphiques restent « depuis
  le début » ou « six derniers mois », et l'écran le dit. Les chiffres « Sur la
  période » sont la somme des lignes par véhicule.
- **Disponibilité** : la requête ne renvoie ni photo ni type ; ils viennent de la
  liste des véhicules (100 premiers). Le total est prix par jour × nombre de jours,
  comme sur la page publique, sans chauffeur ni options. La caution est affichée
  dans la devise du tarif, l'API ne renvoie pas la sienne. La raison d'une
  indisponibilité n'est pas renvoyée : la liste dit « Pris à ces dates ».

## 5. Problèmes trouvés hors de la mission (non corrigés)

- **Sécurité, réglé à la fusion** : `stored-documents.ts` du lot 8, qui lisait les
  fichiers « privés » avec le jeton de l'espace public, a été retiré.
- **Base distante** : la session des lots V1 a appliqué une migration à la base
  Neon. Ma consigne m'interdisait toute commande sur une base non locale : à vous de
  confirmer que c'était voulu.
- **Sécurité** : le `.env` du dépôt principal pointe `BDD_URL` vers une base Neon
  distante. Un `db:reset` lancé par erreur viserait cette base.
- **Abus** : les lectures publiques (`publicBooking.agency`, `vehicle`) n'ont pas de
  limite de débit ; seule la demande en a une.
- **Fiche contrat** : le menu d'état permet toujours de passer un contrat « en
  cours » sans passer par le départ guidé (l'API vérifie les règles, mais le
  kilométrage n'est pas saisi).
- **Compilation de production** : deux composants utilisaient l'URL hors Suspense.
  Mon essai pour compiler l'état de départ n'a pas été valable ; je ne sais donc
  pas si l'échec existait déjà.
- **Page marketing** (`(landing)`) : toujours en anglais, avec « CRM » et le lien
  GitHub du projet d'origine. Hors périmètre.
- **Bulle du chat de l'agent** : couleur dérivée du vert en `oklch` dans
  `bubble.tsx`. Code « bloom » inactif mais présent dans `dashboard-chart.tsx`.

## 6. Les contrôles

| Contrôle | Avant (lot7) | Après |
| --- | --- | --- |
| `bun run check-types` | 13/13 | 13/13 |
| `bun run lint` | 9/9 | 9/9 (avertissements `!important` dans `globals.css`) |
| `bun run test` | 9/9, aucun échec | 9/9, aucun échec : api 407, agent 209, app 138, db 54, auth 32, telemetry 61, env 17 |
| `next build` (app) | non mesuré | passe, 32 pages |
| Contrastes des tokens | — | 39 couples mesurés, tous au-dessus du seuil (texte 4,5, contours 3) |

Après la fusion (`feat/lokoto-v1-design`), d'après `docs/lokoto-design-fusion.md`
(mesuré par l'autre session, sous Windows) : types 13/13, tests 9/9 avec 949 tests
et 0 échec (api 438), Biome sans erreur. De mon côté, sur la même branche :
types 13/13, lint 9/9, tests 9/9 (949 tests, 0 échec, api 438) sur la base de test
locale. La compilation de production et le contrôle visuel n’ont pas été refaits
après la fusion.

Nouveaux tests : `apps/api/test/private-files.spec.ts` (sans session refus, autre
agence 404, membre accès, fichier déguisé refusé, variable absente aucun envoi
public), `apps/app/test/spacing.spec.ts` (grille de 8), `apps/app/test/whatsapp.spec.ts`.

**Non vérifié** : aucun écran vu dans un navigateur ; parcours au clavier, zones
tactiles, débordements (nom de 60 caractères, 125 000 000 FCFA, texte à 200 %),
réseau lent et sauts de mise en page de la page publique ; rendu sous Linux et en
CI ; script de copie des fichiers (jamais lancé). Pas de captures dans
`docs/captures-design/` pour la même raison.
