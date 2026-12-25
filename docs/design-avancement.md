# Avancement design Lokoto (fichier de travail, à supprimer à la fin)

Worktree : `C:\Users\mouss\lokoto_design`, branche `feat/lokoto-design`, partie de
`feat/lokoto-v1-lot7` (`aa38f65`).

Base locale : Postgres 17 portable dans le scratchpad, port 55439, bases `lokoto_dev`
et `lokoto_test`. Le `.env` du worktree pointe `BDD_URL` sur `lokoto_dev`. Ne jamais
utiliser le `.env` du dépôt principal (Neon distant).

## Étapes

- [x] Organisation
- [x] 1 Fichiers privés (commit aac11b8)
- [x] 2 Fondations
- [x] 3 Marque, navigation, connexion
- [x] 4 Accueil, contrats, départ, retour
- [~] 5 Autres écrans (partiel)
- [x] 6 Page publique
- [ ] 7 Contrôle qualité
- [ ] 8 Rapport

## Décisions

- lot8 : aucun commit au-delà de lot7, travail non commité et en cours dans le dépôt
  principal (une autre session est active). Considéré non terminé : départ de lot7.
  Travail fait dans un worktree séparé pour ne pas toucher au répertoire de l'autre
  session. Le worktree est hors OneDrive.
- `BDD_URL` du `.env` principal désigne Neon : rien n'est lancé contre elle.
- Étape 1 : les PDF de contrat et de facture restent téléchargés par tRPC (base64),
  qui lit désormais le fichier privé s'il existe ; la route /api/files/contracts et
  /api/files/invoices existe aussi. Les anciens fichiers publics restent lisibles par
  la route (lecture serveur de l'adresse Blob) jusqu'à la migration.
- Étape 1 : R3 exige les photos de pièces quand le stockage privé est configuré (et
  non plus le stockage public).
- Étape 2 : espacements convertis par règle (padding vers le haut : 3→4, 5→6, 7→8 ;
  gap et marge : 5→4, 7→6 ; 0.5→1 ; 1.5 et 2.5→2), écrans non relus un par un.
- Étape 2 : badge par défaut neutre (plus vert plein). Spinner aux formes Comp AI
  remplacé par un cercle. Ombres de repos retirées.
- Étape 2 : icônes lucide restantes dans packages/ui (select, checkbox…) non
  remplacées par Carbon.
- Étape 3 : aucun SVG Lokoto dans le dépôt. Logo provisoire : carré #008b3a et « L »
  blanc tracé en chemin (pas en police, pour que le favicon ne dépende d'aucune
  police). Tout est dans packages/ui/src/components/logo.tsx ; les PNG et ICO de
  apps/app/public sont générés à partir du même chemin.
- Étape 3 : le nom de l'agence s'affiche tel quel dans l'en-tête (le suffixe « CRM »
  ajouté automatiquement est retiré ; agence sans nom → « Lokoto »).
- Étape 3 : connexion, inscription, code d'agence et page publique forcés en thème
  clair (forcedTheme de next-themes selon le chemin).
- Étape 3 : l'en-tête ne contient plus le bouton menu ni le logo (le logo est dans
  la barre). Le menu du compte garde le choix clair/sombre.
- Étape 3 : textes « CRM » de l'agent (anglais, hors périmètre de traduction)
  remplacés par « Lokoto ». Pied de page de la page d'accueil marketing : mention
  Comp AI et lien retirés.
- Étape 4 : accueil construit avec les requêtes existantes (liste des contrats
  DRAFT et LATE, planning du jour, échéances véhicules), sans changer l'API.
  Départs du jour = contrats DRAFT/RESERVED qui commencent aujourd'hui ; retours du
  jour = ACTIVE/LATE qui finissent aujourd'hui (heure de Dakar = UTC).
- Étape 4 : liste des contrats sans numéro ni solde dû (l'API de liste ne les
  renvoie pas) ; on affiche le montant total. La fiche affiche le solde restant dû
  (invoices.forContract.balanceCents, déjà existant).
- Étape 4 : la signature n'est pas bloquante pour le départ (l'API ne l'exige
  pas) : l'étape 4 l'indique « non signé » sans empêcher l'enregistrement.
- Étape 4 : les contrôles affichés aux étapes (client, caution) reprennent les
  règles de l'API pour les expliquer ; l'API reste seule juge et son message
  s'affiche en clair. La caution affichée est celle du contrat ; l'API prend le
  maximum avec la caution de la catégorie, d'où un refus possible affiché tel quel.
- Étape 4 : départ et retour passent par vehicleInspections.create (comme avant),
  dans une fenêtre en étapes plein écran sous 768 px, bouton fixe en bas.
- Étape 5 (partielle) : planning (vue par véhicule par défaut, barres de 32 px avec
  icône d'état, trait vert du jour, légende, liste du jour sous 768 px), flotte
  (grille ou tableau au choix, photo 3:2, icône du type sans photo, échéance la plus
  proche sur la carte), bandeau de suspension en tête de la fiche client, réglages
  en colonne de 640 px avec adresse de la page publique et « Copier le lien ».
  Non faits : finance (tableau des graphiques), disponibilité, fiche véhicule.
- Étape 5 : le planning n'a pas la photo du véhicule (la requête planning ne la
  renvoie pas). Les listes de clients n'affichent aucun numéro de pièce : rien à
  masquer. Factures : déjà conformes (TTC à droite).
- Étape 6 : page publique toujours claire (forcedTheme), largeur 1152 px. Bouton
  WhatsApp seulement si le numéro devient un numéro international valide
  (règles sénégalaises de normalizePhone reprises côté app, testées). Icône
  « Chat » de Carbon pour WhatsApp : Carbon n'a pas de logo WhatsApp.
- Étape 6 : images optimisées par next/image seulement pour les hôtes déjà
  autorisés (Blob, OVH) ; les autres restent « unoptimized » pour ne pas casser
  l'affichage. Seule la première image est prioritaire, les autres en différé.
- Étape 6 : titre et description de partage lus côté serveur sans cookie
  (publicBooking.agency) ; aucune donnée personnelle dans l'URL (dates et id du
  véhicule seulement, comme avant).
- Étape 6 : caution nulle côté API (pas de catégorie) affichée « à voir avec
  l'agence », 0 affiché « Sans caution ».
