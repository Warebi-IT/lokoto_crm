# Lokoto V1 : écarts entre la spécification et le code

État du code : relevé initial sur `ac571e6` (branche `dev`) le 23 décembre 2026, mis à jour après le lot 8 le 25 décembre 2026. Les sections 8 à 11 gardent le relevé du lot 0.

Référence : les extraits de la spécification V1 fournis avec le lot 0 (sections 3 à 6,
règles R1 à R15, recette T1 à T15, valeurs par défaut). Les sections 1, 2, 7 à 9 et 11,
auxquelles les extraits renvoient, n'ont pas été fournies.

**Statut.** Couvert : le besoin est tenu. Partiel : une partie existe. Absent : rien.
« Vérifié » signale un comportement reproduit sur une base Postgres locale en appelant les
services, sans passer par l'interface. Le reste vient de la lecture du code.

## 1. Décisions et points ouverts

### Décisions du 23 décembre 2026

Elles priment sur les extraits et sur les valeurs par défaut.

| N° | Sujet | Décision |
| --- | --- | --- |
| D1 | Demande non confirmée | Simple alerte à l'agence après 2 h, pas d'annulation automatique |
| D2 | Retard | 2 h de tolérance, puis une journée entière par jour entamé |
| D3 | Chauffeur | L'option reste en V1 comme supplément de prix (R4, T5). Ni fiche ni planning chauffeur |
| D4 | Réservation et contrat | `RentalContract` est étendu avec les statuts manquants, sans deuxième table. Un blocage éventuel est à expliquer dans le plan du lot 4, avant de coder |
| D5 | Décompte du retard | Les journées se comptent depuis l'heure de retour prévue (25 h de retard = 2 jours) ; la tolérance de 2 h sert seulement à décider s'il y a retard |

**R2 adaptée (D1).** Une demande venue de la fenêtre client est créée `EN_ATTENTE` et bloque
le véhicule. `expire_le` = création + [2 h], à partir de l'ouverture de l'agence si elle est
fermée. Passé ce délai, le système alerte l'agence ; la demande reste `EN_ATTENTE` et bloque
toujours le véhicule, jusqu'à confirmation ou refus par un employé. Une demande oubliée
immobilise donc le véhicule sans limite de durée.

**T3 adapté (D1).** Étant donné une demande `EN_ATTENTE` non traitée après le délai, quand la
tâche planifiée s'exécute, alors l'agence est alertée, la demande reste `EN_ATTENTE` et le
véhicule reste bloqué.

Par conséquence, le motif `EXPIRATION`, le code `DEMANDE_EXPIREE`, la transition
d'expiration par le système (section 4 de la spec) et l'e-mail d'expiration au client
(CLI-05) ne servent plus.

**R8 adaptée (D2).** Le système passe un contrat `EN_COURS` en `EN_RETARD` quand l'heure
dépasse la fin de la réservation de plus de [2 h]. Chaque journée entamée de retard est
facturée au tarif journalier.

**T8 adapté (D2).** Étant donné un contrat `EN_COURS` dont la fin dépasse de 2 h 01, quand la
tâche planifiée s'exécute, alors il passe à `EN_RETARD` et le tableau de bord le signale.

### Points encore ouverts

| Sujet | Question | Proposition |
| --- | --- | --- |
| Conducteur additionnel | « Géré » par défaut, absent du modèle, des règles et des modules de la spec | Rattachement existant gardé (`RentalContractDriver`) ; contrôles R3 sur le locataire seulement, à préciser |
| TVA | Prix saisis TTC à 18 %, alors que la facture définit TTC = HT + TVA | Résolu au lot 5 : HT calculé à partir du TTC, arrondi au franc |
| Codes d'erreur | Section 5 : 422 pour toute règle, dont `AGENCE_INTERDITE` (R15). T12 attend 404, T13 attend 403 | Appliqué : 404 pour une autre agence, 403 pour un rôle, 422 avec code pour une règle (T12, T13) |
| Machine d'états | Annoncée à « 11 transitions », le tableau en liste 12 | Prendre le tableau comme référence |

