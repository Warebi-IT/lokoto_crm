# Lokoto V1 : écarts entre la spécification et le code

État du code : commit `ac571e6` (branche `dev`), relevé le 23 décembre 2026.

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
| Conducteur additionnel | « Géré » par défaut, absent du modèle, des règles et des modules de la spec | Garder le rattachement existant ; préciser les contrôles R3 et le prix |
| TVA | Prix saisis TTC à 18 %, alors que la facture définit TTC = HT + TVA | Calculer le HT à partir du TTC et fixer l'arrondi en FCFA |
| Codes d'erreur | Section 5 : 422 pour toute règle, dont `AGENCE_INTERDITE` (R15). T12 attend 404, T13 attend 403 | 404 pour une ressource d'une autre agence, 403 pour un rôle, 422 pour le reste |
| Machine d'états | Annoncée à « 11 transitions », le tableau en liste 12 | Prendre le tableau comme référence |

## 2. Modèle de données (section 3)

| Entité de la spec | Statut | Équivalent dans le code | Écarts |
| --- | --- | --- | --- |
| Agence | Partiel | `Organization` (`name`, `slug`, `logo`, `website`, `joinCode`) | Pas d'adresse, téléphone, horaires, NINEA, RCCM, `fenetre_client_active`, TVA ni paramètres de règles |
| Utilisateur | Partiel | `User` et `Member` (`owner`, `admin`, `member`) | Pas de rôles `CLIENT`, `EMPLOYE`, `GERANT`, ni téléphone, matricule, date d'embauche, `actif`. Connexion sans mot de passe. Pas d'usage multi-agences (section 7) |
| Client | Partiel | `Contact`, `ContactDocument`, `ClientAccount` | Fait au lot 3 : pièce, permis, vérification, suspension, absences, téléphone unique par agence. Reste : numéros non chiffrés ni masqués, photos à une adresse publique, nom et téléphone facultatifs |
| CategorieVehicule | Absent | `VehicleType` est une énumération fixe ; tarif porté par le véhicule, caution saisie par contrat | Tout |
| Vehicule | Partiel | `Vehicle` | Pas de catégorie. `seats`, `vin`, `color` en plus. Immatriculation unique par agence : couvert. Année 1950 à 2100 au lieu de 1990 à année + 1. Kilométrage modifiable à la baisse. Pas de limite de 8 photos constatée. `registrationExpiresAt` au lieu de la visite technique |
| Maintenance | Partiel | `MaintenanceRecord` | Types `SCHEDULED` et `REPAIR` au lieu de `PREVENTIVE`, `CORRECTIVE`, `SINISTRE`. Pas de `date_debut` et `date_fin` |
| Reservation | Partiel | Confondue avec le contrat dans `RentalContract` | Pas de statut propre, lieux de remise et de retour, vol, adresse, suppléments, expiration, code de motif, note client. `channel` (`AGENT`, `ONLINE`) couvre `source` |
| ContratLocation | Partiel | `RentalContract` | Pas d'employés du départ et du retour, de numéro séquentiel, de PDF généré (`contractDocumentUrl` est une adresse saisie). `signedAt` jamais écrit |
| EtatDesLieux | Partiel | `VehicleInspection` | Carburant en cinq niveaux au lieu de 0 à 100. Pas d'unicité par type, de photos exigées, de dommages structurés ni de signature. `photoUrls` non alimenté par l'API |
| Paiement | Partiel | `Payment` | Rattaché à un contrat seulement. Référence facultative pour Wave et Orange Money. Modifiable et supprimable. Pas de `ACOMPTE`, `SOLDE`, `FRANCHISE`, ni modes `AUTRE` et carte agence distincte |
| Facture | Absent | | Tout |
| JournalAudit | Absent | `Activity` trace seulement les changements de statut ; l'audit des agents IA est distinct | Tout |

| Exigence transverse | Statut | Constat |
| --- | --- | --- |
| Identifiants UUID | Absent | `cuid` partout ; Better Auth génère ses propres identifiants |
| `created_at`, `updated_at`, `agency_id` sur toutes les tables | Partiel | `organizationId` absent de `ContactDocument`, `RentalContractDriver`, des paliers kilométriques et des pièces d'incident |
| Montants entiers en FCFA | Partiel | `Decimal(14,2)` ; l'API échange des centièmes. XOF déclaré sans décimales, mais la monnaie par défaut est `USD` |
| `PaymentProvider` | Absent | |

| Énumération | Statut |
| --- | --- |
| Role, StatutContrat, TypeFacture et StatutFacture, LieuRemise | Absent ou sans correspondance |
| StatutVehicule | Partiel : `AVAILABLE`, `RENTED`, `MAINTENANCE`, `OUT_OF_SERVICE`, plus `RESERVED` et `STOLEN` |
| TypeCarburant | Partiel : pas de `HYBRIDE` |
| StatutReservation, TypeEDL, TypePaiement, ModePaiement, StatutPaiement, TypeMaintenance | Partiel : valeurs différentes |

## 3. Machine d'états (section 4)

