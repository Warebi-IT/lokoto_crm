# Design Lokoto : règles pour l'interface

## Système (interface v2)

Cette section prime sur le reste du document en cas d'écart.

Principe : une seule chose crie par écran, le véhicule est l'image, le reste se tait.

### Surfaces

Trois niveaux, sans filet ni ombre sur les cartes : le fond de page, le panneau, la
carte blanche.

| Token | Clair | Sombre | Usage |
| --- | --- | --- | --- |
| `--background` | `#eff3ec` | `#121414` | Fond de page |
| `--panel` | `#dfe8db` | `#2a2d2d` | Panneau, fond des véhicules, élément choisi dans une liste |
| `--card`, `--popover` | `#ffffff` | `#1e2020` | Cartes, champs, menus |
| `--muted`, `--secondary`, `--accent` | `#dfe8db` | `#2a2d2d` | Survol, bouton secondaire |
| `--foreground` | `#121414` | `#f5f7f5` | Texte |
| `--muted-foreground` | `#55605a` | `#a3aca6` | Texte secondaire |
| `--border` | `#e3e9e0` | `#343838` | Filet entre deux lignes d'une même carte |
| `--primary` | `#007a33` | `#007a33` | Carte forte et bouton principal, texte blanc |
| `--primary-text` | `#00692c` | `#6ddd81` | Liens et icônes vertes |
| `--brand` | `#008b3a` | `#008b3a` | Logo et cercle décoratif de la carte forte |
| `--highlight` | `#6ddd81` | `#6ddd81` | Étiquette sur la carte forte, compteur, onglet actif du téléphone ; texte `#121414` |
| `--ink` | `#121414` | `#f5f7f5` | Bouton d'action secondaire, filtre actif |
| `--ink-foreground` | `#ffffff` | `#121414` | Texte sur `--ink` |

`--input`, `--ring`, `--destructive` et les tons d'état restent ceux décrits plus bas.

### Règles

- Une carte forte verte par écran, jamais deux. Elle porte l'action attendue, avec un
  bouton blanc. Sur un écran qui a une carte forte, elle prime sur le bouton vert de
  l'en-tête.
- Barre latérale : sur le fond de page, sans fond noir. L'élément actif est une
  pastille blanche de 48 px, icône verte. L'agence et le compte sont en bas, dans un
  panneau. Pas d'en-tête de 64 px sur ordinateur : le titre de page prend sa place.
- Titres de page : 40/48 en 600, interlettrage -0.03em ; 32/40 sur téléphone. Titres de
  section : 20/32. Chiffre clé : 32/40 à 48/56 en Geist.
- Une phrase utile sous le titre, tirée des données (« 9 contrats, dont 1 à traiter et
  1 en retard »). Pas de description générale comme « Liste de clients ».
- Boutons, champs et onglets : 48 px partout. 40 px seulement dans un groupe segmenté.
- Rayons : 16 cartes, 8 images et champs, 999 boutons, pastilles et recherche.
- Espacement : grille de 8, avec 4 dans un composant. Le test de la grille doit passer.
- Pas de majuscules espacées ni de point vert devant les titres.
- Icônes Carbon. Pas d'emoji, de dégradé, de halo ni de verre dépoli.

### Véhicules

- `packages/ui/src/components/vehicle-illustration.tsx` dessine le véhicule.
- Choix du dessin : `marketCategory` d'abord (CITY_CAR et SEDAN berline, SUV suv,
  PICKUP pickup, MINIBUS minibus, UTILITY camion), sinon `type` (CAR berline,
  MOTORCYCLE moto, SCOOTER scooter, TRUCK camion, MINIBUS minibus).
- Couleur : `Vehicle.color`, en français ou en anglais, ramenée à une petite palette
  (blanc, noir, gris, rouge, bleu, vert, jaune, beige). Couleur inconnue : blanc.
  Variables `--vehicule` et `--vehicule-ombre`.
- Une photo ajoutée par l'agence remplace toujours le dessin, sur le même fond
  `--panel`, en `object-fit: cover`.
- Variante « absent » : silhouette grise à 16 %, pour un véhicule sorti.
- Décoratif (`aria-hidden`) quand le nom du véhicule est écrit à côté.

## Intention

Un comptoir clair et bien rangé. Fond légèrement teinté de vert, surfaces blanches, un
seul vert qui agit. L'écran se lit en plein soleil, au doigt, avec un client qui attend.
Pas d'effet décoratif : ni verre dépoli, ni halo, ni dégradé.

La hiérarchie vient de la température des surfaces (fond, panneau, blanc), pas des
ombres.

## Couleurs

