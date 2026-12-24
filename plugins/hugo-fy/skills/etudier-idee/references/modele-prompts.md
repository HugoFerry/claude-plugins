# Modèle des prompts de docs/prompts/

Chaque prompt sert à un moment précis du projet. La future session « <Projet> Local » les exécutera sans le contexte de l'étude : chacun doit se suffire à lui-même, en renvoyant aux documents du dossier.

## Les fichiers

| Fichier | Pour qui | Contenu |
|---|---|---|
| `README.md` | L'utilisateur | Le tableau des prompts, dans l'ordre des étapes : quand s'en servir, et pour qui |
| `00-demarrage-session-locale.md` | Claude, via `/hugo-fy:demarrer-projet` | Ce qu'il faut lire, les règles propres au projet pour son CLAUDE.md, l'outillage de la première étape, les agents du projet |
| `01-…` | Des tiers (amis, utilisateurs) | Le test du besoin de l'étape −1, avec sa décision de fin |
| `02-…` | Des plateformes (inscription, support) | Les textes à envoyer par l'utilisateur, avec leur délai et le canal |
| `03-…` et suivants | Claude | Une étape chacun : l'étape 0, puis chaque version |
| `…-agents.md` | Claude | Les brouillons des agents du projet, avec leur modèle et le moment de leur création |

## La forme de chaque prompt destiné à Claude

1. **Avant** :
   - les préconditions, reliées aux critères de fin de la feuille de route ;
   - les actions de l'utilisateur, au moment où elles interviennent.
2. **Le prompt à coller**, dans un bloc de texte, qui contient :
   - les documents à relire ;
   - le modèle et l'effort à choisir pour la session, en tête ;
   - un plan à présenter avant de coder, avec les moments où l'effort change : une fois le plan validé, la session applique ces changements elle-même, ou dit à l'utilisateur quoi régler si elle ne le peut pas ;
   - le périmètre, découpé en lots qu'une session peut boucler ;
   - les vérifications avant de dire « fini » ;
   - le mode de travail.
3. **Après** : ce que l'utilisateur valide lui-même, et la suite.

## Les leçons à appliquer (tirées des relectures d'une étude précédente)

- **Rien n'est cité sans être créé avant.** Chaque commande, script npm, branche, fichier ou dossier cité dans un prompt doit être créé par un prompt antérieur, ou par le même prompt avant d'être utilisé (exemple : un `npm run preview` qu'aucun prompt ne créait). C'est un point de la grille de cohérence.
- **Des dossiers nommés pour les médias tiers.** Un prompt qui manipule des images, des sons ou des fichiers de tiers donne leurs dossiers exacts et les motifs exacts du `.gitignore`. « Tout média tiers hors de git » ne suffit pas : les dérivés finissent commités.
- **Un squelette dans un dossier qui n'est pas vide** se génère dans un sous-dossier temporaire, puis se déplace, après le commit de l'étude ; jamais d'option d'écrasement.

- **Claude ne voit aucune clé.**
  - L'utilisateur crée lui-même les fichiers de secrets et pose les secrets en ligne.
  - Les scripts chargent `.env.local` eux-mêmes (`process.loadEnvFile(".env.local")`) : une commande qui nomme ce fichier est bloquée par le hook de protection des secrets du kit.
  - Pour chercher une clé qui aurait fuité, `git grep`, jamais `grep -r`.
- **Les identifiants réels des personnes** (pseudos, identifiants de compte) ne vont jamais dans un fichier suivi par git : ni migration, ni jeu de données de départ, ni fixture, ni script.
- **Des fixtures de test anonymisées entièrement** : les personnes, mais aussi les identifiants et les horodatages qui permettraient de les retrouver.
- **Des valeurs attendues produites par un calcul indépendant** du code testé. Sinon, le test est circulaire.
- **Les agents du projet** sont créés au prompt 00, et la session est rouverte avant l'étape suivante : un agent créé dans une session n'y est pas utilisable.
- **Les actions humaines sont annoncées au bon moment**, avec la commande exacte : création de comptes, droits à demander, invitations, déploiement.
- **Un jalon entre deux lots**, quand le lot suivant a besoin de vraies données ou de vrais utilisateurs.
- **Rien n'est poussé ni publié sans la demande de l'utilisateur.**
- **Les retours du groupe et des plateformes** vont dans `docs/retours.md`. Les prompts des versions suivantes le relisent.
