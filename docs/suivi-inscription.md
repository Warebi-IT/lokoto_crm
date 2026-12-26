# Suivi : inscription des entreprises et équipe

Branche `feat/lokoto-inscription`, partie de `fix/lokoto-interface-v2-finitions` (`8fe3274`).

## Point de départ

- check-types 13/13, lint 9/9.
- Tests : API 456 (un premier passage a donné 451 et 2 échecs, non reproduits), app 141, agent 209, auth 32, db 54, env 17, telemetry 61.
- Base locale : Postgres sur le port 55439, bases `lokoto_test` et `lokoto_vide`.

## Lots

- [x] A. Sécurité de la connexion
- [x] B. Connexion par code e-mail (serveur ; écrans au lot E)
- [x] C. Inscription de l'entreprise (serveur, mise en ligne, pages légales ; formulaire au lot E)
- [x] D. Équipe
- [x] E. Interface

## Décisions

- Reconnexion Google : `account.updateAccountOnSignIn: false`. Better Auth écrase sinon `scope` et `accessToken` avec ceux de la connexion (identité seulement), et la synchronisation perdrait l'accord Gmail. `linkSocial` met toujours le compte à jour : il passe par une autre branche du callback.
- Connexion Google et Microsoft : plus aucune liste de droits, Better Auth demande seulement ses valeurs par défaut (openid, email, profile ; pour Microsoft aussi User.Read et offline_access). Gmail, Agenda et Outlook passent par `linkSocial` depuis Paramètres > Connexions.
- Routes natives : `disabledPaths` liste les 35 routes `/organization/*`, la gestion SSO et SAML, et les routes email-otp inutilisées. Un plugin `onRequest` (`packages/auth/src/guards.ts`) refuse en plus tout chemin sous `/organization` et `/sso/saml2` (chemins à paramètre), Microsoft et SSO quand l'inscription est ouverte, et toute adresse de retour qui n'est ni un chemin interne ni l'origine de l'application. Il ne voit que les requêtes HTTP : les appels `auth.api.*` passent.
- `/join` reste l'adresse de la personne sans entreprise ; son contenu est complété au lot D.
- `ssoCallbackBase` lit l'URL de l'API à l'appel (`currentApiUrl`), pour que les tests du paquet auth ne dépendent plus de leur ordre de chargement.
- Test instable : `auth.e2e.spec.ts` dépasse parfois son délai de démarrage quand toute la suite de l'API tourne ; il passe seul. C'était déjà le cas au départ.
- Test remplacé : `packages/auth/test/organization.integration.spec.ts` testait le code d'entreprise, supprimé. Il teste maintenant qu'aucune entreprise n'est créée pour un compte sans appartenance.
- Code e-mail : plugin `email-otp` (6 chiffres, 10 minutes, 5 essais, haché). Les limites (3 par adresse en 15 minutes, 10 par IP en une heure, clés hachées) sont appliquées avant la génération du code, dans le garde HTTP. L’envoi part en arrière-plan et seulement pour un compte existant ou autorisé : la réponse est identique dans tous les cas.
- Service d’envoi commun : `packages/auth/src/mail.ts` (`sendMail`, `mailConfigured`, `setMailSender` pour les tests). `NotificationService` l’utilise. Sans Resend, `/email-otp/*` répond 404 et `signInOptions.emailCode` vaut `false`.
- Test complété : `auth.e2e.spec.ts` vérifie la réponse exacte de `signInOptions`, qui a un champ `emailCode` de plus.
- Migration additive `20270101000000_lokoto_self_sign_up` : statut de vérification et motif, acceptation des conditions (date, version, auteur), 7 actions d’audit. Les agences dont la page ou la marketplace était active passent `VALIDEE`. Pas d’index unique partiel pour « une invitation active par adresse » : Prisma le verrait comme un écart de schéma ; la règle est tenue par un verrou dans le service (lot D).
- L’organisation n’a pas de colonne devise ni fuseau : FCFA et l’heure de Dakar sont déjà les valeurs de toute l’application. La création fixe la TVA à 18 % (valeur par défaut de la colonne).
- `workspaceSlug` évitait déjà une adresse réservée en ajoutant `-crm` (« Inscription » donne `inscription-crm`). Je l’ai gardé ; la liste réservée est étendue.
- `agency:verify` : statuts acceptés `VALIDEE`, `REFUSEE` (retour à `NON_DEMANDEE`, motif obligatoire) et `SUSPENDUE`. Pas de garde « base locale » dans le code : l’équipe Lokoto en aura besoin sur la vraie base, d’où l’affichage de l’hôte et la confirmation. Je ne l’ai lancé que sur `lokoto_vide`. `bun run --filter=api agency:verify` ne transmet pas la saisie au script : la commande documentée est `bun run agency:verify` à la racine.
- I8 appliqué aussi dans `bookableWhere` pour la page d’agence (`publicPageEnabled` et `VALIDEE`), pas seulement dans `agencyBySlug` : un appel direct au service ne voit rien non plus.
- Pages `/conditions` et `/confidentialite` : sommaire et « Texte à compléter », bandeau « en cours de rédaction » tant que `LEGAL_TEXTS_READY` vaut `false`.
- Fixtures mises à jour (règle non affaiblie) : `public-booking.spec.ts`, `marketplace-prep.spec.ts` et `recette/fixture.ts` créent leurs agences `VALIDEE`, puisqu’elles activent la page publique ou la marketplace.
- Tests du lot C : `apps/api/test/workspace-creation.spec.ts`, 19 tests (règles I2, I3, création simultanée, adresses, quota IP, isolation, mise en ligne, refus avec motif, I9 nom et NINEA, suspension, migration).
- Lot D : invitations dans `apps/api/src/team` (routeur `team`). Une invitation expirée mais encore « pending » est annulée quand on réinvite la même adresse. Le quota de 20 par jour compte les envois et les renvois.
- Retrait d’accès : personne ne peut retirer son propre accès, ce qui empêche aussi le dernier propriétaire de partir. Toutes les sessions de la personne sont supprimées (une personne n’a qu’une entreprise en V1).
- La colonne « Agent de recherche » n’apparaît que si `AGENT_BRIDGE_SECRET` est défini (`workspace.get.researchAgent`) : sans pont, l’agent ne peut pas tourner.
- Carbon n’a pas de logo WhatsApp : « Partager sur WhatsApp » utilise l’icône `Chat`, comme le bouton WhatsApp de la fiche client.
- `/sign-in?next=` accepte un chemin interne vérifié par `safeReturnPath` ; le garde du serveur refuse en plus toute adresse de retour externe. La page d’invitation s’en sert.
- Message « Saisissez le code de votre agence » (ancien code d’entreprise) remplacé par « Votre compte n’est rattaché à aucune entreprise. » dans `AuthMiddleware` et `TenantInterceptor`.
- `auth.e2e.spec.ts` : le `beforeAll` qui démarre toute l’application a maintenant 30 s au lieu des 5 s par défaut. Il dépassait le délai à chaque passage de la suite complète. Aucune assertion n’a changé.
- Tests du lot D : `apps/api/test/team.spec.ts`, 16 tests (envoi, doublon, quota, renvoi, annulation, autre entreprise, acceptation avec inscription fermée, mauvaise adresse, adresse non vérifiée, expirée, annulée, utilisée, double acceptation, déjà membre, retrait refusé, retrait effectif pour tRPC et fichiers, contrats conservés).
- Lot E : `/inscription` (présentation, choix du compte, connexion avec `?etape=connexion`), `/inscription/entreprise`, écran du code, `/sign-in` refait sur les mêmes moyens (`SignInMethods`), carte « Premiers pas ». Images des bénéfices : captures WebP de l’agence de démo locale (environ 40 Ko chacune), sans personne réelle.
- `signUpOpen` est dans `packages/auth/src/sign-up-open.ts`, sans import de la base, pour que `proxy.ts` puisse s’en servir.
- Un compte créé par code n’a pas de nom : `user.create.before` prend la partie avant « @ » (`nameFromEmail`), pour que l’accueil et le journal d’audit n’affichent jamais un nom vide.
- Premiers pas : « Inviter un membre » compte comme fait dès qu’une invitation est en attente. Masquage par navigateur (`localStorage`), pas en base : aucune nouvelle colonne.
- Page d’invitation : une personne déjà connectée ne voit plus « Connectez-vous avec l’adresse… », seulement le rôle proposé.
- `/join` avec une adresse autorisée : « Votre adresse peut créer l’espace de votre entreprise », sans mention d’une invitation.
- Google : pas testable en local (aucune application OAuth). Tous les parcours ont été faits avec le code e-mail et une boîte de réception factice (le lanceur local remplace l’envoi Resend par l’écriture dans un fichier).
