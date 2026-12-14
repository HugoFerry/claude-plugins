---
name: mettre-a-niveau
description: Reporte dans un projet déjà en place les améliorations du kit hugo-fy faites depuis sa mise en place (règles de permissions, hooks, .gitattributes, REVIEW.md…), d'après le journal des changements du kit, et commite seulement ses propres fichiers. Lancé par l'utilisateur, par exemple quand le hook de démarrage signale des améliorations à appliquer en session ; la tâche planifiée hebdomadaire suit la même procédure pour les améliorations automatiques.
argument-hint: "[chemin du projet, par défaut le dossier courant]"
disable-model-invocation: true
background: false
---

# Mettre un projet à niveau avec le kit

Projet : l'argument, sinon le dossier courant (la racine principale du dépôt git, même depuis un worktree).

## Principes
- **Le journal fait foi** : `references/changements.md` (dans le dossier de ce skill) décrit chaque amélioration, avec sa rubrique **Automatique**, sa condition, son changement et sa vérification. Rien d'autre n'est modifié, et aucune entrée n'est appliquée à l'aveugle : adapte-la au projet, et tranche les cas limites comme le journal le dit.
- **Le repère** `.hugo-fy.json`, à la racine du projet, dit ce qui est déjà traité : `{ "version": "X.Y.Z", "mis_a_jour_le": "AAAA-MM-JJ", "appliques": [ids], "ecartes": { "id": "raison" } }`. Une entrée appliquée ou écartée n'est plus reproposée. Une entrée qui attend (fichier occupé, tests à lancer, accord de Hugo) n'y figure pas : elle reviendra.
- **Le travail de Hugo n'est jamais touché.** Si un fichier que l'entrée doit modifier figure parmi les changements non commités, l'entrée attend. Une entrée qui retouche tout le dépôt (`fins-de-ligne`) attend un dépôt sans aucun changement non commité.
- **Un seul commit, avec seulement les fichiers de la mise à niveau** : `git add -- <fichiers>` puis `git commit -m "<message>" -- <fichiers>`. Jamais `git add -A`, `git add .`, `git commit -a`, `git stash` ni `git reset`, sauf la renormalisation qu'une entrée demande expressément (`fins-de-ligne`, en session, dépôt propre). Rien n'est poussé.
- **Fichiers protégés** (tout `.claude/`, `.mcp.json`) : Claude Code demande l'accord de Hugo pour les écrire. En session, c'est normal : montre-lui le changement avant. Ne contourne jamais une écriture refusée par un autre moyen (script, shell).

## Étapes
1. **État.** Lance `node "<dossier de ce skill>/scripts/etat-projets.mjs" "<dossier parent du projet>"` et lis la ligne du projet : `etat`, `raison`, `en_attente`, `fichiers` (changements non commités de Hugo).
   - `a-jour` : dis-le et arrête-toi.
   - `occupe` (fichier modifié, session ou commit de moins de 2 h, opération git en cours, autre branche que la principale) : en session, c'est sans doute la session en cours, donc continue si la branche est la principale et qu'aucune opération git n'est en cours ; sinon, dis pourquoi et arrête-toi.
   - `arrete`, `non-mis-en-place`, `pas-de-git` : rien à faire (pour un projet pas encore mis en place, c'est `/hugo-fy:demarrer-projet`).
2. **Examiner chaque entrée en attente**, dans l'ordre du journal : vérifie sa condition dans le projet (lis les fichiers, cherche avec Grep).
   - Condition non remplie, ou le projet fait déjà aussi bien : écarte, avec la raison en une phrase.
   - Remplie : prépare le changement, adapté au projet. En session, présente à Hugo en une fois tout ce que tu vas changer, et attends son accord.
3. **Appliquer**, puis faire la **vérification** de chaque entrée. Si une vérification échoue, annule ce changement : `git checkout -- <fichier>` pour un fichier suivi, suppression d'un fichier que tu as créé. L'entrée reste en attente, avec la raison.
4. **Mettre à jour le repère** : les ids appliqués dans `appliques`, les écartés dans `ecartes` avec leur raison, `version` (celle du plugin, dans `.claude-plugin/plugin.json` du kit) et `mis_a_jour_le`. Crée le fichier s'il n'existe pas.
5. **Commiter** les fichiers modifiés et le repère : message « Mise à niveau hugo-fy X.Y.Z : <ce qui a changé, en une phrase> », ou dans la convention de commit du projet si son CLAUDE.md ou son historique en fixent une (langue, format `type(scope): …`), en gardant « hugo-fy X.Y.Z », avec le pied d'attribution demandé dans la session. Si `git add` ou `git commit` échoue, annule tes changements comme à l'étape 3 et dis pourquoi : ne laisse jamais des fichiers modifiés non commités, qu'on prendrait pour du travail de Hugo.
6. **Rendre compte** : un tableau des entrées (appliquée, écartée et pourquoi, en attente et pourquoi), le commit, et ce qui reste à faire par Hugo.
