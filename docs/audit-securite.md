# Audit de sécurité de Lokoto

Date : 26 décembre 2026. Branche auditée : `feat/lokoto-v1-design` (commit `e0da645`).

Ce document décrit les failles trouvées en lisant le code, puis la façon de corriger chacune. Aucun code n'a été modifié pour cet audit. Aucun test d'attaque n'a été lancé contre la base Neon.

Les corrections faites ensuite sont décrites à la fin du document, dans « Corrections du 26 décembre 2026 » (fusionnées dans `feat/lokoto-v1-design` par le commit `e0a5b3b`).

## Résumé

| N° | Faille | Gravité | Effort de correction | État au 26/12/2026 |
| --- | --- | --- | --- | --- |
| F1 | Un gérant peut déclarer un fournisseur SSO pour n'importe quel domaine et prendre le compte d'un autre utilisateur | Critique | Faible | Corrigée |
| F2 | Dépendances avec des failles publiques (Next.js, Better Auth, etc.) | Critique | Faible à moyen | Corrigée pour les critiques, 20 hautes restent |
| F3 | Les demandes en ligne peuvent bloquer toute la flotte d'une agence | Haute | Moyen | Corrigée en partie |
| F4 | Photos d'état des lieux et logos stockés en accès public | Moyenne | Moyen | Corrigée |
| F5 | L'adresse IP du client peut être falsifiée hors de Vercel | Moyenne | Faible | Corrigée |
| F6 | Aucun en-tête de sécurité sur le site | Moyenne | Faible | Corrigée, sans politique stricte des scripts |
| F7 | Un même secret sert à tout (sessions, chiffrement, signature d'IP) | Moyenne | Moyen | Corrigée |
| F8 | Un employé retiré garde l'accès quelques minutes | Faible | Faible | Rien à corriger aujourd'hui |
| F9 | Le type d'un fichier envoyé n'est pas vérifié sur son contenu | Faible | Faible | Corrigée |
| F10 | Le message d'erreur du relais expose l'adresse interne de l'API | Faible | Très faible | Corrigée |
| F11 | Les liens « site web » ne vérifient pas le protocole | Faible | Très faible | Corrigée |
| F12 | Les procédures privées n'ont pas de limite de débit | Faible | Moyen | Corrigée en partie |
| F13 | Membres, invitations et fournisseurs SSO hors du cloisonnement automatique | Information | Faible | Inchangée, tests à écrire |

Ordre conseillé : F1 et F2 tout de suite, avant toute ouverture au public. Puis F3, F4 et F6 avant le lancement commercial. Le reste peut être corrigé ensuite.

---

## F1 — Prise de compte par un fournisseur SSO déclaré par un gérant

**Gravité : critique.**

**Où :**
- `apps/api/src/sso/sso.service.ts`, méthode `register` ;
- `packages/auth/src/auth.ts`, plugin `sso()` et `accountLinking`.

**Ce qui se passe.** Un gérant peut déclarer un fournisseur de connexion OIDC pour son agence. Il choisit librement :
- l'adresse du fournisseur (`issuer`) ;
- le domaine e-mail couvert, par exemple `gmail.com` ou le domaine d'une autre agence.

Deux réglages rendent ce choix dangereux :
- La vérification du domaine (`domainVerification`) n'est pas activée. Lokoto ne vérifie donc pas que l'agence possède ce domaine.
- La liaison de comptes est active. Better Auth relie automatiquement une connexion à un compte existant dès que le fournisseur affirme que l'e-mail est vérifié (`email_verified: true`). Voir `better-auth/dist/oauth2/link-account.mjs`.

**Scénario.** En production, l'inscription est ouverte (`ALLOWED_SIGN_IN="*"`), donc n'importe qui peut créer une agence et en devenir gérant. Un attaquant :
1. crée une agence ;
2. monte son propre serveur OIDC ;
3. le déclare dans Lokoto pour le domaine de sa victime ;
4. se connecte par ce SSO en annonçant l'e-mail de la victime, avec `email_verified: true`.

Better Auth relie alors la connexion au compte existant de la victime. L'attaquant entre dans l'agence de la victime avec son rôle, par exemple Gérant : clients, pièces d'identité, contrats, paiements.

À confirmer par un test automatisé, mais la condition est lisible dans le code de la bibliothèque installée.

**Comment corriger :**
1. Tout de suite : désactiver l'enregistrement SSO en libre-service. Seul l'opérateur de la plateforme doit pouvoir déclarer un fournisseur, après avoir vérifié qui possède le domaine. Une variable d'environnement absente par défaut, sur le modèle de `capabilities.ts`, suffit.
2. Activer `domainVerification: { enabled: true }` dans `sso()`. L'agence doit alors prouver qu'elle possède le domaine par un enregistrement DNS avant que le fournisseur soit utilisé.
3. Refuser les domaines publics (`gmail.com`, `yahoo.fr`, `outlook.com`, etc.) et les domaines déjà utilisés par une autre agence.
4. Mettre `accountLinking.disableImplicitLinking: true` pour les fournisseurs SSO, ou limiter la liaison automatique à Google et Microsoft.
5. Ajouter un test dans `apps/api/test` qui vérifie qu'un fournisseur non vérifié ne peut pas se lier à un compte existant.

---

## F2 — Dépendances avec des failles connues

**Gravité : critique.**

**Où :** `bun audit` signale 195 alertes : 10 critiques, 75 hautes, 84 moyennes et 26 basses. Les plus graves pour Lokoto :

| Paquet | Faille | Risque pour Lokoto |
| --- | --- | --- |
| `next` 16.3.0 | Exécution de code à distance sans connexion : optimisation d'images (SVG, AVIF), `next/og`, `use cache`, serveur Windows | Prise de contrôle du serveur web |
| `better-auth` | Un état OAuth peut servir de lien magique pour se connecter comme un autre utilisateur ; rejeu de jetons OAuth | Prise de compte |
| `proxy-addr` | Usurpation d'IP | Contournement des limites |
| `fast-uri`, `shell-quote`, `cross-spawn` | Contrefaçon de requête, injection de commande | Surtout dans les outils de développement |
| `mermaid` (par `streamdown`) | Pollution de prototype, injection CSS, déni de service | Dans l'affichage des réponses de l'agent |

**Comment corriger :**
1. Monter `next` à la dernière version 16.x corrigée et `better-auth` (avec `@better-auth/sso`) à la dernière 1.x. Puis lancer `bun run test`, `bun run check-types` et la construction.
2. Lancer `bun update` pour les dépendances indirectes, puis relire `bun audit`.
3. Ajouter `bun audit --audit-level=high` à la CI pour bloquer une fusion qui réintroduit une faille.
4. Activer Dependabot ou Renovate sur le dépôt.

---

## F3 — Blocage de la flotte par de fausses demandes en ligne

**Gravité : haute.**

**Où :**
- `apps/api/src/public-booking/public-catalogue.service.ts`, méthode `request` ;
- `booking-limits.ts`.

**Ce qui se passe.** Une demande faite depuis la page publique crée un contrat `DRAFT`, et ce contrat bloque le véhicule sur la période demandée. D'après la décision D1, il n'y a pas d'annulation automatique : il y a seulement une alerte après 2 h. Les limites sont de 5 demandes par adresse IP et par heure, et de 3 par numéro de téléphone et par heure. Le numéro n'est jamais vérifié.

**Scénario.** Avec quelques adresses IP (un téléphone en 4G suffit à en changer) et des numéros inventés, un concurrent envoie une centaine de demandes en une nuit. Le matin, aucune voiture n'apparaît disponible sur la page publique. L'agence doit annuler chaque demande à la main.

**Comment corriger, par ordre d'efficacité :**
1. Ne pas bloquer le véhicule tant que la demande n'est pas confirmée par l'agence. Elle reste visible en « à traiter » sans retirer la voiture du catalogue. C'est un changement de règle métier, donc à valider avec vous.
2. Ou bien faire expirer les demandes non confirmées après un délai, par exemple 24 h. Le cron des retards existe déjà et peut s'en charger.
3. Plafonner le nombre de demandes en attente par agence, par exemple 20, et prévenir le gérant quand le plafond approche.
4. Ajouter un captcha discret (Cloudflare Turnstile ou hCaptcha), optionnel par variable d'environnement.
5. En V2, vérifier le numéro par un code SMS ou WhatsApp.

---

## F4 — Photos d'état des lieux et logos en accès public

**Gravité : moyenne.**

**Où :**
- `apps/api/src/inspections/inspection-photos.controller.ts`, ligne 47 (`access: "public"`) ;
- `apps/api/src/workspace/workspace.service.ts`, ligne 371.

**Ce qui se passe.** Les pièces d'identité passent bien par le stockage privé (`/api/files/*`). En revanche, les photos de départ et de retour sont envoyées dans un stockage public. Leur adresse est difficile à deviner (suffixe aléatoire), mais quiconque l'obtient voit la photo sans être connecté : un lien transféré, un historique de navigateur, un journal. Ces photos peuvent montrer une plaque, un visage ou un document laissé dans la voiture.

Le logo, lui, est fait pour être public : ce n'est pas un problème.

**Comment corriger :**
- Envoyer les photos d'état des lieux dans le stockage privé, comme les pièces d'identité, et les servir par `/api/files/*` avec le même contrôle de session et d'agence.
- Pour les photos déjà envoyées, réutiliser le principe du script `files:migrate-private`.

---

## F5 — Adresse IP falsifiable hors de Vercel

**Gravité : moyenne.**

**Où :**
- `apps/app/app/api/[...path]/route.ts` ;
- `packages/auth/src/client-ip.ts`.

**Ce qui se passe.** Le relais du site lit l'adresse IP du visiteur dans les en-têtes `x-real-ip` ou `x-forwarded-for`. Sur Vercel, ces en-têtes sont réécrits par la plateforme, donc c'est fiable. Chez un loueur qui héberge Lokoto lui-même sans proxy qui nettoie ces en-têtes, le visiteur peut écrire l'adresse qu'il veut.

**Scénario.** L'attaquant envoie un `x-real-ip` différent à chaque demande. La limite de 5 demandes par IP et par heure ne joue plus. F3 devient encore plus facile.

**Comment corriger :**
- Ajouter une variable `TRUSTED_PROXY`, optionnelle. Absente, le relais prend l'adresse de la connexion et ignore les en-têtes. Présente, il ne fait confiance aux en-têtes que si la requête vient de ce proxy.
- Documenter le cas dans `docs/setup.md`, partie auto-hébergement.

---

## F6 — Pas d'en-têtes de sécurité sur le site

**Gravité : moyenne.**

**Où :** `apps/app/next.config.ts` ne déclare aucun en-tête. L'API, elle, utilise `helmet`.

**Ce qui manque :**
- `Content-Security-Policy` : limite les scripts autorisés. C'est la meilleure protection si une injection de code apparaît un jour.
- `frame-ancestors 'none'` (ou `X-Frame-Options: DENY`) : empêche d'afficher Lokoto dans une page piégée qui fait cliquer l'utilisateur à son insu.
- `Strict-Transport-Security` : force le HTTPS.
- `Referrer-Policy: strict-origin-when-cross-origin` : évite d'envoyer l'adresse complète d'une page, par exemple un code de suivi, à un site externe.
- `Permissions-Policy` : n'autorise la caméra que là où elle sert (photos d'état des lieux).
- `X-Content-Type-Options: nosniff`.

