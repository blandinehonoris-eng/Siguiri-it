# SIGUIRI IT ASSET MANAGER — V1.4

Application web responsive de gestion d'inventaire informatique, conçue à partir du classeur `Copy of Siguiri Guinea Computers List 2025.xlsx`.

## Structure des données reconnue
- `Global List Mai 2025` : inventaire historique (22 colonnes).
- `Global List Mai 2026` : inventaire récent (16 colonnes).
- `A remplacer` : équipements signalés comme à remplacer (13 colonnes).
- `A corriger` : feuille vide dans le classeur reçu.

L'application ne fusionne pas automatiquement les inventaires 2025 et 2026 : cela évite de créer des doublons ou de supposer que les différences sont des mises à jour. Importez la feuille voulue et contrôlez les doublons par nom d'ordinateur / Service Tag.

## Démarrage aperçu
Ouvrir `index.html` dans un navigateur récent. Le module d'import Excel nécessite une connexion Internet pour charger la bibliothèque XLSX depuis son CDN.

## Activation Firebase
1. Créer un projet dans https://console.firebase.google.com/.
2. Ajouter une application Web et copier sa configuration dans `firebase-config.js`.
3. Activer Authentication > Email/Password.
4. Créer Cloud Firestore en mode production.
5. Déployer les règles de `firestore.rules` après revue sécurité.
6. Installer Firebase CLI puis exécuter `firebase login`, `firebase use --add`, `firebase deploy --only hosting,firestore:rules`.
7. Créer les comptes utilisateurs depuis Firebase Authentication.

**Important :** les règles fournies sont une base de démarrage authentifiée, pas encore un modèle complet de rôles. Avant mise en production, ajouter les rôles personnalisés (administrateur, technicien, consultation), les restrictions de suppression, la validation des champs et les règles d'audit.

## Modèle Firestore
- `assets/{assetId}` : identifiant, nom ordinateur, fabricant, modèle, portable, Service Tag, disque, RAM, utilisateur, matricule, département, localisation, date de mise en service, système, vendor, stratum, commentaire, statut, source, dates de création/modification.
- `maintenance/{ticketId}` : assetId, type, description, priorité, statut, technicien, dates d'ouverture/clôture.
- `auditLogs/{logId}` : action, assetId, auteurUid, horodatage, résumé.

## V1.2 — interface renouvelée
- Refonte graphique bleu profond / blanc inspirée de la maquette approuvée.
- Tableau de bord avec cinq indicateurs calculés à partir des données chargées.
- Graphiques par statut, type d’ordinateur et département.
- Accès rapides vers inventaire, import Excel, remplacements et maintenance.
- Mise en page responsive pour ordinateur et téléphone.

## Limites de cette livraison
Cette V1 est une base fonctionnelle d'interface et d'import Excel en aperçu. Le projet Firebase doit être créé et ses paramètres renseignés pour activer les comptes, les écritures cloud et la synchronisation multi-postes. Les écrans maintenance avancés, rôles détaillés et journal d'audit automatique sont prévus pour les itérations suivantes.


## V1.2 — interface conforme à la maquette approuvée
- Navigation latérale enrichie : tableau de bord, inventaire, utilisateurs, affectations, maintenance, remplacements, parc par service, import/export, rapports et paramètres.
- Bandeau supérieur avec recherche globale.
- Tableau de bord réorganisé : cinq indicateurs, diagramme circulaire, équipements par type, accès rapide, derniers équipements et répartition par service.
- Raccourcis d'action en bas de page.
- Adaptation responsive desktop et mobile.
- Les statistiques affichées sont calculées depuis l'inventaire réellement chargé ; les valeurs illustratives de la maquette ne sont pas reprises.


## V1.3 — icônes photographiques
- Remplacement des pictogrammes principaux par des vignettes photographiques d'équipements informatiques (ordinateur fixe, portable, écran, imprimante, serveur, switch, routeur, scanner et clavier/souris).
- Images locales WebP optimisées, intégrées au cache hors ligne de l'application.
- Visuels photoréalistes illustratifs : ils ne prétendent pas représenter le modèle exact de chaque équipement enregistré dans l'inventaire.