Charte Lokoto : vert `#008b3a`, verts secondaires `#6ddd81` et `#31a550`, fonds
`#1e2020`, `#121414` et `#ffffff`, lumière `#00fe66`. Les autres valeurs ci-dessous en
sont dérivées pour l'interface.

| Token | Clair | Sombre | Usage |
| --- | --- | --- | --- |
| `--background` | `#f4f6f4` | `#121414` | Fond de page |
| `--muted`, `--secondary`, `--accent` | `#e9eeea` | `#2a2d2d` | Panneau, survol, en-tête de tableau |
| `--card`, `--popover` | `#ffffff` | `#1e2020` | Cartes, tableaux, menus, fenêtres |
| `--foreground` (et les `-foreground` de card, popover, secondary, accent) | `#121414` | `#f5f7f5` | Texte |
| `--muted-foreground` | `#5b635e` | `#a3aca6` | Texte secondaire |
| `--border` | `#dfe4e0` | `#343838` | Filets décoratifs |
| `--input` | `#7f8983` | `#7c8781` | Contour des champs, cases et boutons à contour |
| `--primary` | `#007a33` | `#007a33` | Bouton principal, avec texte blanc |
| `--primary-text` (nouveau) | `#007a33` | `#6ddd81` | Liens, icônes et textes verts |
| `--brand` (nouveau) | `#008b3a` | `#008b3a` | Logo et grands aplats de marque |
| `--ring` | `#007a33` | `#6ddd81` | Contour de focus |
| `--destructive` | `#b42318` | `#b42318` | Action irréversible, avec texte blanc |
| `--destructive-text` (nouveau) | `#b42318` | `#ff8a80` | Texte rouge (montant négatif, erreur) : le rouge plein ne fait que 2,49 sur une carte sombre |
| `--chart-1` à `--chart-5` | `#008b3a`, `#1d4ed8`, `#b45309`, `#6d28d9`, `#0e7490` | `#31a550`, `#8ab4ff`, `#ffb84d`, `#c4a7ff`, `#4cc3d9` | Graphiques |

Pourquoi `--primary` n'est pas exactement le vert de la charte : du texte blanc sur
`#008b3a` a un contraste de 4,42, sous le minimum de 4,5 (WCAG AA). `#007a33` atteint
5,48 et reste le même vert à l'œil.

Règles :

- Un seul bouton vert plein par écran ou par fenêtre : l'action attendue.
- `#31a550` et `#6ddd81` ne portent jamais de texte et ne sont jamais du texte sur fond
  clair.
- `#00fe66` sert uniquement de repère de l'élément actif sur la navigation sombre.
  Jamais sur fond clair, jamais en aplat.
- Le vert de marque ne signifie pas « réussi » : un état passe toujours par une pastille
  d'état.

## Navigation

Fond `#121414` dans les deux thèmes. Texte `#c9d0cb`. Élément actif : fond `#2a2d2d`,
texte blanc, icône `#6ddd81`, repère vertical de 4 px en `#00fe66`. Tokens `--sidebar-*`.

## États

Pastille : icône de 16 px, libellé, fond et texte du ton. La couleur ne porte jamais
l'information seule.

| Ton | Clair (texte sur fond) | Sombre (texte sur fond) |
| --- | --- | --- |
| neutral | `#4a524d` sur `#e9eeea` | `#c9d0cb` sur `#2a2d2d` |
| info | `#1d4ed8` sur `#e6eefc` | `#8ab4ff` sur `#1a2a48` |
| success | `#005c26` sur `#e3f3e8` | `#6ddd81` sur `#17351f` |
| warning | `#8a4b00` sur `#fdf0da` | `#ffb84d` sur `#3a2a10` |
| error | `#b42318` sur `#fce9e7` | `#ff8a80` sur `#43201d` |
| dispute | `#6d28d9` sur `#efe8fc` | `#c4a7ff` sur `#2f2447` |

Contrats : `DRAFT` warning, `RESERVED` info, `ACTIVE` success, `LATE` error,
`RETURN_CHECK` warning, `DISPUTE` dispute, `COMPLETED` neutral, `CANCELLED` neutral.
Véhicules : `AVAILABLE` success, `RESERVED` info, `RENTED` info, `MAINTENANCE` warning,
`OUT_OF_SERVICE` neutral, `STOLEN` error. Factures : `DRAFT` neutral, `ISSUED` info,
`PAID` success, `CANCELLED` neutral. Deux états de même ton ont des icônes différentes.

## Typographie

Poppins (400, 500, 600) pour toute l'interface. Geist avec `tabular-nums`, sous le nom
`font-numeric`, pour les montants, kilométrages, dates et numéros placés en colonne : les
chiffres de Poppins n'ont pas tous la même largeur et décaleraient les colonnes de FCFA.

