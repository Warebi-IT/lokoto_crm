# Documentation de Lokoto

Cette branche ne contient que des documents : rapports, audits, maquettes, captures, plans
et spécification métier. Le code est sur la branche `dev-v1`, qui n'a pas d'historique
commun avec celle-ci.

Les documents utiles pour écrire du code restent sur `dev-v1` : `README.md`, `AGENTS.md`,
`CONTRIBUTING.md` et le dossier `docs/` (api, design, environment, setup, currency, agent,
agent-panel, lokoto, telemetry). Les liens vers ces fichiers pointent vers GitHub.

## Spécifications

- [specification-metier.docx](specifications/specification-metier.docx) : cas d'usage et contraintes des loueurs au Sénégal.
- [lokoto-v1-ecarts.md](specifications/lokoto-v1-ecarts.md) : écarts entre la spécification et le code, et décisions prises.

## Rapports

- [rapport-design.md](rapports/rapport-design.md) : design Lokoto et fichiers privés.
- [rapport-interface-v2.md](rapports/rapport-interface-v2.md) : interface v2, avec les finitions.
- [rapport-inscription.md](rapports/rapport-inscription.md) : inscription des entreprises et gestion de l'équipe.
- [suivi-inscription.md](rapports/suivi-inscription.md) : suivi de l'inscription et de l'équipe.
- [lokoto-design-fusion.md](rapports/lokoto-design-fusion.md) : fusion du design avec les lots V1, corrections de sécurité.

## Audits

- [audit-securite.md](audits/audit-securite.md) : failles trouvées, corrections faites et restantes.

## Maquettes

- [PROMPT.md](maquettes/PROMPT.md) : consignes données pour l'interface v2.
- [ecrans/](maquettes/ecrans/) : 11 maquettes HTML (accueil, contrats, flotte, clients, finance, page agence, téléphone).
- [images/](maquettes/images/) : les mêmes 11 écrans en PNG.
- [vehicules/](maquettes/vehicules/) : dessins des véhicules en SVG.

## Captures

- [interface-v2/](captures/interface-v2/) : 64 captures de l'interface v2.
- [inscription/](captures/inscription/) : 38 captures de l'inscription.

## Plans

- [crm-plan-complet-2026-10.md](plans/crm-plan-complet-2026-10.md) : plan du CRM d'origine, version complète d'octobre 2026 (ancien `docs/crm-plan.md`).
- [crm-plan-premier-jet-2026-07.md](plans/crm-plan-premier-jet-2026-07.md) : premier jet du même plan, juillet 2026 (ancien `docs/plan/crm-plan.md`).
- [dynamic-fields.md](plans/dynamic-fields.md) : champs dynamiques, conception.
- [dynamic-fields-build.md](plans/dynamic-fields-build.md) : champs dynamiques, construction.
- [gmail-calendar-plan.md](plans/gmail-calendar-plan.md) : Gmail et Agenda.
- [contact-intelligence-agent.md](plans/contact-intelligence-agent.md) : agent d'analyse des contacts.
- [people-enrichment-agent.md](plans/people-enrichment-agent.md) : agent d'enrichissement des personnes.

## Branches supprimées

- [BRANCHES.md](BRANCHES.md) : les branches supprimées lors du rangement, et comment en recréer une.

## Anciens chemins

Les documents citent parfois leur ancien emplacement dans le texte. Correspondance :

| Ancien chemin sur la branche de code | Ici |
| --- | --- |
| `docs/rapport-*.md`, `docs/suivi-inscription.md`, `docs/lokoto-design-fusion.md` | `rapports/` |
| `docs/audit-securite.md` | `audits/` |
| `docs/lokoto-v1-ecarts.md`, le fichier Word à la racine | `specifications/` |
| `docs/maquettes/` | `maquettes/` |
| `docs/captures-interface-v2/`, `docs/captures-inscription/` | `captures/interface-v2/`, `captures/inscription/` |
| `docs/crm-plan.md`, `docs/plan/` | `plans/` |

Les originaux restent dans l'historique de `dev-v1` jusqu'au commit qui les a retirés.

## Pourquoi deux fichiers `vercel.json`

Vercel construit chaque branche envoyée sur GitHub. Cette branche n'a pas de code : la
construction échouerait. `apps/app/vercel.json` et `apps/api/vercel.json` contiennent
seulement `{"git":{"deploymentEnabled":false}}`, ce qui dit à Vercel de ne pas déployer
cette branche. Ils ne servent à rien d'autre.