## 2. Modèle de données (section 3)

État après le lot 8. **Écart accepté** : la technique du code prime (noms anglais,
`cuid`, une seule entité pour réservation et contrat) ; le besoin métier est tenu.
**Reporté** : hors V1 par la spécification ou par décision. **Reste** : besoin V1 non
tenu, avec sa justification.

| Entité de la spec | Statut | Équivalent dans le code | Constat |
| --- | --- | --- | --- |
| Agence | Couvert | `Organization` | Adresse, ville, quartier, téléphone, horaires, NINEA, RCCM, TVA, frais de livraison, page publique (`publicPageEnabled`), préparation marketplace |
| Utilisateur | Écart accepté | `User` et `Member` | `owner` et `admin` = Gérant, `member` = Employé (`packages/auth/src/permissions.ts`). Le client n'est pas un utilisateur : `ClientAccount` en V2. Matricule, date d'embauche, `actif` absents : non utilisés par une règle V1 |
| Client | Couvert | `Contact`, `ContactDocument` | Pièce, permis, vérification, suspension, absences, téléphone unique par agence (lot 3). Numéros chiffrés et masqués, fichiers privés, consentement, anonymisation, archivage (lot 8). Nom de famille et téléphone restent facultatifs à la saisie en agence (écart accepté : la demande en ligne les exige) |
| CategorieVehicule | Couvert (lot 2) | `VehicleCategory` | Tarif journalier, caution, supplément chauffeur, kilométrage inclus |
| Vehicule | Couvert | `Vehicle` | Catégorie, échéances (assurance, visite technique, vignette), photos, archivage (lot 8). Écart accepté : année de 1950 à 2100 |
| Maintenance | Écart accepté | `MaintenanceRecord` | `SCHEDULED`, `REPAIR`, `ACCIDENT` pour préventive, corrective, sinistre ; `blocksAvailability` rend le véhicule indisponible |
| Reservation | Couvert (D4) | `RentalContract` | Statuts, lieux de remise et de retour, vol, adresse, suppléments, code de motif, canal, code de suivi, consentement |
| ContratLocation | Couvert (lots 4, 5) | `RentalContract` | Signature tactile, conditions figées, PDF, `signedAt`. Écart accepté : pas de numéro de contrat séquentiel, seules les factures sont numérotées (R11) |
| EtatDesLieux | Couvert (lot 8) | `VehicleInspection` | Départ et retour, photos (4 exigées au départ quand le stockage est configuré). Écart accepté : carburant en cinq niveaux |
| Paiement | Couvert (lot 5) | `Payment` | Types et modes du marché sénégalais, référence obligatoire pour Wave et Orange Money, verrou après facture |
| Facture | Couvert (lot 5) | `Invoice`, `InvoiceLine`, `InvoiceSequence` | Numérotation continue, avoirs, TVA, mentions figées (`parties`) |
| JournalAudit | Couvert (lot 8) | `AuditLog` | Qui, quoi, quand, avant et après ; lecture par le Gérant ; table protégée en écriture par un déclencheur Postgres |

