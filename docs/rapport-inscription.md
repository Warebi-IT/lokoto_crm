# Rapport : inscription des entreprises et gestion de l'équipe

Branche `feat/lokoto-inscription`, partie de `fix/lokoto-interface-v2-finitions` (`8fe3274`).
Un commit par lot : A `f61faa2`, B `3019e5a`, C `c5d91a1`, D `eb633d9`, E `a4b7614`, puis ce rapport.
L'inscription reste fermée (`SIGN_UP_OPEN` absent = fermé, et fermé en production tant que
`LEGAL_TEXTS_READY` vaut `false`).

## Prêt ou non

Le code est prêt à être relu et fusionné dans une branche de recette. Il n'est pas prêt à ouvrir
l'inscription au public, pour trois raisons :

1. Les conditions d'utilisation et la politique de confidentialité sont des squelettes
   (« Texte à compléter »). L'inscription reste fermée en production tant que
   `LEGAL_TEXTS_READY` ne passe pas à `true` dans `packages/auth/src/legal.ts`.
2. La connexion Google n'a pas pu être essayée de bout en bout en local (voir plus bas).
3. L'envoi réel des e-mails par Resend n'a pas été essayé.

## 1. Ce qui fonctionne

### Tests

| Contrôle | Au départ | À la fin |
| --- | --- | --- |
| check-types | 13/13 | 13/13 |
| lint (`bun run lint`) | 9/9 | 9/9 |
| build (`bun run build`) | non lancé | 4/4 |
| API | 456 réussis (un premier passage : 451 et 2 échecs, non reproduits) | 497 réussis, 0 échec |
| app | 141 | 143 |
| agent | 209 | 209 |
| auth | 32 | 63 |
| db | 54 | 54 |
| env | 17 | 17 |
| telemetry | 61 | 61 |

`bunx biome check .` à la racine signale des fichiers étrangers à ce travail (maquettes HTML de
`docs/maquettes`, `!important` de `globals.css`, un brouillon dans `apps/api/.scratch`). C'était
déjà le cas au départ. Le lint du dépôt (`bun run lint`) passe.

### Les 14 tests demandés