Le code a un seul cycle (`DRAFT`, `RESERVED`, `ACTIVE`, `COMPLETED`, `CANCELLED`).
`setStatus` accepte **n'importe quelle transition** : `TRANSITION_INTERDITE` n'existe pas et
les états finaux ne le sont pas.

| Transition | Statut | Constat |
| --- | --- | --- |
| Début → `EN_ATTENTE` | Partiel | `DRAFT` bloque le véhicule, sans alerte après 2 h (D1) ni notification |
| Début → `CONFIRMEE` | Partiel | Création en `DRAFT`, puis passage à `RESERVED` |
| `EN_ATTENTE` → `CONFIRMEE` | Partiel | Aucun e-mail |
| `EN_ATTENTE` → `ANNULEE` | Partiel | Motif obligatoire ; pas d'e-mail. Aucune expiration attendue (D1) |
| `CONFIRMEE` → `ANNULEE` | Partiel | Motif obligatoire |
| `CONFIRMEE` → `EN_COURS` | Partiel | Départ sans conditions |
| `EN_COURS` → `EN_RETARD` | Absent | Indicateur calculé `isLate` |
| `EN_COURS` → `CONTROLE_RETOUR` | Absent | Le retour passe directement à `COMPLETED` |
| `EN_RETARD` → `CONTROLE_RETOUR` | Absent | |
| `CONTROLE_RETOUR` → `CLOTUREE` | Partiel | Véhicule libéré ; ni facture ni caution à restituer |
| `CONTROLE_RETOUR` → `LITIGE` | Absent | Un incident ouvert met le véhicule en maintenance, sans état de litige |
| `LITIGE` → `CLOTUREE` | Absent | |

## 4. Règles de gestion (section 5)

Aucune règle ne renvoie les codes d'erreur de la spécification.

| Règle | Statut | Constat |
| --- | --- | --- |
| R1 Pas de chevauchement | Partiel | Début inclus, fin exclue : correct. `MAINTENANCE`, `OUT_OF_SERVICE`, `STOLEN` refusés. Pas de battement. Le contrôle n'est pas atomique : **vérifié**, 4 créations simultanées, 4 acceptées |
| R2 Alerte sur une demande non confirmée (adaptée, D1) | Absent | Pas de fenêtre client, de tâche planifiée ni d'alerte |
| R3 Client vérifié avant départ | Fait (lot 3) | Codes `CLIENT_NON_VERIFIE`, `PERMIS_EXPIRE`, `CLIENT_SUSPENDU`. Les photos ne sont exigées que si le stockage de fichiers est configuré |
| R4 Montant estimé | Partiel | Jours arrondis au supérieur, minimum 1, fois le tarif : correct. Tarif saisi sur le contrat et non pris à la catégorie ; pas de chauffeur, livraison ni remise |
| R5 Caution avant départ | Absent | Montant, moyen et statut stockés, jamais exigés |
| R6 Conditions du départ | Absent | **Vérifié** : départ accepté sans signature ni état des lieux |
| R7 Retour | Partiel | Kilométrage de retour contrôlé et reporté sur le véhicule. Le statut de départ n'est pas vérifié, l'état des lieux n'est pas exigé |
| R8 Retard (adaptée, D2) | Absent | `isLate` sans tolérance ni pénalité. Un véhicule non rendu redevient réservable après la date de fin |
| R9 Annulation | Partiel | Motif codé et compteur d'absences (lot 3). À la troisième, le client est suspendu pour toute réservation. Reste le délai client |
| R10 Litige | Partiel | Un incident peut retenir la caution et bloquer le véhicule ; pas de ligne `SINISTRE`, pas de clôture par le gérant |
| R11 Facturation | Absent | |
| R12 Livraison à l'aéroport | Absent | |
| R13 Véhicule | Absent | Dates d'assurance stockées et affichées ; ni alerte ni blocage. Le kilométrage peut baisser par modification de la fiche |
| R14 Liste noire | Fait (lot 3) | Un seul mécanisme : la suspension, posée et levée par le Gérant |
| R15 Isolation et audit | Partiel | Filtrage par `tenantScope`, avec des trous (section 8). Pas de journal d'audit |

## 5. Modules (section 6)