| Exigence transverse | Statut | Constat |
| --- | --- | --- |
| Identifiants UUID | Écart accepté | `cuid` partout ; Better Auth génère ses propres identifiants |
| `agency_id` sur toutes les tables métier | Couvert | `organizationId` et `TENANT_MODELS` ; `ContactDocument` et `AuditLog` ajoutés au lot 8. Les tables enfants sans colonne (`RentalContractDriver`, paliers kilométriques, pièces d'incident) passent par leur parent, contrôlé au lot 1 |
| Montants entiers en FCFA | Écart accepté | `Decimal(14,2)` en base, XOF affiché sans décimales par `packages/db/src/currency.ts` |
| `PaymentProvider` | Couvert (interface) | `apps/api/src/payments/payment-provider.ts` ; aucun prestataire branché en V1 |

| Énumération | Statut |
| --- | --- |
| Role, StatutContrat, StatutReservation | Écart accepté : rôles Better Auth, un seul statut `RentalContractStatus` (D4) |
| TypeFacture, StatutFacture, LieuRemise | Couvert : `InvoiceKind`, `InvoiceStatus`, `HandoverPlace` |
| StatutVehicule | Couvert, plus `RESERVED` et `STOLEN` |
| TypeCarburant | Reste : pas de `HYBRIDE`. Justification : ajout d'une valeur sans règle associée, à faire avec la prochaine migration véhicule |
| TypeEDL, TypePaiement, ModePaiement, StatutPaiement, TypeMaintenance | Écart accepté : valeurs anglaises équivalentes |

## 3. Machine d'états (section 4)

**Fait au lot 4.** `RentalContract` porte les huit états (D4). Les valeurs en base restent
`DRAFT` (En attente), `RESERVED` (Confirmée), `ACTIVE` (En cours), `LATE`, `RETURN_CHECK`,
`DISPUTE`, `COMPLETED` (Clôturée) et `CANCELLED`. La table des transitions est dans
`packages/db/src/rental-status.ts` ; toute autre transition renvoie `TRANSITION_INTERDITE`,
et chaque changement écrit une activité. `ANNULEE` et `CLOTUREE` sont définitifs, y compris
pour le gérant. Depuis le lot 8, une annulation s'inscrit aussi au journal d'audit.

## 4. Règles de gestion (section 5)

Les règles renvoient un code stable (`data.ruleCode`, HTTP 422).

| Règle | Statut | Constat |
| --- | --- | --- |
| R1 Pas de chevauchement | Couvert (lot 4) | Verrou sur le véhicule pendant le contrôle : `VEHICULE_INDISPONIBLE`. Un véhicule en retard reste indisponible |
| R2 Alerte sur une demande non confirmée (D1) | Couvert (lots 4, 7) | « Demandes à traiter » avec alerte après 2 h, e-mail au gérant à la demande si Resend est configuré. Reste : alerte par e-mail à l'échéance des 2 h, liée aux e-mails (issue #9) |
| R3 Client vérifié avant départ | Couvert (lot 3) | `CLIENT_NON_VERIFIE`, `PERMIS_EXPIRE`, `CLIENT_SUSPENDU`. Photos des pièces exigées seulement si le stockage est configuré |
| R4 Montant estimé | Couvert (lot 4) | Jours × tarif de catégorie, plus chauffeur et livraison (T5). Pas de remise : la spécification n'en définit pas le calcul |
| R5 Caution avant départ | Couvert (lots 4, 5) | `CAUTION_MANQUANTE`, dérogation motivée du gérant, auditée au lot 8 |
| R6 Conditions du départ | Couvert (lots 4, 5, 8) | Caution, dates, client, véhicule, signature, 4 photos (`PHOTOS_MANQUANTES`, si le stockage est configuré) |
| R7 Retour | Couvert (lot 4) | Seul un véhicule parti revient, kilométrage contrôlé, passage par `CONTROLE_RETOUR`, état des lieux de retour |
| R8 Retard (D2, D5) | Couvert (lots 4, 5) | Tâche planifiée, une journée par jour entamé, pénalité validée par le gérant (`PENALITE_A_VALIDER`), décision auditée |
| R9 Annulation | Couvert | Motif obligatoire et codé, compteur d'absences, refus de la demande en ligne à 3 absences (T14). L'annulation par le client n'existe pas en V1 (pas de compte client) |
| R10 Litige | Couvert (lot 5) | Caution retenue et déduite de la facture, clôture par le gérant, auditée |
| R11 Facturation | Couvert (lot 5) | Numérotation continue, `FACTURE_VERROUILLEE`, avoir audité |
| R12 Livraison à l'aéroport | Couvert (lot 4) | `VOL_MANQUANT`, frais fixes par agence |
| R13 Véhicule | Partiel | Assurance échue : véhicule non réservable ; échéances signalées à l'écran. Reste : le kilométrage peut baisser par la fiche véhicule. Justification : la correction d'une saisie erronée doit rester possible ; à trancher (verrou ou correction auditée) |
| R14 Liste noire | Couvert (lot 3) | Suspension posée et levée par le Gérant, levée auditée |
| R15 Isolation et audit | Couvert (lots 1, 8) | `tenantScope` sur toutes les tables métier, 404 pour une autre agence (T12), journal d'audit |

## 5. Modules (section 6)

| ID | Statut | Constat |
| --- | --- | --- |
| SEC-01 Authentification | Écart accepté | Google, Microsoft, SSO, sessions de 7 jours ; le code prime sur la technique |
| SEC-02 Mot de passe oublié | Sans objet | Pas de mot de passe (SEC-01) |
| SEC-03 Employés | Couvert | Rôles, dernier `owner` protégé, arrivée par code d'entreprise, changement de rôle audité. Invitation par e-mail : liée à l'issue #9 |
| SEC-04 Agence | Couvert | Coordonnées, horaires, TVA, NINEA, RCCM, logo |
| CRM-01 Fiche client | Couvert | Recherche par nom, e-mail et téléphone. Le numéro de permis n'est plus cherchable : il est chiffré (lot 8) |
| CRM-02 Vérification des pièces | Couvert (lot 3) | Une modification repasse à non vérifié, sauf si le numéro est inchangé |
| CRM-03 Historique client | Partiel | Activités et contrats de la fiche. Reste : onglets paiements et litiges, total dépensé. Justification : lecture seule, sans règle, à faire avec l'écran client V2 |
| CRM-04 Liste noire | Couvert (lot 3) | Voir R14 |
| CRM-05 Profil client | Reporté | Suppose un compte client (`ClientAccount`) : V2 |
| FLO-01 Véhicules | Couvert | Liste filtrée côté serveur, fiche, photos, archivage, modification réservée au Gérant |
| FLO-02 Catégories et tarifs | Couvert (lot 2) | Changement de tarif audité |
| FLO-03 Planning | Couvert | Vues semaine et mois |
| FLO-04 Maintenance | Couvert | `blocksAvailability` retire le véhicule de la disponibilité |
| FLO-05 Alertes d'échéances | Partiel | Bandeau à l'écran (`vehicles.expiring`). Reste : e-mail, lié à l'issue #9 |
| RES-01 Disponibilité | Couvert (lots 2, 4) | Tarif et caution de la catégorie, assurance échue exclue ; le montant se calcule à la création (R4) |
| RES-02 Créer | Couvert (lot 4) | Options, montant issu de la catégorie |
| RES-03 Demandes à traiter | Couvert (lot 4) | |
| RES-04 Modifier | Couvert, avec écart | Dates revérifiées et montant recalculé. Après le départ, début, lieux, vol, livraison et chauffeur sont figés, et le véhicule ne se change pas ; la fin reste modifiable pour une prolongation (CON-03). La spec (T7) demande un verrou complet : le code garde la prolongation, sinon CON-03 serait impossible |
| RES-05 Annuler | Couvert | Côté agence ; pas de compte client en V1 |
| CON-01 Départ | Couvert (lots 4, 5, 8) | Kilométrage, carburant, photos, signature, PDF |
| CON-02 Retour | Couvert (lots 4, 5) | Retard, litige, kilomètres supplémentaires |
| CON-03 Prolonger | Couvert | Contrôle de disponibilité, ancienne date gardée dans l'activité |
| CON-04 Contrat PDF | Couvert (lot 5, design) | Avec le stockage privé configuré, PDF du contrat et factures conservés en privé et servis par `/api/files/*` (issue #6) |
| CON-05 Litige | Couvert (lot 5) | Voir R10 |
| PAI-01 Enregistrer | Couvert (lot 5) | Aucun prestataire branché : `PaymentProvider` prêt |
| PAI-02 Caution | Couvert (lot 5) | Restitution calculée. Pas de paiement `REMBOURSEMENT` écrit : la restitution est portée par le contrat |
| PAI-03 Annuler un paiement | Partiel | Réservé au Gérant, impossible après facture. Reste : annulation motivée qui garde la ligne. Justification : la facture et l'avoir couvrent le cas comptable |
| FAC-01 à FAC-03 | Couvert (lot 5) | |
| KPI-01 Tableau de bord | Couvert (lot 6) | Réservé au gérant |
| KPI-02 Export CSV | Partiel | Factures et rentabilité par véhicule. Reste : réservations et paiements, même mécanisme |
| CLI-01 à CLI-05 Fenêtre client | Partiel (lot 7) | Catalogue, disponibilités, demande avec consentement et code de suivi. Reste : page de suivi (issue #4), e-mails au client (issue #9) |

## 6. Recette (section 10)

État après le lot 8. Les tests automatisés appellent les services sur une vraie base
Postgres, un fichier par groupe dans `apps/api/test` :
`recette-reservations.spec.ts`, `recette-depart-retour.spec.ts`,
`recette-facturation.spec.ts`, `recette-securite.spec.ts`.

| Test | Fichier | État |
| --- | --- | --- |
| T1 | réservations | Automatisé |
| T2 | réservations | Automatisé : demande en attente, véhicule bloqué. Le suivi par le client n'existe pas encore (issue #4) |
| T3 (adapté, D1) | réservations | Automatisé : la demande reste en attente et apparaît en alerte après 2 h. Pas de notification hors écran |
| T4 | départ et retour | Automatisé |
| T5 | réservations | Automatisé : 125 000 FCFA |
| T6 | départ et retour | Automatisé |
| T7 | départ et retour | Automatisé : départ refusé sans les 4 photos (stockage configuré), contrat figé après départ sauf la date de fin (voir RES-04). **Manuel** : rendu visuel du PDF |
| T8 (adapté, D2) | départ et retour | Automatisé |
| T9 | départ et retour | Automatisé |
| T10 | départ et retour | Automatisé |
| T11 | facturation | Automatisé ; l'annulation par le gérant passe par un avoir |
| T12 | sécurité | Automatisé : 404 sur un client et un véhicule de l'autre agence |
| T13 | sécurité | Automatisé : 403 sur liste noire, tarifs, indicateurs, journal et corbeille |
| T14 | réservations | Automatisé |
| T15 | facturation | Automatisé sur trois contrats connus. **Manuel** : contrôle à la main sur un mois de données de démonstration |

À faire à la main avant la mise en service : un parcours complet au navigateur (création,
départ avec photos et signature, retour, facture), le PDF du contrat et de la facture, et
T15 sur les données de démonstration.

## 7. Lot 8 : journal d'audit, sécurité, archivage

| Sujet | Fait |
| --- | --- |
| Journal d'audit | Table `auditLog` : changement de tarif, annulation, archivage et restauration, retenue et dérogation de caution, clôture de litige, décision de pénalité, avoir, levée de suspension, changement de rôle, anonymisation, affichage d'un numéro. Paramètres → Journal d'audit, Gérant seulement |
| Archivage | Véhicule, client et contrat avec historique : archivés, jamais supprimés. Paramètres → Corbeille pour restaurer |
| Numéros de pièce | Chiffrés (AES-256-GCM, clé dérivée de `BETTER_AUTH_SECRET`), masqués, dévoilés au Gérant avec trace. Commande `identity:secure` pour l'existant |
| Fichiers des pièces | Stockage privé dédié (`BLOB_PRIVATE_READ_WRITE_TOKEN`), servi par `/api/files/*` avec session et contrôle de l'agence active, type vérifié sur les premiers octets, jamais d'adresse de stockage dans l'API. Approche de la branche design, gardée à la fusion à la place des liens signés de 5 minutes du lot 8 : voir `docs/lokoto-design-fusion.md` |
| Données personnelles | Consentement obligatoire dans la demande en ligne, anonymisation par le Gérant |
| Journaux | Aucun numéro de pièce, adresse de fichier ni signature dans les journaux ou l'audit (vérifié par test) |

Points pour le juriste :

- Une facture émise garde le nom du client (`parties`) après anonymisation : c'est le
  document comptable, conservé 5 ans.
- La durée de conservation des pièces (1 an après le dernier contrat) n'est pas
  automatisée : l'anonymisation est manuelle.

## 8. Choix de l'agence active

| Question | Réponse |
| --- | --- |
| Première connexion sur une base vide | L'organisation `workspace` est créée, le compte en est `owner` (`resolveActiveOrganization`) |
| Comptes suivants | `/join`, saisie du `joinCode` : rôle `member`, 5 essais par 10 minutes |
| `session.activeOrganizationId` | Fixé à la création de session sur la **plus ancienne** appartenance ; remplacé par l'agence rejointe lors d'un `workspace.join` |
| Agence d'une requête | Celle de la session si l'utilisateur en est membre, sinon la plus ancienne |
| Onboarding | Nom et site, demandés à un `owner` ou `admin` d'une agence non configurée. La page est en anglais |
| Sélecteur d'agence | Aucun |

**Utilisateur membre de deux agences (vérifié au niveau des services).** Membre de A puis
de B par code :

- la session et les données passent sur B ;
- `workspace.membership`, qui guide le proxy, répond toujours **A** ;
- `workspace.get` répond **B**, donc `[slug]/layout.tsx` répondra 404 sous l'URL de A
  (déduit du code, non testé au navigateur) ;
- à la connexion suivante, retour sur A, et B n'est plus accessible par l'interface ;
- la synchronisation des boîtes mail classe tout dans A.

L'interface ne permet pas d'atteindre `/join` une fois membre : le cas vient d'un appel
direct à l'API ou d'une ligne ajoutée à la main. Le cookie de session est mis en cache
5 minutes, ce qui peut retarder la bascule.

La spécification demande qu'un gérant puisse gérer plusieurs agences : il faudra un
sélecteur d'agence et une seule source pour l'agence active. Rien ne permet aujourd'hui de
créer une deuxième agence sans écrire en base.

## 9. Cloisonnement entre agences : défauts constatés

**Corrigé le 23 décembre 2026** sur la branche `fix/tenant-isolation`, avec un test à deux
agences dans `apps/api/test/isolation-links.spec.ts`. Le relevé ci-dessous décrit l'état
antérieur.

Tous **vérifiés**, l'agence B agissant avec des identifiants de l'agence A.

| Action de B | Résultat |
| --- | --- |
| Créer un contrat avec un client de A | Accepté |
| Créer un contrat avec un véhicule de A | Refusé (correct) |
| Ajouter un conducteur à un contrat de A | Accepté |
| Retirer le conducteur d'un contrat de A | Accepté |
| Enregistrer un paiement sur un contrat de A | Accepté, le paiement est rangé chez B |
| Supprimer une annotation de dégât de A | Accepté |
| Créer un état des lieux sur un contrat de A | Erreur, mais l'état des lieux reste en base |

Il faut connaître l'identifiant visé, ce qui limite le risque sans le supprimer. Même
schéma à vérifier, non testé : création et modification d'annotations de dégât, lecture
des conducteurs, propriétaire de contrat (`ownerId`) pris hors de l'agence, incidents et
entretiens rattachés au véhicule d'une autre agence.

Autre effet de plusieurs agences : l'agent IA (`soleOrganizationId`) échoue sur une tâche
qui ne désigne aucun enregistrement.

## 10. Écarts techniques

Le code prime sur la technique, la spécification sur les règles métier.

| Sujet | Spécification | Code | Proposition |
| --- | --- | --- | --- |
| Noms | `agency_id`, champs et énumérations en français | `organizationId`, anglais | Garder le code ; français dans l'interface |
| Identifiants | UUID | `cuid` | Garder le code |
| Réservation et contrat | Deux entités, deux statuts | Une seule, `RentalContract` | Décidé (D4) : étendre `RentalContract` |
| Authentification | E-mail ou téléphone et mot de passe, jetons de 15 min et 30 jours, verrouillage | Better Auth, OAuth et SSO, sessions de 7 jours | Sessions : le code. Le mot de passe et le téléphone sont un besoin à confirmer |
| Erreurs | 422 avec code stable | Exceptions Nest traduites en erreurs tRPC, messages en anglais | Ajouter un code stable aux erreurs tRPC |
| Suppression | Archivage, paiements jamais supprimés | Archivage avec historique (lot 8), suppression réelle sinon | Fait |
| Langue | Français | Mélange français et anglais | La spécification |
| Tâches planifiées (R2, R8, FLO-05) | Système | Tâche de retard (lot 4) ; alertes à l'écran | Fait pour R8 ; e-mails liés à l'issue #9 |

## 11. Tests et vérifications avant modification (lot 0)

Relevé sur une copie de `ac571e6`, sous Windows 11, avec Bun 1.3.12 et un Postgres 17
temporaire. La CI tourne sous Linux : son résultat sur ce commit n'a pas été consulté.

| Vérification | Résultat |
| --- | --- |
| `bun run check-types` | Passe, 13 tâches sur 13 |
| `bun run test` | **Échoue** |
| `bun run lint` (Biome) | Passe en fins de ligne LF, avec 3 avertissements dans `globals.css`. Échoue sur une copie extraite en CRLF (`core.autocrlf=true`) |

### Tests en échec avant toute modification

Résultats avec `BDD_URL` exportée dans l'environnement, comme en CI.

| Paquet | Réussis | En échec |
| --- | --- | --- |
| `@crm/env`, `@crm/db`, `@crm/auth`, `@crm/telemetry`, `app` | 17, 54, 32, 61, 129 | 0 |
| `agent` | 207 | 2 |
| `api`, fichier par fichier | 252, sur 23 fichiers | 3 fichiers bloqués sur 26 |

| Test | Constat |
| --- | --- |
| `agent`, `channel-auth.spec.ts` : `repFromCrm` « resolves a valid token to the rep, as a person » | La session obtenue est vide |
| `agent`, `channel-auth.spec.ts` : `repFromCrm` « carries the rep's identity for the agent to attribute work to » | Idem |
| `api`, `tenancy.spec.ts` : « lets two organizations use the same plate and the same email » | Ne rend jamais la main, même avec 30 s de délai |
| `api`, `bulk.spec.ts` : « will not cancel one without a reason » | Idem |
| `api`, `fields.spec.ts` : « will not retype a field that already holds values » | Idem |

Les trois blocages surviennent à une assertion `.rejects` sur un appel qui touche la base.
La cause n'est pas établie ; une particularité de Bun sous Windows est possible. Le blocage
empêche la fin de ces trois fichiers, donc leurs tests suivants n'ont **pas** été évalués,
dont l'isolation entre agences de `tenancy.spec.ts`. La suite `api` complète ne se termine
pas non plus.

### Relevé du 25 décembre 2026, avant le chantier design

Sur `feat/lokoto-v1-lot7` (`aa38f65`), Windows 11, Bun 1.3.12, Postgres 17 local,
fichiers extraits en LF, `BDD_URL` exportée vers une base locale vide migrée.

- `bun run check-types` : passe, 13 tâches sur 13.
- `bun run lint` : passe, 9 tâches sur 9.
- `bun run test` : passe, 9 tâches sur 9 (api 401 tests sur 37 fichiers, agent 209,
  app 134, db 54, auth 32, telemetry 61, env 17). Les trois blocages relevés plus haut
  ne se reproduisent pas.
- Échecs déjà présents : aucun.

### Lancement local

Sans `BDD_URL` exportée, `apps/api/test/setup.ts` et `apps/agent/test/setup.ts` ne créent
pas l'agence de test, même si le `.env` racine la définit : des dizaines de tests échouent
(31 sur 161 côté `agent`, avec des erreurs de clé étrangère sur `organizationId`). Exporter
la variable avant `bun run test`, et ne pas viser une base contenant des données réelles.