## V1.4 — photographies individuelles des équipements
- Ajout d'une capture photo depuis l'appareil mobile (`capture=environment`) et d'une sélection depuis la galerie.
- Aperçu, remplacement et retrait de la photo avant création de la fiche.
- Fiche équipement détaillée avec affichage de la photo et possibilité d'en ajouter une après création.
- Optimisation automatique en JPEG (côté navigateur, grand côté limité à 1600 px, qualité 82 %) avant transfert.
- Stockage privé dans Firebase Storage sous `assets/{assetId}/photo-principale.jpg`; l'URL et le chemin sont associés au document Firestore `assets/{assetId}`.
- Règles Storage fournies : lecture/écriture réservées aux utilisateurs authentifiés, images seulement, taille inférieure à 5 Mo.
- Le déploiement des règles Storage se fait avec `firebase deploy --only storage`.

### Activation requise dans Firebase Console
1. Vérifier que `storageBucket` dans `firebase-config.js` correspond au bucket de votre projet Firebase.
2. Activer Firebase Storage dans la console du projet.
3. Déployer les règles : `firebase deploy --only storage`.
4. Se connecter avec un compte Firebase Authentication autorisé.

**Note hors ligne :** les fiches Firestore bénéficient du cache local existant. L'envoi d'une nouvelle photo vers Storage nécessite une connexion Internet ; en mode aperçu ou hors ligne, la photo est seulement prévisualisée et n'est pas présentée comme sauvegardée dans le cloud.


## V1.4.1 — correction JavaScript
- Correction du crash au démarrage : ajout des éléments DOM `#today` et `#pageTitle` attendus par `app.js`.
- Gestion explicite d'une tentative de connexion lorsque Firebase Authentication n'est pas configuré.
- Vérification syntaxique Node.js de `app.js`, `firebase-config.js`, `source-data.js` et `sw.js`.


## V1.5 — module Maintenance
- Tickets d'intervention : création, modification, suppression, filtres (nature, statut, priorité), recherche et export CSV.
- **Natures** : préventive, corrective, évolutive, installation / configuration, remplacement, retrait / désaffectation.
- **Domaines** : matériel, système d'exploitation, logiciel / licence, réseau / connectivité, sécurité, périphériques.
- **Priorités** : basse, normale, haute, critique. **Statuts** : ouvert, en cours, en attente de pièce, terminé, annulé.
- Champs : équipement, technicien, échéance (alerte « en retard »), description, diagnostic, pièces remplacées, coût.
- Historique de maintenance affiché dans la fiche de chaque équipement, avec création de ticket en un clic.
- Le compteur « En maintenance » du tableau de bord tient compte des équipements ayant un ticket ouvert.
- Stockage : collection Firestore `maintenance` (connecté) ou `localStorage` du navigateur (mode aperçu, non partagé entre postes). Journal `auditLogs` alimenté à chaque création, modification ou suppression.
- Règles Firestore : validation des valeurs de nature, domaine, priorité et statut. À redéployer : `firebase deploy --only firestore:rules`.
- Cache hors ligne passé en `siguiri-it-v1-5` (corrige le risque de servir l'ancienne version).


## V1.6 — rôles utilisateur et maintenance préventive récurrente

### Rôles
| Rôle | Lecture | Création / modification | Suppression | Gestion des rôles |
|---|---|---|---|---|
| Administrateur (`admin`) | oui | oui | oui | oui |
| Technicien (`technicien`) | oui | oui | non | non |
| Consultation (`lecture`) | oui | non | non | non |

- Le rôle est stocké dans Firestore : `users/{uid}` avec les champs `role` (`admin`, `technicien` ou `lecture`) et `email`.
- Un compte **sans document `users/{uid}`** n'a accès à aucune donnée et voit un message l'invitant à contacter un administrateur.
- Les règles `firestore.rules` et `storage.rules` appliquent ces droits côté serveur. Le masquage des boutons dans l'interface n'est qu'un confort.
- Un administrateur ne peut pas modifier ni retirer son propre rôle (protection contre le verrouillage).
- L'administrateur gère les rôles dans **Paramètres > Utilisateurs & rôles** (il saisit l'UID visible dans Firebase Authentication).
- Le journal `auditLogs` est lisible par les administrateurs et techniciens.

**Création du premier administrateur (une seule fois, dans la console Firebase) :**
1. Authentication > Users : créer le compte et copier son **UID**.
2. Firestore Database > démarrer une collection `users` > identifiant du document = l'UID > champs `role` = `admin` (chaîne) et `email`.
3. Déployer : `firebase deploy --only firestore:rules,storage`. Au premier déploiement des règles Storage, la CLI peut demander d'autoriser l'accès Firestore depuis Storage : accepter.

