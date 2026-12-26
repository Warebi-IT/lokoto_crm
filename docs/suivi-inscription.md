# Suivi : inscription des entreprises et équipe

Branche `feat/lokoto-inscription`, partie de `fix/lokoto-interface-v2-finitions` (`8fe3274`).

## Point de départ

- check-types 13/13, lint 9/9.
- Tests : API 456 (un premier passage a donné 451 et 2 échecs, non reproduits), app 141, agent 209, auth 32, db 54, env 17, telemetry 61.
- Base locale : Postgres sur le port 55439, bases `lokoto_test` et `lokoto_vide`.

## Lots

- [x] A. Sécurité de la connexion
- [x] B. Connexion par code e-mail (serveur ; écrans au lot E)
- [ ] C. Inscription de l'entreprise
- [ ] D. Équipe
- [ ] E. Interface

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
