# Architecture et pointage
PrésenceQR • ENSA Safi     /     Dossier technique     /     Version de démonstration

Un serveur HTTP Node.js 24.22.3 sert Vue 3 et une API de commandes. SQLite reste sur le même poste. Face à PocketBase, cette solution demande de programmer les sessions et les règles, mais concentre la sélection des champs et la transaction de pointage dans server.mjs. Face à PostgreSQL, un seul fichier simplifie la reprise. Les écritures sont sérialisées. Une importation ou un calcul de mot de passe synchrone peut ralentir les autres utilisateurs. Prévoir les imports hors cours.

A1 • Le serveur génère un jeton aléatoire de 24 octets remplacé après 60 secondes. Une photo ancienne échoue. Une photo relayée immédiatement reste utilisable. Une durée plus courte réduirait le temps de connexion. Le code à six chiffres expire au même moment. Dix essais par compte et minute permettent les erreurs de saisie et limitent les essais automatiques. Les deux chemins vérifient groupe, liste, fenêtre et absence de pointage. Une plage IP réduit les accès distants mais exige un réseau propre à la salle. Un contrôle visuel de l'enseignant peut repérer un prêt de compte au prix d'un appel plus long.

Le QR contient l'URL complète avec identifiant et secret dans le fragment. Ce fragment demeure dans le navigateur jusqu'à confirmation. Le serveur ne communique le code qu'au propriétaire dans la réponse state. La même route filtre les rafraîchissements périodiques. La correction M équilibre densité et tolérance pour une projection propre. La lisibilité reste à établir en salle.

B03 • L'impression HTML réutilise le tableau et les polices locales. Le choix du PDF dépend du dialogue système. pdf-lib donnerait une sortie téléchargeable contrôlée, mais imposerait de gérer pagination, polices et mise en page. Les barres HTML progress emploient les mêmes effectifs que le bilan et évitent une bibliothèque graphique.

Repères documentaires
> https://nodejs.org/api/sqlite.html
> https://pocketbase.io/docs/api-rules-and-filters/
> https://www.qrcode.com/en/about/error_correction.html
> https://developer.mozilla.org/en-US/docs/Web/API/Window/print
> https://pdf-lib.js.org/

# Contrôles et menaces
A2, A4, A7 • Le client est modifiable. Un formulaire qui masque le rôle ne suffit pas. Le serveur n'accepte la commande account que pour un administrateur agissant sur autrui. L'extrait de l'annexe expose un accès privilégié, choisit librement l'identité, fait confiance à l'horloge et au statut du client et autorise des écritures générales. Ici le cookie détermine l'identité, l'horloge serveur fixe l'arrivée et la clé composée interdit deux lignes. Les deux tentatives avec heure et identité ajoutées sont refusées dans test.mjs. Aucune version vulnérable n'a été déployée.

A10 • Matrice de la recette HTTP de test.mjs. Chaque ligne relie un abus à la vérification correspondante.

01   Visiteur sans session     /     state renvoie 401     /     RC-19
02   Compte désactivé     /     session révoquée immédiatement     /     RC-06
03   Étudiant changeant de rôle     /     account refusé     /     RC-14
04   Inscription libre     /     import refusé à l'étudiant     /     RC-02
05   Module non attribué     /     create vérifie les rattachements     /     RC-29
06   Enseignant tiers     /     open et manual vérifient owner     /     RC-19
07   Groupe étranger     /     point refuse le groupe B     /     RC-19
08   Horloge falsifiée     /     point refuse arrival     /     RC-12
09   Usurpation     /     point refuse uid     /     RC-13
10   Doublon     /     mise à jour conditionnelle unique     /     RC-10
11   Séance clôturée     /     test de phase avant écriture     /     RC-11
12   Lecture de camarades     /     state ne retourne aucune liste tierce     /     RC-15
13   Justification privée     /     motif absent du compte voisin     /     RC-30
14   Effacement du journal     /     aucune commande audit autorisée     /     RC-31
15   Code deviné     /     onzième essai refusé, statut 429     /     RC-22
16   Lecture des risques     /     aucune courbe ou ligne privée pour un étudiant     /     RC-26

# Couverture et performances
S13 • Lister et lire passent par state. Les accès individuels génériques sont fermés. Les noms entre parenthèses désignent les commandes de la recette HTTP. Aucune suppression physique n'est proposée par l'API.

Comptes • L'administration liste, importe, réinitialise et désactive (import, reset, account). Chacun lit son profil et remplace son propre secret (password). Les empreintes ne sont jamais renvoyées.

Catalogue • Administration en lecture et création (catalog). Enseignant limité aux groupes et à ses modules. Renommage et suppression verrouillés.

Séances • Enseignant propriétaire en création, lecture et transitions (create, open, close). Lecture de l'étudiant limitée aux séances de sa liste. Pas de suppression.

Pointages • Création personnelle (point), lecture individuelle ou par propriétaire (state), ajout et retrait manuels par le propriétaire (manual). Justification personnelle sur absence puis décision commentée du propriétaire (justify, decide). Risques calculés uniquement dans la séance du propriétaire.

Journal • Ajouts internes dans les transactions, lecture administrative. Deux déclencheurs SQL interdisent modification et suppression. L'opérateur système peut cependant remplacer le fichier ou les déclencheurs.

Limites • L'essai couvre le retrait manuel mais pas tous les croisements de rôles, l'expiration réelle sur 60 secondes, les déclencheurs SQL directement, les décisions répétées ou la révocation après chaque transition. Compléter avant validation S09.

