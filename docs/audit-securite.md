# Audit de sécurité de Lokoto

Date : 26 décembre 2026. Branche auditée : `feat/lokoto-v1-design` (commit `e0da645`).

Ce document décrit les failles trouvées en lisant le code, puis la façon de corriger chacune. Aucun code n'a été modifié pour cet audit. Aucun test d'attaque n'a été lancé contre la base Neon.

## Résumé

| N° | Faille | Gravité | Effort de correction |
| --- | --- | --- | --- |
| F1 | Un gérant peut déclarer un fournisseur SSO pour n'importe quel domaine et prendre le compte d'un autre utilisateur | Critique | Faible |
| F2 | Dépendances avec des failles publiques (Next.js, Better Auth, etc.) | Critique | Faible à moyen |
| F3 | Les demandes en ligne peuvent bloquer toute la flotte d'une agence | Haute | Moyen |
| F4 | Photos d'état des lieux et logos stockés en accès public | Moyenne | Moyen |
| F5 | L'adresse IP du client peut être falsifiée hors de Vercel | Moyenne | Faible |
| F6 | Aucun en-tête de sécurité sur le site | Moyenne | Faible |
| F7 | Un même secret sert à tout (sessions, chiffrement, signature d'IP) | Moyenne | Moyen |
| F8 | Un employé retiré garde l'accès quelques minutes | Faible | Faible |
| F9 | Le type d'un fichier envoyé n'est pas vérifié sur son contenu | Faible | Faible |
| F10 | Le message d'erreur du relais expose l'adresse interne de l'API | Faible | Très faible |
| F11 | Les liens « site web » ne vérifient pas le protocole | Faible | Très faible |
| F12 | Les procédures privées n'ont pas de limite de débit | Faible | Moyen |
| F13 | Membres, invitations et fournisseurs SSO hors du cloisonnement automatique | Information | Faible |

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