> En mode aperçu (Firebase non configuré), l'application fonctionne en administrateur local pour la démonstration.

### Maintenance préventive récurrente
- Nouveau champ **Récurrence** sur chaque ticket : aucune, mensuelle, trimestrielle, semestrielle, annuelle.
- Lorsqu'un ticket récurrent passe à **Terminé**, le ticket suivant est créé automatiquement (statut Ouvert, même équipement, même nature, domaine, priorité et technicien). Son échéance est calculée **à partir de la date de clôture** (ex. clôturé le 13/12 avec récurrence semestrielle : prochaine échéance le 13/06).
- Un ticket ne génère qu'un seul successeur, même s'il est rouvert puis refermé.
- Un ticket **Annulé** ne génère rien.
- Nouveau filtre d'échéances : « En retard » et « Sous 30 jours ».
- Le champ `recurrenceMonths` est validé par les règles Firestore (0, 1, 3, 6 ou 12).


## V1.7 — rapports imprimables et rappels d'échéances

### Rapports (menu « Rapports » et « Parc par service »)
- **Parc informatique par service** : total, portables, fixes, en service, en maintenance (tickets ouverts inclus), en stock et à remplacer, avec ligne de total.
- **Maintenance du mois** : tickets ouverts et terminés sur le mois choisi, répartition par nature, détail des tickets et coût cumulé des tickets terminés (dans la devise saisie, sans conversion).
- **Échéances de maintenance** : interventions en retard et planifiées sous 30 jours, avec le délai en jours.
- **Imprimer / PDF** ouvre la boîte d'impression du navigateur (choisir « Enregistrer au format PDF »). La mise en page d'impression ne garde que le rapport. **Exporter CSV** produit le même contenu en tableur.

