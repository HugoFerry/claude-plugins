---
name: demarrer-projet
description: Met en place Claude Code dans un projet, neuf ou existant. Écrit le CLAUDE.md, règle les permissions et les hooks, et ajoute les agents propres au projet, en s'appuyant sur l'analyse de claude-code-setup.
argument-hint: "[description du projet, s'il est neuf]"
disable-model-invocation: true
background: false
allowed-tools: Read Glob Grep Bash(pwd) Bash(ls *) Bash(git rev-parse *) Bash(echo *)
---

# Démarrer un projet avec Claude Code

Demande : $ARGUMENTS

## État du dossier

!`pwd`

!`ls -A | head -40`

!`git rev-parse --is-inside-work-tree 2>/dev/null || echo "pas un dépôt git"`

!`ls -d CLAUDE.md .claude 2>&1 || echo "(au moins l'un des deux est absent)"`

## Principes

- Les règles personnelles de l'utilisateur sont déjà dans `~/.claude/CLAUDE.md` : ne les recopie pas dans le projet.
- Le kit fournit déjà, dans tous les projets, les agents `relecteur`, `critique` et `verificateur`, ainsi que la protection des fichiers secrets : ne les recrée pas.
- Pas de skill au départ : les skills naissent de l'usage (`/hugo-fy:bilan`), sauf pour une procédure déjà connue et répétitive.
- N'écris rien avant d'avoir présenté le plan et obtenu l'accord. Le plan donne le modèle et l'effort, avec les moments où l'effort change ; une fois validé, la session applique ces changements elle-même (règle « Modèle et effort » du CLAUDE.md global). En mode non interactif, arrête-toi après le plan.
- Ne commite et ne pousse rien sans demande.
- Si un CLAUDE.md ou un `.claude/` existe déjà, complète-les sans écraser ce qui s'y trouve.

## Étapes

1. **Comprendre le projet.**
   - Si le dossier contient une étude faite par `/hugo-fy:etudier-idee` (`docs/faisabilite.md`, `docs/prompts/`), lis-la d'abord : elle donne les décisions déjà prises, les règles du projet et la feuille de route.
   - Projet existant : lis le README, le manifeste (`package.json`, `pyproject.toml`, `build.gradle`…), la structure des dossiers, la CI et les tests. Repère les commandes de build, de test, de lint et de formatage, ainsi que les fichiers sensibles (secrets, fichiers générés, clés).
   - Dossier vide : pose en une seule fois les questions utiles (objectif, utilisateurs, plateforme, contraintes) et propose une stack avec ta recommandation. Une fois validée, crée le squelette avec l'outil officiel de la stack, puis continue comme pour un projet existant.
   - **Squelette dans un dossier qui n'est pas vide** (une étude, un `IDEE.md`) : propose d'abord de commiter ce qui existe, puis génère le squelette dans un sous-dossier temporaire et déplace son contenu à la racine. N'utilise jamais une option d'écrasement (`--overwrite`, `--force`) : elle vide le dossier.
   - **Catalogue et veilles** : si le CLAUDE.md global indique un catalogue de skills et de MCP ou un index de veilles, cherches-y ce qui servirait au projet et propose-le dans le plan, avec sa description et sa date. Tu n'installes rien toi-même.
2. **Recommandations.** Lance le skill `claude-code-setup:claude-automation-recommender`. Garde ce qui sert ce projet dès maintenant, et écarte le reste en une ligne chacun.
3. **Plan.** Présente en une fois ce que tu vas créer (fichiers et contenu résumé) et pourquoi. Attends l'accord.
4. **Mise en place.**
   - Git : `git init -b main` si besoin (sur ce PC, `git init` seul crée `master`), et un `.gitignore` qui exclut les secrets, les dépendances et les builds. Si le projet vérifie des fichiers mot pour mot ou par empreinte (sha256, citations), ajoute un `.gitattributes` qui fixe leurs fins de ligne (`* text=auto eol=lf`, ou `-text` pour les instantanés) : ce PC a `core.autocrlf=true`.
   - `REVIEW.md` à la racine : les règles que `/code-review` doit vérifier dans ce projet, tirées du CLAUDE.md (par exemple « aucune clé dans le code client », « aucun import de la 3D hors de son dossier »). Court : 5 à 10 règles vérifiables.
   - `CLAUDE.md` : suis [references/modele-claude-md.md](references/modele-claude-md.md).
   - `AGENTS.md` à la racine : pointeur court (< 1 Ko) vers `CLAUDE.md`, suivant [references/modele-claude-md.md](references/modele-claude-md.md), suivi dans git.
   - `.claude/settings.json` : permissions et hooks selon [references/reglages.md](references/reglages.md). Préviens l'utilisateur qu'il verra une demande d'autorisation. Claude Code protège toujours ses propres fichiers de configuration, parce que les modifier revient à changer ses permissions. Sans interface, l'écriture est refusée : donne alors le contenu à l'utilisateur pour qu'il crée le fichier lui-même.
   - Agents propres au projet (par exemple un vérificateur métier), seulement si l'analyse en montre le besoin, dans `.claude/agents/`.
   - Connecteurs MCP : seulement ceux qui servent dès maintenant. Préfère un outil en ligne de commande quand il existe.
   - Le repère `.hugo-fy.json` à la racine : `{ "version": "<version du kit>", "mis_a_jour_le": "AAAA-MM-JJ", "appliques": [<tous les identifiants du journal ../mettre-a-niveau/references/changements.md>], "ecartes": {} }`. Un projet neuf suit déjà tous les modèles ; le repère dit à `/hugo-fy:mettre-a-niveau` et à la tâche hebdomadaire de ne lui reporter que les améliorations à venir. Si tu as écarté un modèle pour ce projet (pas de `REVIEW.md`, par exemple), mets son identifiant dans `ecartes` avec la raison.
5. **Vérification.**
   - Lance les commandes notées dans CLAUDE.md (tests, lint, build) pour prouver qu'elles fonctionnent.
   - Teste chaque hook : modifie un fichier exprès pour le déclencher, puis annule la modification.
   - Vérifie que chaque fichier JSON est valide.
   - Pour chaque agent créé, vérifie que son en-tête YAML est valide. Son essai réel attend la session suivante, car la liste des agents se lit au démarrage : dis-le à l'utilisateur.
6. **Bilan.**
   - Un tableau de ce qui a été créé, avec la raison de chaque élément.
   - Ce qui n'a pas pu être vérifié.
   - Une **autocritique** de la mise en place, en 5 points concrets au plus : ce qui est fragile (une règle devinée, un hook lent, une permission large), et ce qu'il faudra revoir après quelques sessions.
   - Un message de commit proposé.
   - Un rappel : lancer `/hugo-fy:bilan` après quelques sessions de travail.