| ID | Statut | Constat |
| --- | --- | --- |
| SEC-01 Authentification | Partiel | Google, Microsoft, SSO. Mot de passe désactivé, pas de téléphone ; session de 7 jours |
| SEC-02 Mot de passe oublié | Absent | |
| SEC-03 Employés | Partiel | Changement de rôle, dernier `owner` protégé. Arrivée par code d'entreprise, pas d'invitation par e-mail ni de désactivation |
| SEC-04 Agence | Partiel | Nom et site seulement |
| CRM-01 Fiche client | Fait (lot 3) | Recherche par nom, e-mail, téléphone et permis ; la fiche existante est proposée |
| CRM-02 Vérification des pièces | Fait (lot 3) | Non vérifié, vérifié, refusé avec motif ; toute modification repasse à non vérifié |
| CRM-03 Historique client | Partiel | Activités ; pas d'onglet des paiements, litiges, absences, total dépensé |
| CRM-04 Liste noire | Fait (lot 3) | Voir R14 |
| CRM-05 Profil client | Absent | |
| FLO-01 Véhicules | Partiel | Liste filtrable par statut et type, fiche, photos. Suppression réelle et non archivage ; aucun contrôle de rôle |
| FLO-02 Catégories et tarifs | Absent | |
| FLO-03 Planning | Partiel | Vue semaine des contrats. Pas de vue mois ni de maintenance sur le planning |
| FLO-04 Maintenance | Partiel | Saisie et clôture. Ne change pas le statut du véhicule et ne signale aucun conflit |
| FLO-05 Alertes d'échéances | Absent | |
| RES-01 Disponibilité | Partiel | Recherche par dates ; sans montant estimé, caution ni exclusion d'assurance échue |
| RES-02 Créer | Partiel | Client, véhicule, dates, conducteurs ; sans options ni montant issu de la catégorie |
| RES-03 Demandes à traiter | Absent | |
| RES-04 Modifier | Partiel | Dates revérifiées et montant recalculé. Le recalcul efface les kilomètres supplémentaires et la caution retenue. Pas de changement de véhicule, pas de verrou après le départ |
| RES-05 Annuler | Partiel | Côté agence seulement |
| CON-01 Départ | Partiel | Kilométrage et carburant ; pas d'assistant, de photos, de PDF ni de signature |
| CON-02 Retour | Partiel | Kilométrage, carburant, kilomètres supplémentaires ; pas de comparaison, de retard ni de litige |
| CON-03 Prolonger | Partiel | Changement de date de fin avec contrôle de disponibilité ; aucune trace de l'ancienne date |
| CON-04 Contrat PDF | Absent | |
| CON-05 Litige | Absent | |
| PAI-01 Enregistrer | Partiel | Type, mode, montant ; référence non obligatoire, pas de solde restant |
| PAI-02 Caution | Partiel | Restitution partielle ou totale avec plafond ; aucun paiement `REMBOURSEMENT` créé |
| PAI-03 Annuler un paiement | Absent | Un paiement peut être modifié et supprimé par tout membre |
| FAC-01 à FAC-03 | Absent | |
| KPI-01 Tableau de bord | Partiel | Tableau de bord existant ; les indicateurs de la spec (taux d'occupation, impayés, facturé) ne sont pas calculés |
| KPI-02 Export CSV | Absent | |
| CLI-01 à CLI-05 Fenêtre client | Absent | Aucune page `/a/{slug}`, aucun envoi d'e-mail |

## 6. Recette (section 10)

Ce lot ne couvre aucun test. État actuel du code :

| Test | État | Test | État |
| --- | --- | --- | --- |
| T1 | Refus présent, sans le code attendu | T9 | Retour et kilométrage seulement |
| T2 | Absent | T10 | Absent |
| T3 (adapté, D1) | Absent | T11 | Absent |
| T4 | Absent | T12 | Lectures filtrées, écritures trouées (section 8) |
| T5 | Impossible (ni catégorie ni options) | T13 | Absent : aucun contrôle de rôle sur la flotte |
| T6 | Absent | T14 | Absent |
| T7 | Contrat actif et véhicule loué seulement | T15 | Absent |
| T8 (adapté, D2) | Absent | | |

## 7. Choix de l'agence active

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

## 8. Cloisonnement entre agences : défauts constatés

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

## 9. Écarts techniques

Le code prime sur la technique, la spécification sur les règles métier.

| Sujet | Spécification | Code | Proposition |
| --- | --- | --- | --- |
| Noms | `agency_id`, champs et énumérations en français | `organizationId`, anglais | Garder le code ; français dans l'interface |
| Identifiants | UUID | `cuid` | Garder le code |
| Réservation et contrat | Deux entités, deux statuts | Une seule, `RentalContract` | Décidé (D4) : étendre `RentalContract` |
| Authentification | E-mail ou téléphone et mot de passe, jetons de 15 min et 30 jours, verrouillage | Better Auth, OAuth et SSO, sessions de 7 jours | Sessions : le code. Le mot de passe et le téléphone sont un besoin à confirmer |
| Erreurs | 422 avec code stable | Exceptions Nest traduites en erreurs tRPC, messages en anglais | Ajouter un code stable aux erreurs tRPC |
| Suppression | Archivage, paiements jamais supprimés | Suppressions réelles | La spécification |
| Langue | Français | Mélange français et anglais | La spécification |
| Tâches planifiées (R2, R8, FLO-05) | Système | Aucune dans `apps/api` | À concevoir selon l'hébergement |

## 10. Tests et vérifications avant modification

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

### Lancement local

Sans `BDD_URL` exportée, `apps/api/test/setup.ts` et `apps/agent/test/setup.ts` ne créent
pas l'agence de test, même si le `.env` racine la définit : des dizaines de tests échouent
(31 sur 161 côté `agent`, avec des erreurs de clé étrangère sur `organizationId`). Exporter
la variable avant `bun run test`, et ne pas viser une base contenant des données réelles.

