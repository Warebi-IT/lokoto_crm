# Branches supprimées

Rangement du 27/12/2026. Il reste quatre branches sur GitHub : `main`, `dev`, `dev-v1` et
`documentation`.

Rien n'est perdu :

- les 17 premières branches sont entièrement contenues dans `dev-v1` : leurs commits y sont
  toujours ;
- les 4 dernières ont des commits absents de `dev-v1`. Une étiquette `archive/<nom>` garde
  chacune d'elles sur GitHub.

Pour recréer une branche, lancez la commande de sa ligne depuis un clone à jour
(`git fetch origin --tags`).

| Branche | Dernier commit | Date | Auteur | Raison | Pour la recréer |
| --- | --- | --- | --- | --- | --- |
| `feat/lokoto-v1-lot1` | `5c4f8b1` feat: French interface, CFA francs, Dakar time and manager/employee permissions | 23/12/2026 | Moussa | Entièrement contenue dans `dev-v1` | `git push origin 5c4f8b18b0e3e69d6ae4318a1ac33aa21a161274:refs/heads/feat/lokoto-v1-lot1` |
| `feat/lokoto-v1-lot2` | `54b441b` feat: vehicle categories, tariffs and expiry alerts | 24/12/2026 | Moussa | Entièrement contenue dans `dev-v1` | `git push origin 54b441b019f6f21d12e75123b7716a895c333b70:refs/heads/feat/lokoto-v1-lot2` |
| `feat/lokoto-v1-lot2bis` | `7dc85d9` feat: agency contact details and marketplace preparation fields | 24/12/2026 | Moussa | Entièrement contenue dans `dev-v1` | `git push origin 7dc85d9fe17ae2e607c473e8b8de565a137039b9:refs/heads/feat/lokoto-v1-lot2bis` |
| `feat/lokoto-v1-lot3` | `1950b28` feat: client identity checks, suspension and no-show tracking | 24/12/2026 | Moussa | Entièrement contenue dans `dev-v1` | `git push origin 1950b2835872e4f552ce5ed75c19f562c850cf92:refs/heads/feat/lokoto-v1-lot3` |
| `feat/lokoto-v1-lot4` | `d1da18d` feat: booking states, departure rules, delivery, late returns and disputes | 24/12/2026 | Moussa | Entièrement contenue dans `dev-v1` | `git push origin d1da18d0642adb828fad780d8dbe9b0a181c0150:refs/heads/feat/lokoto-v1-lot4` |
| `feat/lokoto-v1-lot5` | `8c9976d` feat: invoices, deposit retentions, late fee approval and signed contracts | 24/12/2026 | Moussa | Entièrement contenue dans `dev-v1` | `git push origin 8c9976de9e355dd9f6c2237e0aa1ecf3ecd65405:refs/heads/feat/lokoto-v1-lot5` |
| `feat/lokoto-v1-lot6` | `30fe955` feat: agency indicators, results per vehicle with CSV export and charge categories | 24/12/2026 | Moussa | Entièrement contenue dans `dev-v1` | `git push origin 30fe955b4fb11e8e6c02636cedbd9aa3749c58d7:refs/heads/feat/lokoto-v1-lot6` |
| `feat/lokoto-v1-lot7` | `aa38f65` fix: french date picker and clean unavailable page on the public agency pages | 24/12/2026 | Moussa | Entièrement contenue dans `dev-v1` | `git push origin aa38f6520276fcc3e3710709ce0934a96987f402:refs/heads/feat/lokoto-v1-lot7` |
| `feat/lokoto-v1-lot8` | `6fce246` feat: audit log, archived records, encrypted identity numbers and automated acceptance tests | 25/12/2026 | Moussa | Entièrement contenue dans `dev-v1` | `git push origin 6fce24670eecd1c15c9e315d390f211b51244551:refs/heads/feat/lokoto-v1-lot8` |
| `feat/lokoto-design` | `34caa63` feat: finance by period with chart tables, availability cards and vehicle sheet photos and deadlines | 25/12/2026 | Moussa | Entièrement contenue dans `dev-v1` | `git push origin 34caa632bc770b4311da10f81b7ba92440daf276:refs/heads/feat/lokoto-design` |
| `feat/lokoto-interface-v2` | `53bde4a` docs: interface v2 report and screenshots | 25/12/2026 | Moussa | Entièrement contenue dans `dev-v1` | `git push origin 53bde4a71787c1f6eacaf0dc41b796915c54f9f2:refs/heads/feat/lokoto-interface-v2` |
| `feat/lokoto-inscription` | `95a6161` docs: sign-up report with test results, open points and the steps left to do by hand | 26/12/2026 | Moussa | Entièrement contenue dans `dev-v1` | `git push origin 95a61611e7d81eb4e551e03c3651f0cbe5a3508e:refs/heads/feat/lokoto-inscription` |
| `feat/lokoto-v1-design` | `f0d617e` docs: note that the sign-up migration is applied to Neon | 26/12/2026 | Moussa | Remplacée par `dev-v1`, qui la contient | `git push origin f0d617e42737caec3b1d41d66ce4c13c209eab1e:refs/heads/feat/lokoto-v1-design` |
| `fix/lokoto-interface-v2-finitions` | `8fe3274` docs: interface v2 report covers the finitions, captures redone on the fresh demo | 25/12/2026 | Moussa | Entièrement contenue dans `dev-v1` | `git push origin 8fe32748d8a4b45209e27af8fe91fc7808fbe423:refs/heads/fix/lokoto-interface-v2-finitions` |
| `fix/tenant-isolation` | `03d2771` fix: stop one agency acting on another agency's records | 23/12/2026 | Moussa | Entièrement contenue dans `dev-v1` | `git push origin 03d2771890bca0555cbe0ea66f931450abb90495:refs/heads/fix/tenant-isolation` |
| `design` | `6327981` feat(vehicle-catalog-importer): implement vehicle catalog importer with S3 integration and API for vehicle models | 20/09/2026 | yann-furrer | Travail de Yann, entièrement contenu dans `dev-v1` | `git push origin 63279813b456575139c0a344e41d3dca292712d4:refs/heads/design` |
| `lokoto_migration` | `5adb7d7` feat: add vehicle damage annotation editor component | 13/09/2026 | yann-furrer | Travail de Yann, entièrement contenu dans `dev-v1` | `git push origin 5adb7d7658dfa7e5ae062cb9df3a84d6b1146677:refs/heads/lokoto_migration` |
| `docs/lokoto-v1-gap-audit` | `a6c30f3` docs: describe multi-agency behaviour and audit the gap with the V1 specification | 23/12/2026 | Moussa | Ancienne version de documents mis à jour depuis sur `documentation` | `git push origin archive/docs/lokoto-v1-gap-audit:refs/heads/docs/lokoto-v1-gap-audit` |
| `test_youssoupha` | `efce61a` test Youssoupha | 20/09/2026 | youssoupha-marega | Un fichier de test d'une ligne | `git push origin archive/test_youssoupha:refs/heads/test_youssoupha` |
| `release` | `d585dc3` Merge pull request #90 from trycompai/main | 08/08/2026 | Lewis Carhart | Branche du projet d'origine : 7 fusions et un changement de version | `git push origin archive/release:refs/heads/release` |
| `release-please--branches--main--components--crm` | `64a5b46` chore(main): release 1.6.0 | 11/10/2026 | github-actions[bot] | Créée par un robot : numéro de version et journal des changements. Peut réapparaître seule | `git push origin archive/release-please--branches--main--components--crm:refs/heads/release-please--branches--main--components--crm` |