| N° | Où | État |
| --- | --- | --- |
| 1 | `workspace-creation.spec.ts` (adresse inconnue, invitée, liste autorisée) et `team.spec.ts` (l'invité rejoint mais ne crée pas) ; vu aussi dans le navigateur | Testé |
| 2 | Code : `email-code.integration.spec.ts` et `workspace-creation.spec.ts` (création avec inscription ouverte) ; parcours complet vu dans le navigateur à 360 px. Google : seulement l'URL envoyée à Google et la reconnexion (`sign-in-scopes.integration.spec.ts`) | Code testé, Google partiel |
| 3 | `sign-in-scopes.integration.spec.ts` : « asks Google for identity only », « builds an authorization URL without Gmail or Calendar », « keeps a Gmail grant when the person signs in again » | Testé |
| 4 | « gives one company to two simultaneous clicks », « gives two companies of the same name two addresses » | Testé |
| 5 | « see nothing of each other » (véhicules, clients, contrats, membres, paiements, dans les deux sens) | Testé |
| 6 | `email-code.integration.spec.ts` : faux, expiré, réutilisé, sixième essai, quatrième envoi, onzième envoi par IP, réponse identique | Testé |
| 7 | `team.spec.ts` : autre adresse, non vérifiée, expirée, annulée, utilisée ; deux acceptations simultanées | Testé |
| 8 | `permissions` (auth) et `team.spec.ts` : gérant contre propriétaire, employé qui invite, dernier propriétaire | Testé |
| 9 | « cannot be seen, resent or cancelled » | Testé |
| 10 | « cuts access at the next request and keeps the person's contracts » : tRPC et fichiers (`TenantInterceptor`). L'agent passe par la même vérification d'appartenance, sans test séparé | Testé, agent par construction |
| 11 | `auth-routes.integration.spec.ts` : routes d'organisation, SSO, SAML en 404 ; Microsoft et SSO refusés quand l'inscription est ouverte | Testé |
| 12 | « has no public page, catalogue or booking before verification », « keeps online a page that was already active » | Testé |
| 13 | « refuses an external callback URL », « refuses a protocol-relative callback », `safeReturnPath` | Testé |
| 14 | « loses its public page at the next request and keeps its tool » | Testé |

### Vu dans le navigateur (base locale, e-mails écrits dans un fichier au lieu d'être envoyés)

Inscription ouverte :

- `/inscription` à 360 et 1440 px ;
- choix « Entreprise », connexion par code, formulaire avec erreurs (le focus va au premier
  champ), création de « Teranga Cars Thiès », tableau de bord avec « Premiers pas » ;
- aucun défilement horizontal à 360 px.

Équipe :

- invitation d'un gérant, lien copié, partage WhatsApp, liste en attente ;
- page d'invitation avant connexion, retour après connexion, acceptation ;
- l'employé n'a pas accès à la finance ;
- le lien rouvert affiche « déjà utilisée » ; mauvaise adresse avec « Changer de compte » ;
- menu des rôles limité par I5, retrait confirmé : 0 session et 0 appartenance restantes.

Inscription fermée :

- `/` mène à `/sign-in` ;
- `/inscription` affiche « Les inscriptions ouvrent bientôt » à 360, 768 et 1440 px ;
- une adresse inconnue reçoit l'écran neutre et aucun e-mail ;
- l'adresse autorisée (`ALLOWED_SIGN_IN`) arrive sur `/join` et crée son entreprise à 768 px ;
- l'adresse invitée voit son invitation sur `/join`, l'accepte et n'a aucune option de création ;
- un membre qui ouvre `/inscription` est renvoyé vers son espace, sans boucle.

Script `agency:verify`, sur la base locale uniquement :

- « non » ne change rien ;
- REFUSEE sans motif est refusé ;
- SUSPENDUE puis VALIDEE fonctionnent, avec deux lignes d'audit.

Captures : `docs/captures-inscription/` (38 images, à 360, 768, 1280 et 1440 px).

## 2. Ce qui n'a pas pu être vérifié

- **Connexion Google réelle** : aucune application OAuth en local. L'URL envoyée à Google et la
  conservation de l'accord Gmail sont testées, pas l'aller-retour avec Google.
- **Envoi réel par Resend** : les e-mails ont été écrits dans un fichier local.
- **Fusion avec `fix/lokoto-securite`** (Better Auth 1.7.32, Next 16.4.6) : ce travail est fait
  sur Better Auth 1.6.25. `disabledPaths`, le garde `onRequest` (`packages/auth/src/guards.ts`)
  et `updateAccountOnSignIn` sont à revérifier après la fusion, en relançant les tests du
  paquet auth.
- **Navigation au clavier** : seulement le formulaire d'entreprise et le champ du code ont été
  vérifiés. Le reste n'a pas été parcouru en entier.
- **Thème sombre** des nouveaux écrans : non capturé.
- **Agent de recherche** après un retrait d'accès : pas de test dédié (voir test 10).
- **Performance** des nouvelles pages en production : non mesurée.

## 3. Décisions prises en plus du document

- La reconnexion Google ne met plus à jour le compte (`updateAccountOnSignIn: false`). Sinon,
  Better Auth remplace l'accord Gmail par un accord d'identité seule. `linkSocial` met toujours le
  compte à jour.
- Les routes natives sont fermées de deux façons : `disabledPaths` (correspondance exacte) et un
  garde HTTP pour les chemins à paramètre.
- `agency:verify` n'est pas limité à la base locale : l'équipe Lokoto devra l'utiliser sur la
  vraie base. Il affiche l'hôte et demande « oui » avant tout changement. La commande est
  `bun run agency:verify` à la racine, car `--filter` ne transmet pas la saisie.
- REFUSEE ramène l'entreprise à « non demandée », avec le motif affiché, pour qu'elle puisse
  redemander.
- Les agences dont la page publique ou la marketplace était active passent VALIDEE par la
  migration : rien ne sort de ligne.
- Une seule invitation active par adresse, tenue par un verrou dans le service plutôt que par un
  index (Prisma verrait un écart de schéma).
- Personne ne peut retirer son propre accès. Cela empêche aussi le dernier propriétaire de partir.
- Le retrait supprime toutes les sessions de la personne : en V1, elle n'a qu'une entreprise.
- La colonne « Agent de recherche » est masquée si l'agent n'est pas configuré.
- WhatsApp utilise l'icône `Chat` : Carbon n'a pas de logo WhatsApp.
- Un compte créé par code n'a pas de nom. La partie avant « @ » sert de nom (« modou.gerant »
  donne « Modou Gerant »).
