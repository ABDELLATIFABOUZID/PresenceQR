# PrésenceQR · ENSA Safi

## Démonstration locale

Avec Node.js 24.22.3, ouvrir Lancer.cmd sous Windows ou exécuter **node server.mjs --demo** dans le dossier extrait. Le lanceur utilise http://127.0.0.1:8091/ et la commande directe le port 8090. Sur une nouvelle base, le serveur crée acces-local.txt avec un mot de passe aléatoire commun de démonstration. Ne pas distribuer ce fichier. La copie des bibliothèques dans vendor permet de travailler sans npm ni Internet.

- prof@ecole.ma ouvre Séances puis Nouvelle séance. Vérifier l'heure de début, créer et ouvrir. Consulter le QR et les six chiffres.
- etudiant@ecole.ma dans une fenêtre privée saisit ces chiffres puis confirme. Pour un téléphone, suivre la configuration réseau du guide. Un QR sur 127.0.0.1 ne fonctionne que sur le PC.
- admin@ecole.ma gère les comptes, le journal et le référentiel. Le fichier exemple.csv correspond au référentiel de démo. Les rôles sont admin, enseignant et etudiant par défaut. Créer les groupes et modules avant import. Les doublons sont rejetés. Un retrait se fait par Gérer puis Désactivé. Importer un compte à la fois avec des mots de passe distincts hors démo, le mot de passe temporaire est commun au lot.
- Pour une feuille ou un bilan, cliquer sur Imprimer / PDF et choisir Enregistrer au format PDF. Désactiver les en-têtes du navigateur. Le rendu dépend des polices disponibles.
- La liste du groupe est figée lors de la création de la séance. Toute nouvelle inscription vaut pour les prochaines créations. Les bilans comptent les séances closes de cet enseignant et les retards comme présences. Une justification ne transforme pas une absence en présence.

## Vérifier

- node --test test.mjs lance les tests logiques et la recette HTTP contre SQLite en mémoire. Avec PowerShell, exécuter aussi $env:LOAD=1 avant la commande pour inclure les deux charges. Sous Linux, LOAD=1 node --test test.mjs.
- node train.mjs régénère dataset.csv, model.json et metrics.json. Relancer le serveur pour charger les poids.
- node backup.mjs copie.db crée une sauvegarde cohérente dans un nouveau fichier. Protéger les sauvegardes comme la base.
- Les dépendances d'exécution sont copiées dans vendor. Vue 3.5.22, qrcode-generator 2.0.4, csv-parse 6.1.0. pnpm 11.25.0 et le verrou permettent de retrouver les sources, jsdom 26.1.0 a servi au contrôle local. Aucun téléchargement au lancement.

## État et backlog

- Implémentés localement • F01 à F20, F22 à F27, F31, F34 à F38, avec PDF via impression et notification par actualisation. S01 à S08, S10 à S12 et S14 à S17 dans server.mjs. I01 à I15 et I20 dans logic.mjs, train.mjs et les sorties. La validation complète reste à faire.
- Priorité M • compléter S09 et S13 par une couverture systématique de chaque opération. Tester D01 à D05, B06 et L1 sur l’infrastructure de l’école. Organiser L6 avec cinq membres. Compléter les preuves et le retour d’équipe Q01, Q03, Q05 et A11.
- Priorité S • vérifier le pare-feu D06, la migration D07 et D08 sur disque, les polices arabes B04, le clavier et les temps des écrans Q06 et Q07. Prévoir des secrets individuels pour les lots et valider la politique de conservation.
- Options restantes • récurrence F21, rattrapage F28, restrictions par salle F29, anomalies F30, CSV de bilan F32, pièces jointes F33, explication individuelle I16.

Consulter Justification.pdf et Exploitation.pdf. Ne pas utiliser la base de démonstration avec des données réelles.

## Démonstration Firebase séparée

Site de test • https://presenceqr-safi-limykj.web.app/

La version dans cloud utilise Firebase Hosting, Authentication et Firestore. Elle sert uniquement aux essais avec des données fictives. Les comptes sont distincts de la version locale. Les fichiers d'accès restent hors du dépôt.

Pour republier sur un projet Firebase autorisé, configurer la connexion par e-mail et mot de passe, créer la base Firestore puis récupérer la configuration JSON de l'application Web dans la console Firebase. Depuis cloud, enregistrer cette configuration dans public/config.json. Les modules Firebase 11.10.0 et jsQR 1.4.0 sont déjà inclus. La commande node build.cjs régénère les écrans à partir des sources locales. Publier avec firebase deploy --only hosting,firestore:rules --project ID_DU_PROJET après avoir vérifié la destination.

Pour initialiser un nouveau projet, créer un utilisateur Authentication et un document users/{uid} avec les champs name et email, role égal à admin, active égal au nombre 1, grp et modules égaux à des chaînes vides. Créer ensuite les groupes et les modules dans le référentiel. Le scanner est accessible dans Pointage avec un compte étudiant sur HTTPS. Les contrôles et les tests Node.js de la version locale ne couvrent pas tous les comportements de la variante Firebase.

## Demander un compte étudiant

Sur la page de connexion, choisir **Créer un compte**, saisir son nom, son adresse e-mail et un mot de passe de 12 à 128 caractères, puis confirmer le mot de passe. Le compte ne donne aucun accès aux séances tant que l’administration ne l’a pas approuvé. La version Firebase et la version locale restent indépendantes.

Dans **Comptes → Demandes d’inscription → Examiner**, vérifier l’identité du demandeur auprès de l’établissement avant de sélectionner un groupe existant et de cliquer sur **Valider le compte**. Une demande peut aussi être refusée. L’application ne vérifie pas automatiquement la propriété de l’adresse e-mail et n’envoie pas de notification de validation. Sur le site de démonstration, utiliser uniquement des données fictives.