A3 • Rafraîchissement toutes les 2,5 secondes, sans flux permanent. Avec 40 ou 120 étudiants connectés et un enseignant, environ 16 ou 48 lectures étudiantes par seconde et 0,4 lecture enseignant. Une liste réduite diminuerait les octets mais garderait la même fréquence. L'état complet devient coûteux sur un semestre.

Essai Node, performance.now, Windows, SQLite en mémoire, comptes connectés, requêtes concurrentes sans flux de suivi. 40 sur 40 en 32,3 ms, p95 26,9 ms. 120 sur 120 en 93,5 ms, p95 80,8 ms. Ces chiffres excluent Wi-Fi, authentification et disque. Relever la limite de fichiers du service et refaire le test en salle. Ressources initiales HTML, CSS et JS environ 178 ko sans compression, mesurées par somme des tailles.

# Fiche du modèle
I01 à I16, I20 • A5 et A6     /     Risque d'absence à la prochaine séance

Régression logistique sur le serveur. Le taux récent sur six séances représente la régularité, la série d'absences divisée par six signale une rupture et le matin représente une contrainte horaire hypothétique. La série commence à la séance la plus récente. En exploitation, seuls les historiques disponibles de cet enseignant sont utilisés. Aucune alerte sans historique. Un historique incomplet crée un décalage avec l'entraînement.

train.mjs • Graine 42. Pour chaque exemple, probabilité de présence uniforme entre 0,2 et 1, puis six tirages et un créneau équiprobable. La cible est aléatoire avec logit 0,35 - 3 × taux + 2 × série normalisée + 0,85 × matin. 1 406 absences sur 4 000 exemples. Mélange puis 2 800 apprentissage, 600 validation et 600 test. Pas de données réelles. Descente stochastique au pas 0,015. À seuil 50 %, F1 de validation de 0,524 à 5 époques et 0,560 à 60. Choix de 60 avant test.

Test     /     VP    FP    VN    FN     /     précision    rappel    F1
Modèle     /     119    43    351    87     /     0,735    0,578    0,647
Présence sous 50 %     /     116    61    333    90     /     0,655    0,563    0,606
Autre générateur     /     46    105    274    175     /     0,305    0,208    0,247

Graines 42 à 46, moyenne ± écart type • précision 0,712 ± 0,035, rappel 0,508 ± 0,075 et F1 0,591 ± 0,062. Rejouer la graine 42 donne le même fichier metrics.json. La précision mesure les alertes fondées, le rappel les absences retrouvées. L'annexe utilise le jeu d'apprentissage pour juger le modèle, ignore validation, référence et erreurs par classe. Une exactitude seule masque les absences manquées.

Cinq erreurs, 1 = présence. 001111 le matin reste sous le seuil malgré deux absences. 001000 l'après-midi déclenche une fausse alerte après deux absences. 111111 masque une rupture soudaine. 011110 donne trop de poids aux quatre présences. 010101 le matin manque le seuil de trois points.

Le second jeu favorise les absences l'après-midi et dépend peu de l'historique. La chute du F1 montre que les résultats dépendent du scénario simulé. Scores recalculés, sans stockage, sans poids à charger sur téléphone. Une fausse alerte peut stigmatiser. Réserver la suggestion à un échange volontaire, jamais à une sanction.

# Exploitation responsable
A8 • Conservation proposée à valider avec l'établissement. Les identités et les groupes servent à déterminer l'effectif. Les empreintes permettent l'authentification. Désactiver le compte au départ. Les présences servent au bilan jusqu'à la fin du semestre et à la résolution des contestations. Les motifs sont réservés à l'étudiant et à l'enseignant, mais les modifications archivées peuvent aussi apparaître à l'administrateur dans le journal. Éviter tout détail médical. Limiter les motifs à la période d'examen du dossier et le journal à un semestre après clôture.

L'opérateur doit organiser la purge à échéance, y compris les copies du journal. Une rotation de base par année, avec reprise des seuls comptes nécessaires, permet de retirer une archive entière. La désactivation ne vaut pas effacement. La purge individuelle reste à implémenter et tester. Les copies sur 30 jours conservent temporairement les anciennes données. Après restauration, réappliquer les retraits.

A9 • HTTP sur adresse IP expose identifiants, cookie et données à qui peut observer le trafic. Utiliser exclusivement des mots de passe dédiés. Exiger 12 caractères au minimum pour réduire les secrets trop courts. Le sel aléatoire et scrypt protègent le stockage. Huit tentatives par adresse électronique et 240 par IP par minute limitent les essais tout en ménageant un groupe derrière une IP. Une attaque ciblée peut gêner la connexion légitime.

Un réseau Wi-Fi isolé limite les personnes ayant accès au service mais ne chiffre pas HTTP de bout en bout. Une autorité locale avec certificat pour l'IP protège le transport si chaque appareil lui fait confiance, au prix de la distribution et du renouvellement. L'essai sur second poste reste à réaliser avec des comptes fictifs et l'autorisation de l'école. Les bibliothèques figées doivent faire l'objet d'une revue avant mise en service.

> https://developer.mozilla.org/en-US/docs/Web/Security/Transport_Layer_Security
> https://nodejs.org/api/crypto.html#cryptoscryptsyncpassword-salt-keylen-options

A11 • À compléter par les cinq membres. Joindre les contributions et relectures vérifiables, les désaccords réellement tranchés, les extraits datés du backlog des semaines 2 et 4 et le retour collectif. Les essais réseau, l'installation sur machine neuve et la soutenance restent à documenter.
