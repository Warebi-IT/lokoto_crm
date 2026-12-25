# Avancement design Lokoto (fichier de travail, à supprimer à la fin)

Worktree : `C:\Users\mouss\lokoto_design`, branche `feat/lokoto-design`, partie de
`feat/lokoto-v1-lot7` (`aa38f65`).

Base locale : Postgres 17 portable dans le scratchpad, port 55439, bases `lokoto_dev`
et `lokoto_test`. Le `.env` du worktree pointe `BDD_URL` sur `lokoto_dev`. Ne jamais
utiliser le `.env` du dépôt principal (Neon distant).

## Étapes

- [ ] Organisation (en cours)
- [ ] 1 Fichiers privés
- [ ] 2 Fondations
- [ ] 3 Marque, navigation, connexion
- [ ] 4 Accueil, contrats, départ, retour
- [ ] 5 Autres écrans
- [ ] 6 Page publique
- [ ] 7 Contrôle qualité
- [ ] 8 Rapport

## Décisions

- lot8 : aucun commit au-delà de lot7, travail non commité et en cours dans le dépôt
  principal (une autre session est active). Considéré non terminé : départ de lot7.
  Travail fait dans un worktree séparé pour ne pas toucher au répertoire de l'autre
  session. Le worktree est hors OneDrive.
- `BDD_URL` du `.env` principal désigne Neon : rien n'est lancé contre elle.