| Rôle | Taille / interligne | Graisse |
| --- | --- | --- |
| Légende, pastille | 12 / 16 | 500 |
| Texte de l'application, boutons | 14 / 24 | 400, boutons 500 |
| Texte de la page publique, champs de saisie | 16 / 24 | 400 |
| Titre de carte | 16 / 24 | 600 |
| Titre de section | 20 / 32 | 600 |
| Titre de page | 24 / 32 | 600 |
| Chiffre clé, titre de page publique | 32 / 40 | 600 |

Interlettrage normal, sauf -0.02em à partir de 24 px. Jamais de texte sous 12 px. Texte
aligné à gauche, 60 caractères par ligne au maximum. Montants alignés à droite dans les
tableaux. Pas de titres tout en majuscules.

## Espacement : grille de 8

Toute distance est un multiple de 8 px. 4 px est la seule demi-mesure, réservée à
l'intérieur d'un composant (icône et libellé, titre et sous-titre).

| Valeur | Classe | Usage |
| --- | --- | --- |
| 4 | 1 | Icône et libellé, titre et sous-titre |
| 8 | 2 | Éléments d'un même groupe |
| 16 | 4 | Champs d'un formulaire, cartes d'une grille sur téléphone, marge de page sur téléphone |
| 24 | 6 | Intérieur des cartes (16 sur téléphone), cartes d'une grille, marge de page sur tablette |
| 32 | 8 | Entre deux sections de l'application, marge de page sur ordinateur |
| 48 | 12 | Entre deux sections de la page publique sur téléphone |
| 64 | 16 | Entre deux sections de la page publique sur ordinateur |

Pour padding, margin, gap et space, les seuls suffixes Tailwind permis sont 0, px, 1 et
les nombres pairs. Interdits : 0.5, 1.5, 2.5, 3, 3.5, 5, 7, 9, 11 et toute valeur entre
crochets. Les filets de 1 px et l'épaisseur du focus ne sont pas concernés.

L'espace à l'intérieur d'un groupe est toujours plus petit que l'espace autour de lui.

## Dimensions

| Élément | Souris | Tactile (`pointer-coarse`) |
| --- | --- | --- |
| Bouton, champ, onglet, bouton icône | 48 | 48 |
| Élément d’un groupe segmenté | 40 | 40 |
| Ligne de tableau | 48 | 56 |
| En-tête de l'application | aucun | 64 (téléphone) |

Page publique : 48 partout. Icônes de 16 ou 24 px, bibliothèque Carbon uniquement.
Largeur maximale : 1280 pour l'application, 1152 pour la page publique, 640 pour un
formulaire.

## Formes et surfaces

- Rayons : 4 cases à cocher, 8 champs, menus et images, 16 cartes, tableaux et fenêtres,
  999 boutons et pastilles.
- Cartes et tableaux : fond blanc, sans filet ni ombre (voir « Système »).
- Menus, listes et fenêtres : opaques, avec `shadow-md`. Pas de `backdrop-blur`, trop
  coûteux sur un téléphone d'entrée de gamme.
- Jamais de carte dans une carte : un sous-groupe est un panneau `--muted` ou un simple
  filet.

## Boutons

- primary : vert plein. outline : fond de carte et contour `--input`. ghost : sans fond.
  destructive : rouge plein, seulement dans la fenêtre de confirmation.
- Le libellé est un verbe et son objet : « Enregistrer le départ », pas « Valider ».
- En attente : le bouton garde sa largeur, affiche un indicateur et ne peut pas être
  cliqué deux fois.

## Comportements communs

- Chaque liste a quatre états dessinés : chargement (squelette de la même hauteur), vide
  (une phrase et l'action utile), erreur (ce qui s'est passé et « Réessayer »), rempli.
- Erreur de champ sous le champ, en français, sans code technique. Le focus va au premier
  champ en erreur.
- Une action irréversible ouvre une confirmation qui dit ce qui va se passer.
- Focus visible partout : contour de 2 px `--ring`, décalé de 2 px.
- Animations de 150 ms au plus, désactivées avec `prefers-reduced-motion`.
- Montants « 45 000 FCFA », dates JJ/MM/AAAA, heures HH:MM, heure de Dakar.

## Marque

- Application de l'agence : logo Lokoto dans la navigation, nom de l'agence dans
  l'en-tête.
- Page publique : nom et logo de l'agence en premier. Lokoto n'apparaît qu'en pied de
  page, « Propulsé par Lokoto ». Les couleurs restent celles de Lokoto.
- Logo : la version au trait continu, une voiture dont l'arrière forme un « l ». Vert
  `#008b3a` sur fond clair, `#6ddd81` sur la navigation sombre, noir sur aplat vert. Zone
  libre de 8 px au moins. Pas d'ombre portée.