### Rappels d'échéances
- **Bandeau** sur le tableau de bord et **pastille rouge** sur « Maintenance » : nombre d'interventions en retard et à venir (3, 7 ou 14 jours, réglable dans Paramètres).
- **Notification du navigateur** (Paramètres > Rappels d'échéances) : une fois par jour, à l'ouverture de l'application. L'autorisation est demandée à l'activation. Réglage mémorisé par appareil.
- **Export calendrier .ics** : toutes les échéances des tickets ouverts, avec rappel la veille (Outlook, Google Agenda, calendrier du téléphone).
- **Limite** : aucune notification n'est envoyée application fermée. Cela demanderait un envoi serveur (Cloud Functions + Firebase Cloud Messaging), non inclus.
- Cache hors ligne : `siguiri-it-v1-7`. Aucune modification des règles Firebase n'est nécessaire.


## V1.8 — préparation à la mise en production

### Corrections de sécurité et de fiabilité
- **Données personnelles non publiées** : `source-data.js` (noms, matricules) n'est plus déployé (`firebase.json > hosting.ignore`) et n'est chargé qu'en mode aperçu local (`preview-loader.js`). Une fois Firebase configuré, l'application ne contient aucune donnée avant la connexion. Pensez à **supprimer les anciennes versions déjà déployées** si l'ancien fichier y figurait (`firebase hosting:clone` / nouveau déploiement, puis vérifier que `https://VOTRE-SITE/source-data.js` renvoie une erreur 404).
- **Règles Firestore enfin déclarées** dans `firebase.json` (auparavant, `firebase deploy --only firestore:rules` n'avait aucune règle à déployer).
- **Règles de rôles à un seul accès** : un seul `get()` par évaluation, car Firestore limite les accès à 20 par lot d'écritures. L'import Excel et la restauration écrivent donc par lots de **15**.
- **Import sans doublons** : une ligne est ignorée si son Service Tag (ou, à défaut, son nom d'ordinateur ou son identifiant) existe déjà. Un résumé est demandé avant l'écriture. Réimporter le même fichier ne crée plus rien.
- **Liste « À remplacer » en mode cloud** : elle est maintenant déduite du statut des équipements Firestore (elle restait vide, car elle ne provenait que du fichier d'exemple).
- **Journal d'audit** : l'auteur enregistré doit être l'utilisateur connecté (usurpation refusée).
- **Service worker** : (1) les appels Firestore, Auth et Storage ne sont plus interceptés ni mis en cache, (2) les fichiers de l'application sont servis « réseau d'abord », donc toujours à jour, (3) les anciens caches sont supprimés à l'activation, (4) un fichier JS introuvable hors ligne ne renvoie plus la page d'accueil. Seules les bibliothèques versionnées (gstatic, jsdelivr) et les polices sont servies depuis le cache.
- **En-têtes HTTP** : `X-Frame-Options`, `Permissions-Policy`, pas de cache sur `index.html` et `sw.js`, et une **politique CSP en mode rapport seul** (`Content-Security-Policy-Report-Only`). Elle ne bloque rien : ouvrez la console du navigateur après déploiement, vérifiez qu'aucune violation n'apparaît lors d'un usage normal (connexion, photo, import), puis renommez l'en-tête en `Content-Security-Policy` pour l'appliquer.

### Sauvegarde et restauration (Paramètres, administrateur)
- **Télécharger une sauvegarde** : fichier JSON avec équipements, tickets et rôles. Les photos Storage ne sont pas incluses. Le fichier contient des noms et matricules : à stocker comme une donnée sensible.
- **Restaurer** : administrateur connecté à Firebase uniquement. Les documents portant le même identifiant sont mis à jour, les autres ne sont pas supprimés. Les rôles ne sont **jamais** restaurés depuis un fichier. Un fichier invalide, issu du mode aperçu ou contenant un identifiant suspect est refusé.
- **Sauvegardes automatiques côté Google** (recommandé en plus) : Firestore propose des sauvegardes planifiées et une restauration à un instant donné (offre Blaze). Consultez la documentation Firebase à jour pour la commande et la durée de rétention, puis testez une restauration au moins une fois.

### Contrôle qualité (Rapports)
Nouveau rapport : Service Tag ou noms en double, fiches sans Service Tag, nom, utilisateur, département ou localisation.
Sur le fichier fourni (711 équipements), il relève **2 Service Tags en double** (`3YPV8D4` : deux fois GNSIDLOG46 ; `D7Q9B04` : « TECHNICIAN PC » et « 17Q9B04 », même utilisateur) et **4 noms en double** (GNSIDLOG46, GNSIDENG09, LAPTOP-WORKSHOP-HME en doublon strict ; GNSILPROC09 attribué à deux utilisateurs différents). À vérifier sur le terrain avant l'import.

### Tests des règles de sécurité
Les règles sont couvertes par `rules.test.mjs` (matrice de rôles, validation des tickets, protection des rôles, audit, photos, lot de 15 écritures).
```
npm install
npm run test:rules      # nécessite Java 11+ ; l'émulateur Firebase est téléchargé au premier lancement
```
**Ces tests n'ont pas pu être exécutés lors de la livraison** (téléchargement de l'émulateur impossible dans l'environnement de préparation) : lancez-les avant le premier déploiement et corrigez toute règle en échec.

### Liste de contrôle avant ouverture aux utilisateurs
1. Renseigner `firebase-config.js` ; activer Authentication (e-mail/mot de passe), Firestore et Storage.
2. Créer le premier administrateur (`users/{uid}`, voir V1.6).
3. `npm run test:rules` : tous les tests au vert.
4. `firebase deploy --only firestore:rules,storage,hosting`.
5. Vérifier que `/source-data.js` renvoie 404 et que la page de connexion n'affiche aucune donnée.
6. Importer le classeur Excel (une seule fois), contrôler le rapport « Contrôle qualité », corriger les doublons.
7. Créer les comptes et attribuer les rôles ; tester chaque rôle avec un vrai compte.
8. Télécharger une première sauvegarde, la restaurer sur un projet de test, activer les sauvegardes planifiées.
9. Observer la console (CSP en rapport seul) puis activer la CSP.

### Limites connues
- **Bibliothèque Excel (SheetJS 0.18.5)** : cette version présente des vulnérabilités connues (analyse de fichiers malformés). L'import n'est proposé qu'aux rôles en écriture ; n'importez que des classeurs de source fiable. Une version plus récente existe, distribuée par le site de l'éditeur (SheetJS) et non par jsDelivr.
- **Chargement des bibliothèques par CDN** (Firebase, SheetJS, polices) : la première ouverture nécessite Internet ; ensuite elles sont mises en cache. Pour une indépendance complète, hébergez-les localement.
- **Mode aperçu local** : les tickets restent dans le navigateur de chaque poste.


## V1.9 — fiabilité de session et validation avant production

- Ajout d'un bouton **Déconnexion** visible uniquement lorsqu'une session Firebase est active.
- La déconnexion repasse par Firebase Authentication ; le listener de session vide l'inventaire en mémoire et masque le bouton.
- Invalidation du cache PWA (`siguiri-it-v1-9`) pour éviter de conserver les anciens fichiers après mise à jour.
- Vérification statique de syntaxe JavaScript effectuée sur les 10 scripts applicatifs et le fichier de tests : aucune erreur de syntaxe détectée.
- Les tests de règles Firestore/Storage n'ont pas été exécutés dans cet environnement : Firebase CLI et les émulateurs ne sont pas installés. Il faut les lancer dans un environnement disposant de Java et des dépendances npm (`npm install`, puis `npm run test:rules`).
- Le projet Firebase configuré reste `maintenance-informatique-dfb48`. Confirmer qu'il s'agit du projet autorisé avant tout déploiement.
- Les règles Storage autorisent les images JPEG, PNG et WebP de moins de 5 Mo ; les tests Storage restent à exécuter avec l'émulateur.

### Contrôles manuels à effectuer avant mise en production
1. Connexion avec un compte sans rôle : aucune donnée ne doit être accessible.
2. Connexion avec les rôles `admin`, `technicien` et `lecture` : vérifier les droits respectifs.
3. Déconnexion : le bouton disparaît, les données sont vidées et l'écran de connexion réapparaît.
4. Importer un fichier Excel de test, vérifier les doublons et comparer les totaux avec le classeur source.
5. Créer une fiche avec photo, vérifier le stockage Storage et la réouverture de la fiche.
6. Créer un ticket de maintenance, clôturer un ticket récurrent et vérifier son successeur.
7. Tester l'accès hors ligne puis la synchronisation au retour du réseau.


## Version 2.0 Premium — classification et traçabilité des affectations

### Nouveautés
- Classification des actifs : ordinateurs fixes/portables, serveurs, imprimantes, routeurs, switches, points d’accès Wi-Fi, onduleurs, scanners et périphériques.
- Champs de cycle de vie : date d’acquisition et fin de garantie.
- Gestion de l’affectation depuis la fiche d’équipement : utilisateur, matricule, département et localisation.
- Historique immuable des changements d’affectation dans `assetHistory` (date, auteur, ancienne/nouvelle affectation et motif).
- Fiche d’inventaire imprimable depuis la fiche équipement.
- Règles Firestore dédiées à l’historique : lecture selon rôle, création par administrateur/technicien, aucune modification ni suppression d’événement.
- Cache PWA renouvelé pour forcer le chargement de la V2.0.

### Modèle de sécurité
La collection `assetHistory` est protégée par les règles Firestore. Les événements sont créés dans le même batch que la mise à jour de l’équipement, afin d’éviter une affectation mise à jour sans sa trace correspondante.

### Limites et vérifications restantes
- La gestion des licences logicielles, la génération de QR codes physiques et l’export PDF automatisé sont prévus pour une prochaine itération ; la fiche d’inventaire est imprimable via le navigateur (Imprimer / Enregistrer en PDF).
- Les tests de règles doivent être exécutés avec Firebase Emulator avant déploiement.
- Vérifier les nouveaux champs sur un jeu de données de test avant import de l’inventaire réel.
- Le projet Firebase configuré demeure `maintenance-informatique-dfb48` ; confirmer le projet cible avant publication.

### Registre des logiciels et licences V2.0
- Nouvelle rubrique « Logiciels & licences ».
- Suivi du produit, éditeur, version, volume de licences, nombre utilisé, expiration, responsable et référence d’achat.
- Validation du nombre de licences (utilisées ≤ total) côté interface et règles Firestore.
- Lecture par les trois rôles ; création et mise à jour par administrateur/technicien ; suppression réservée à l’administrateur.
- Aucun champ de clé d’activation en clair n’est prévu dans le registre.

- Les sauvegardes cloud incluent désormais les actifs, tickets, rôles (export uniquement), licences et événements d’affectation. La restauration réintègre les actifs, tickets et licences ; elle ne réécrit jamais les rôles ni les événements historiques immuables.
