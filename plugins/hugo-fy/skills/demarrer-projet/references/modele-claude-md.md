# Modèle de CLAUDE.md

But : dire à Claude ce qu'il ne peut pas deviner en lisant le code, en moins de 80 lignes. Ce fichier est chargé à chaque session : chaque ligne a un coût.

```markdown
# <Nom du projet>

<Une ou deux phrases : ce que fait le projet, pour qui, sur quelles plateformes.>

## Commandes

- `<commande>` : <rôle>
- Avant de considérer une modification comme terminée : `<vérification complète>`

## Architecture

- `<dossier>/` : <rôle, et ce qu'il a le droit d'importer>

## Règles

- <Convention ou piège non évident, avec sa raison.>

## Git

- <Convention de commit, branches, ce que déclenche un push.>

## Où on en est (optionnel, recommandé sur plusieurs sessions)

- <Étape en cours, dernier lot commité, état distant si pertinent.>

## Quand Hugo ouvre une session sans consigne précise (optionnel)

- <Quoi relire et proposer en quelques lignes.>
```

## À mettre

- Les commandes exactes, et la vérification complète à lancer avant de dire « fini ».
- L'architecture, à raison d'une ligne par dossier important.
- Les règles non évidentes, avec leur raison. Exemple tiré de NutriTrack : « modifier le seed impose d'incrémenter `SEED_VERSION`, sinon les téléphones déjà installés ne voient pas le changement ».
- Ce que déclenche un push : CI, déploiement, build d'une application.
- Sur un projet suivi sur plusieurs sessions : les sections courtes « Où on en est » et « Quand Hugo ouvre une session sans consigne précise » pour reprendre sans fouiller git ou la base.
- Si le projet a des secrets en local, la façon de s'en servir sans les voir :
  - les scripts chargent le fichier eux-mêmes, par exemple `process.loadEnvFile(".env.local")` en Node ;
  - aucune commande ne nomme ce fichier, car le hook de protection des secrets du kit la bloquerait ;
  - pour chercher une clé qui aurait fuité, `git grep` (fichiers suivis seulement), jamais `grep -r`, qui lirait le fichier de secrets.

## À ne pas mettre

- Les préférences personnelles : elles sont dans `~/.claude/CLAUDE.md`.
- Ce que le code montre déjà clairement.
- Les procédures longues : elles vont dans un skill.
- Les secrets.

## Taille et découpage

- `CLAUDE.md` racine : **≤ 20 000 octets** (viser moins de 80 à 150 lignes).
- Chaque fiche `.claude/rules/<sujet>.md` ou `<dossier>/CLAUDE.md` : **≤ 12 000 octets**.
- Quand un sujet grossit, délester son détail dans `.claude/rules/<sujet>.md` (avec champ `paths`) ou `<dossier>/CLAUDE.md`, et garder seulement une table d'index à la racine.

## AGENTS.md (pointeur pour Codex et autres agents)

- `AGENTS.md` à la racine reste un pointeur minimal **< 1 Ko** qui renvoie à `CLAUDE.md` (source unique de vérité) et aux fiches `.claude/rules/` ou `<dossier>/CLAUDE.md`, pour éviter toute dérive et préserver la limite cumulée de 32 KiB (`project_doc_max_bytes`) de Codex.
- `AGENTS.md` (et `.codex/` / `.agents/` s'ils existent) sont suivis dans git, en excluant explicitement dans `.gitignore` tout fichier privé/local qu'un skill copierait (par exemple un carnet local).

```markdown
# Instructions pour les agents

La source unique des règles, commandes et conventions de ce projet est [CLAUDE.md](CLAUDE.md).

- **Lis `CLAUDE.md` en entier avant toute action.**
- **Ne recopie jamais les règles ici** : ce fichier reste un pointeur court (< 1 Ko) pour éviter toute dérive et préserver le budget cumulé de 32 KiB (`project_doc_max_bytes`).
- Si le projet découpe des règles par sujet (`.claude/rules/*.md` ou `<dossier>/CLAUDE.md`), lis la fiche du domaine concerné avant d'agir.
- Applique toutes les règles qui nomment « Claude » à l'agent qui exécute la session, sans modifier les chemins `.claude/`.
```

Langue : celle du projet.