- « Premiers pas » : une invitation en attente compte pour « Inviter un membre ». Le masquage
  est gardé par navigateur, pas en base, pour éviter une colonne.
- `/join` avec une adresse autorisée dit « Votre adresse peut créer l'espace de votre
  entreprise ».
- Une personne connectée qui ouvre une invitation ne voit plus « Connectez-vous avec
  l'adresse… ».
- Les images des bénéfices sont des captures de l'agence de démo locale, en WebP, d'environ
  40 Ko chacune.

## 4. Tests remplacés ou modifiés

| Test | Changement | Raison |
| --- | --- | --- |
| `packages/auth/test/organization.integration.spec.ts` | Le test du code d'entreprise devient « creates no organization for someone who has none » | Le code d'entreprise est supprimé (lot A) |
| `apps/api/test/auth.e2e.spec.ts` | La réponse attendue de `signInOptions` gagne le champ `emailCode` | Nouveau moyen de connexion (lot B) |
| `apps/api/test/auth.e2e.spec.ts` | Le démarrage (`beforeAll`) a 30 s au lieu de 5 s | Il dépassait le délai à chaque passage de la suite complète. Aucune assertion modifiée |
| `public-booking.spec.ts`, `marketplace-prep.spec.ts`, `test/recette/fixture.ts` | Les agences de test sont créées VALIDEE | Règle I8 : sans cela, leur page publique est fermée. Les assertions n'ont pas changé |

Aucun test n'a été supprimé ni affaibli.

## 5. Ce que vous devez faire, dans l'ordre

1. **Relire et fusionner** `feat/lokoto-inscription` après `fix/lokoto-securite`, puis relancer
   les tests du paquet auth sur Better Auth 1.7.32 :

   ```
   cd packages/auth && bun test
   ```

2. **Appliquer la migration** sur chaque base, depuis la racine, avec `BDD_URL` qui désigne
   cette base :

   ```
   bun run db:deploy
   ```

3. **Configurer l'envoi des e-mails**, sans quoi la connexion par code n'apparaît pas :

   ```
   RESEND_API_KEY="re_..."
   NOTIFICATION_FROM_EMAIL="Lokoto <notifications@votre-domaine.sn>"
   APP_URL="https://adresse-de-l-application"
   ```

   `APP_URL` sert aux liens d'invitation.

4. **Google** : dans la console Google Cloud, l'écran de consentement ne demande plus Gmail ni
   Agenda à la connexion. Vérifiez qu'une reconnexion garde la synchronisation Gmail d'un compte
   qui l'avait déjà.

5. **Entreprises pilotes** : ajoutez leurs adresses, séparées par des virgules :

   ```
   ALLOWED_SIGN_IN="pilote@agence.sn,autre@agence.sn"
   ```

6. **Valider une entreprise** avant sa mise en ligne (affiche l'hôte de la base, demande « oui ») :

   ```
   bun run agency:verify <adresse> VALIDEE
   bun run agency:verify <adresse> REFUSEE "motif du refus"
   bun run agency:verify <adresse> SUSPENDUE
   ```

7. **Textes légaux** : faites rédiger les conditions et la politique de confidentialité, mettez-les
   dans les pages `/conditions` et `/confidentialite`, puis passez `LEGAL_TEXTS_READY` à `true`
   dans `packages/auth/src/legal.ts`.

8. **Ouvrir l'inscription**, seulement après les étapes 3 et 7 :

   ```
   SIGN_UP_OPEN="true"
   ```

   Microsoft et le SSO d'entreprise sont alors refusés.