Le cookie de session est en `SameSite=Lax`, ce qui limite déjà les attaques de requêtes forgées (CSRF).

**Comment corriger :** ajouter une fonction `headers()` dans `next.config.ts`. La page publique de l'agence peut garder une politique un peu plus souple si elle doit être intégrée dans un autre site.

---

## F7 — Un seul secret pour tout

**Gravité : moyenne.**

**Où :**
- `packages/db/src/identity-crypto.ts` ;
- le relais du site (signature de l'IP) ;
- Better Auth.

**Ce qui se passe.** `BETTER_AUTH_SECRET` sert à trois choses :
- signer les sessions ;
- dériver la clé qui chiffre les numéros de pièce d'identité ;
- signer l'adresse IP transmise par le relais.

Deux conséquences :
- Si ce secret fuite, tout tombe en même temps : on peut forger une session et déchiffrer les numéros.
- Si on change ce secret par prudence, les numéros déjà chiffrés deviennent illisibles.

**Comment corriger :**
- Créer une variable dédiée, par exemple `IDENTITY_ENCRYPTION_KEY`, optionnelle. Si elle est absente, on garde la clé dérivée actuelle pour ne rien casser.
- Stocker avec chaque numéro chiffré un identifiant de version de clé. On peut alors changer de clé et rechiffrer progressivement avec `identity:secure`.
- Garder les secrets dans le gestionnaire de secrets de l'hébergeur, jamais dans un fichier partagé.

---

## F8 — Un employé retiré garde l'accès quelques minutes

**Gravité : faible.**

**Où :** `packages/auth/src/auth.ts`. Les sessions durent 7 jours, avec un cache du cookie de 5 minutes.

**Ce qui se passe.** L'API relit bien le rôle dans la base à chaque requête (`resolveRequestMembership`). Un employé retiré de l'agence perd donc l'accès aux données tout de suite. Mais sa session reste valide : il peut encore charger les pages de l'application, vides, pendant le cache de 5 minutes. Et s'il est membre d'une autre agence, il garde l'accès à celle-ci.

**Comment corriger :**
- Au retrait d'un membre, supprimer ses sessions dans la table `session`.
- Ajouter un bouton « Déconnecter tous les appareils » dans le profil.

---

## F9 — Type de fichier vérifié sur la déclaration, pas sur le contenu

**Gravité : faible.**

**Où :**
- `inspection-photos.controller.ts` ;
- `workspace-logo.controller.ts` ;
- `contact-documents.controller.ts`.

**Ce qui se passe.** L'envoi accepte un fichier si le navigateur le déclare `image/jpeg` ou `image/png`. Le contenu réel n'est pas vérifié à l'envoi. Il l'est seulement à la lecture, pour les fichiers privés. Un fichier HTML déguisé en image pourrait être stocké en public. Le stockage le sert avec le type déclaré, donc le risque reste faible.

**Comment corriger :** vérifier les premiers octets du fichier dès l'envoi, comme le fait déjà `/api/files/*` à la lecture, et refuser le fichier en cas d'écart.

---

## F10 — Le relais expose sa configuration

**Gravité : faible.**

**Où :** `apps/app/app/api/[...path]/route.ts`, lignes 61 à 70.

**Ce qui se passe.** Quand l'API ne répond pas, la réponse 502 contient `API_URL` et `NEXT_PUBLIC_API_URL`, visibles par n'importe quel visiteur. Cela révèle l'adresse interne de l'API.

**Comment corriger :** n'afficher ces détails qu'en développement (`NODE_ENV !== "production"`). En production, renvoyer seulement « Service momentanément indisponible ».

---

## F11 — Liens « site web » sans contrôle du protocole

**Gravité : faible.**

**Où :**
- `apps/app/components/crm/record-sheet/record-parts.tsx`, `DomainLink` ;
- `apps/app/app/(app)/[slug]/settings/connections/google-connection.tsx`, ligne 347.

**Ce qui se passe.** Le site web d'une agence passe par `normalizeDomain`, ce qui le protège. En revanche, `DomainLink` affiche tel quel le champ `website` d'une fiche. Si une valeur commençant par `javascript:` arrivait dans ce champ (import, agent, API), un clic exécuterait du code dans la session de l'employé. React bloque ces liens dans ses versions récentes, ce qui limite le risque.

**Comment corriger :** n'accepter que `http:` et `https:`, côté zod à l'enregistrement et dans `DomainLink` à l'affichage.

---

## F12 — Pas de limite de débit sur les procédures privées

**Gravité : faible.**

**Ce qui se passe.** Better Auth limite les tentatives de connexion. La page publique a ses quotas. Le code d'agence est limité à 5 essais par 10 minutes. En revanche, un compte connecté peut appeler sans limite les procédures coûteuses : exports, PDF, recherche, envoi de fichiers. Un compte volé ou un script mal écrit peut ralentir le service pour toutes les agences.

**Comment corriger :** ajouter un middleware tRPC de limite par utilisateur et par agence, plus strict pour les PDF et les exports. Il peut s'appuyer sur la table `rateLimit` qui existe déjà.

---

## F13 — Tables hors du cloisonnement automatique

**Gravité : information.**

**Où :** `Member`, `Invitation` et `SsoProvider` portent un `organizationId`, mais ne sont pas dans `TENANT_MODELS` (`packages/db/src/tenant.ts`).

**Ce qui se passe.** Ces tables sont gérées par Better Auth, qui filtre lui-même. Le code de Lokoto qui les lit filtre à la main. Pas de fuite trouvée, mais une future requête qui oublierait ce filtre ne serait pas rattrapée automatiquement.

**Comment corriger :** pour chaque lecture de ces tables dans `apps/api`, ajouter un test d'isolation entre deux agences, comme dans `apps/api/test/tenancy.spec.ts`.

---

## Corrections du 26 décembre 2026

Les corrections ont été faites sur la branche `fix/lokoto-securite` (commit `0e1ba1e`). Elles sont fusionnées dans `feat/lokoto-v1-design` par le commit `e0a5b3b`, avec l'inscription libre de la session design (`b4a1902`). La branche est poussée sur `origin` ; son dernier commit est `4a1781a`.

Les corrections ont été vérifiées sur une base Postgres locale de test, jamais sur Neon. Il n'y a aucune migration de base de données, et rien n'a été écrit dans Neon.

| Vérification | Résultat |
| --- | --- |
| `bun run check-types` | Passe, 13 tâches sur 13 |
| `bun run test` | Passe : api 472, app 143, agent 209, telemetry 61, db 56, auth 38, env 17, soit 996 tests, 0 échec |
| Construction de production du site | Passe |
| Biome | Passe sur les fichiers modifiés |

Mêmes vérifications après la fusion dans `feat/lokoto-v1-design`, sur la base locale de test :

| Vérification | Résultat |
| --- | --- |
| `bun run check-types` | Passe, 13 tâches sur 13 |
| `bun run test` | Passe : api 513, app 145, agent 209, telemetry 61, db 56, auth 69, env 17, 0 échec |
| Construction de production | Passe |

Avec Better Auth 1.7.32, `disabledPaths`, le garde et `updateAccountOnSignIn: false` fonctionnent. Les 69 tests de `packages/auth` passent, dont `sign-in-scopes.integration.spec.ts`.

### F1 — SSO : corrigée

En relisant Better Auth de près, on voit que la prise de compte directe décrite plus haut était déjà bloquée : par défaut, Better Auth ne croit pas qu'un e-mail annoncé par un fournisseur SSO est vérifié. Il restait une pré-prise de compte. L'attaquant crée un compte avec l'adresse de la victime avant qu'elle s'inscrive, puis profite de la liaison automatique avec Google.

Corrections :
- `apps/api/src/sso/sso.service.ts` : un gérant ne peut déclarer que le domaine de sa propre adresse e-mail. Les messageries publiques (`gmail.com`, `yahoo.fr`, `outlook.com`, `orange.sn`, etc.) sont refusées, comme un domaine déjà pris par une autre agence. La liste est dans le nouveau fichier `packages/auth/src/sso-domains.ts`.
- `packages/auth/src/auth.ts` : à la connexion SSO, un e-mail hors du domaine déclaré est refusé (hook `account.create`).

**Faille trouvée pendant la correction.** Depuis le navigateur, on pouvait appeler directement plusieurs routes Better Auth sans passer par les règles de rôle de Lokoto :
- `/api/auth/sso/register`, `update-provider` et `delete-provider` ;
- toutes les routes `/api/auth/organization/*` : retirer un membre, changer un rôle, inviter, supprimer l'agence.

Ces routes sont maintenant fermées par deux protections :
- La session design les désactive (`disabledPaths` et un garde `onRequest`, dans `packages/auth/src/guards.ts`). Elles répondent 404, ou 403 pour la gestion SSO quand l'inscription est ouverte.
- Les corrections de sécurité refusent en plus tout appel direct venu du navigateur, avec une réponse 403 (`hooks.before`).

L'API peut toujours les appeler elle-même, et le site ne s'en servait pas.

Depuis la fusion, `apps/api/src/sso/sso.service.ts` refuse toute configuration SSO quand l'inscription est ouverte. C'est une règle de la session design. Quand l'inscription est fermée, les règles de domaine décrites plus haut s'appliquent.

Tests : `apps/api/test/sso.spec.ts`, `apps/api/test/sso-direct.spec.ts` (qui accepte 403 ou 404), `packages/auth/test/sso-domains.spec.ts`.

Non testé de bout en bout : une vraie connexion SSO avec un fournisseur OIDC.

### F2 — Dépendances : corrigée pour les failles critiques

`bun audit` signalait 195 alertes, dont 10 critiques. Il en reste 89, dont 0 critique et 20 hautes.

Mises à jour :
- `next` 16.3.0 → 16.4.6 (`apps/app`, `packages/ui`) ;
- `better-auth` et `@better-auth/sso` 1.6.25 → 1.7.32 ;
- `zod` ^4.6.7 dans `apps/api` et `apps/agent` ;
- `@better-auth/cli`, qui n'est plus maintenu, est remplacé par le paquet `auth` 1.7.32, et le script `auth:generate` suit ce changement. Ce script n'a pas été essayé : sous Windows, il ne charge pas le client Prisma généré.

Le `package.json` de la racine impose aussi des versions corrigées (`overrides`) pour : `proxy-addr`, `multer`, `fast-uri`, `shell-quote`, `cross-spawn`, `dompurify`, `@xmldom/xmldom`, `brace-expansion`, `es-toolkit`, `source-map-js`, `body-parser`, `nanoid`, `lodash`, `effect`, `js-yaml`, `papaparse`, `systeminformation`, `@modelcontextprotocol/sdk`, `mysql2`.

Better Auth 1.7 a demandé un changement de code : `apps/api/src/mailbox/mailbox-token.service.ts` passe maintenant l'identifiant du compte (`accountId`) à `getAccessToken`.

Reste ouvert :
- des copies anciennes amenées par d'autres dépendances : `zod` 3.x, 4.1 et 4.4, `parse5` 7, `undici` 6 et 7 ;
- `deepmerge-ts` et `drizzle-orm`, qui ne servent pas à l'exécution.

Imposer une version pour ces paquets casserait les dépendances qui attendent une autre version majeure. Il faudra relancer `bun update` quand ces dépendances seront mises à jour. En attendant, la CI doit lancer `bun audit --audit-level=critical`. Le niveau `high` conseillé plus bas ne sera possible qu'une fois les 20 alertes hautes traitées.

### F3 — Demandes en ligne : corrigée en partie

Une agence ne peut pas avoir plus de 20 demandes en ligne en attente (contrat `DRAFT`, canal `ONLINE`). Au-delà, le site répond 429 avec le message : « L'agence a déjà beaucoup de demandes en attente. Appelez-la directement pour réserver. »

Fichiers : `apps/api/src/public-booking/booking-limits.ts` et `public-catalogue.service.ts`. Test : `apps/api/test/public-booking.spec.ts`.

La décision D1 est respectée : alerte après 2 h, pas d'annulation automatique.

À décider par vous, car ce sont des règles métier :
- ne plus bloquer le véhicule tant que l'agence n'a pas confirmé ;
- faire expirer les demandes non confirmées ;
- ajouter un captcha ;
- vérifier le numéro par un code SMS, en V2.

### F4 — Photos d'état des lieux : corrigée

Quand `BLOB_PRIVATE_READ_WRITE_TOKEN` est configuré, les photos vont dans le stockage privé, sous `inspections/<agence>/<uuid>.jpg` ou `.png`. Elles sont servies par `/api/files/inspection-photos/<agence>/<nom>`, et seulement à un membre connecté de la même agence. Tous les autres reçoivent une 404. Un état des lieux qui cite la photo d'une autre agence est refusé.

Sans stockage privé, les photos vont encore dans le stockage public. Les photos publiques déjà envoyées n'ont pas été déplacées.

Fichiers : `apps/api/src/inspections/*`, `apps/api/src/storage/private-files*.ts`. Test : `apps/api/test/inspection-photos.spec.ts`.

### F5 — Adresse IP : corrigée

Le relais (`apps/app/app/api/[...path]/route.ts`) passe par `forwardedClientAddress` (`packages/auth/src/client-ip.ts`) :
- il ne croit `x-real-ip` que sur Vercel ;
- ailleurs, il prend la dernière entrée de `x-forwarded-for`, celle qu'ajoute le proxy le plus proche ;
- la nouvelle variable optionnelle `CLIENT_IP_HEADER` permet de choisir un autre en-tête.

La variable `TRUSTED_PROXY` proposée plus haut n'a pas été créée : `CLIENT_IP_HEADER` la remplace. Test : `packages/auth/test/client-ip.spec.ts`.

### F6 — En-têtes de sécurité : corrigée

Dans `apps/app/next.config.ts` :
- `Content-Security-Policy` minimale : `frame-ancestors 'none'`, `base-uri 'self'`, `object-src 'none'` ;
- `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin` ;
- `Permissions-Policy` : la caméra n'est autorisée que pour le site lui-même ;
- `Strict-Transport-Security` ;
- `poweredByHeader` désactivé.

Reste à faire : une politique stricte pour les scripts, avec des nonces.

### F7 — Un seul secret : corrigée

Nouvelle variable optionnelle `IDENTITY_ENCRYPTION_KEY`, de 32 caractères au moins, déclarée dans `env.validation.ts` et `.env.example`. Sans elle, rien ne change. Avec elle, les nouveaux numéros de pièce sont chiffrés avec cette clé, et les numéros déjà chiffrés restent lisibles.

`identity:secure` rechiffre avec la première clé disponible : `PREVIOUS_IDENTITY_ENCRYPTION_KEY`, sinon `PREVIOUS_BETTER_AUTH_SECRET`, sinon `BETTER_AUTH_SECRET`.

Fichiers : `packages/db/src/identity-crypto.ts`, `apps/api/scripts/secure-identity.ts`. Test : `packages/db/test/identity-crypto.spec.ts`.

### F8 — Membre retiré : rien à corriger dans le code actuel

Lokoto n'a aucune fonction pour retirer un membre, et les routes Better Auth qui le permettaient sont maintenant fermées (voir F1). L'API relit le rôle en base à chaque requête.

Le jour où l'on ajoutera le retrait d'un membre, il faudra aussi supprimer ses sessions.

### F9 — Type de fichier : corrigée

À l'envoi d'une photo d'état des lieux ou d'un logo, l'API lit les premiers octets du fichier pour connaître son vrai type. Les pièces d'identité étaient déjà vérifiées ainsi.

### F10 — Configuration du relais : corrigée

En production, la réponse 502 dit seulement « Le service est momentanément indisponible. »

### F11 — Liens : corrigée

Nouveau fichier `apps/app/lib/safe-href.ts` : seuls les liens `http` et `https` sont acceptés. Il est appliqué :
- au lien du site web d'une fiche (`record-parts.tsx`) ;
- aux réseaux sociaux (`lib/social-links.ts`) ;
- aux sources renvoyées par l'agent (`agent-panel.tsx`), qu'une page web lue par l'agent pourrait piéger ;
- au lien Google (`google-connection.tsx`).

Test : `apps/app/lib/safe-href.test.ts`.

### F12 — Limite de débit : corrigée en partie

Un utilisateur peut produire au plus 30 documents toutes les 10 minutes : PDF de facture et de contrat, exports CSV des factures et de la rentabilité. Au-delà, l'API répond 429.

Le nouveau fichier `apps/api/src/crm/rate-limit.ts` sert aussi aux quotas de la page publique. Test : `apps/api/test/heavy-work-limit.spec.ts`.

Les envois de fichiers n'ont pas de limite de débit : `multer` limite déjà leur taille et leur nombre.

### F13 — Tables hors cloisonnement : pas de changement

La liste des fournisseurs SSO filtre déjà par agence, et c'est testé. Les routes organisation de Better Auth sont fermées (voir F1). Il reste à écrire les tests d'isolation pour `Member` et `Invitation`.

### Ce qui change pour les utilisateurs et les hébergeurs

- Un gérant ne peut plus déclarer un SSO pour un autre domaine que celui de son adresse e-mail.
- Les nouvelles photos d'état des lieux ont une adresse interne en `/api/files/...`.
- Au-delà de 20 demandes en ligne en attente, la page publique invite à appeler l'agence.
- Deux nouvelles variables optionnelles dans `.env.example` : `IDENTITY_ENCRYPTION_KEY` (avec `PREVIOUS_IDENTITY_ENCRYPTION_KEY`) et `CLIENT_IP_HEADER`.

### Incident pendant les corrections

Sous Windows, dans un dossier OneDrive, `bun install` a laissé une quarantaine de paquets vides dans `node_modules` : Prisma, `nestjs-trpc`, `nuqs`, `eve`, `zod`, `nitro`, etc. Ils ont été recopiés depuis le cache de Bun.

Si l'erreur « Cannot find module '@prisma/client/runtime/client' » ou « prisma/build/index.js » apparaît, relancer `bun install`, ou recopier les paquets depuis `~/.bun/install/cache`.

---

## Ce qui est bien fait

- **Cloisonnement des agences** : appliqué automatiquement par l'extension Prisma, avec des tests entre deux agences. Les failles trouvées au lot 1 sont corrigées.
- **Rôles** : chaque action sensible vérifie le rôle côté serveur (`assertAllowed`, `canChangeRole`, `canConfigureSso`), pas seulement en masquant un bouton.
- **Routes internes** (cron, synchronisation, taux) : protégées par `CRON_SECRET` avec une comparaison à temps constant. Elles refusent de tourner si le secret manque.
- **Pages publiques** : seulement trois procédures publiques, validation zod stricte, champ piège contre les robots.
- **Pièces d'identité** : fichiers privés servis après contrôle de session et d'agence ; numéros chiffrés en AES-256-GCM ; anonymisation qui supprime aussi les fichiers.
- **Journal d'audit** : impossible à modifier, grâce à un déclencheur Postgres.
- **HTML dangereux** : `dangerouslySetInnerHTML` n'est utilisé qu'avec des constantes du code, jamais avec une saisie.
- **Cookies** : `Secure` dès que l'adresse est en HTTPS, `HttpOnly`, `SameSite=Lax`.

## Comment garder l'application sûre dans le temps

1. **À chaque modification de dépendances** : `bun audit` dans la CI, avec un échec dès le niveau « high ».
2. **À chaque nouvelle procédure tRPC** : vérifier qu'elle a `AuthMiddleware` et un contrôle de rôle, et ajouter un test « Employé refusé » et un test « autre agence refusée ».
3. **À chaque nouveau fichier envoyé** : stockage privé par défaut, et vérification du contenu réel.
4. **À chaque nouvelle variable secrète** : un secret par usage, documenté dans `.env.example`.
5. **Une fois par trimestre** : relire ce document, relancer `bun audit`, et vérifier que le dépôt public ne contient aucun secret (par exemple avec `gitleaks`).
6. **Avant l'ouverture commerciale** : faire faire un test d'intrusion par un prestataire externe, sur une copie de la base sans vraies données.
