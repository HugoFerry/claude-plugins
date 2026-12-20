---
name: publier
description: Publie une nouvelle version du plugin hugo-fy sur GitHub. Récupère les changements faits ailleurs, vérifie, augmente le numéro de version, commite, puis pousse après accord, pour que les autres ordinateurs reçoivent la mise à jour.
argument-hint: "[patch | minor | major, ou résumé des changements]"
disable-model-invocation: true
background: false
allowed-tools: Read Edit Bash(git *) Bash(node *) Bash(claude plugin validate *) Bash(echo *)
---

# Publier une nouvelle version de hugo-fy

Demande : $ARGUMENTS

## État du dépôt

!`node "${CLAUDE_SKILL_DIR}/scripts/etat-depot.mjs" "${CLAUDE_SKILL_DIR}"`

## Principes

- Le plugin tourne depuis une copie dans le cache de Claude Code (`~/.claude/plugins/cache/`), qui n'est pas un dépôt : l'en-tête ci-dessus retrouve le dépôt par la marketplace installée depuis un dossier local (`scripts/etat-depot.mjs`).
- Le numéro de version de `plugins/hugo-fy/.claude-plugin/plugin.json` décide des mises à jour : les autres ordinateurs ne reçoivent une nouvelle version que s'il change.
- Rien n'est poussé sans l'accord de l'utilisateur. En mode non interactif, arrête-toi avant le push.
- Au moindre échec (conflit, validation, test), arrête-toi et explique.

## Étapes

1. **Vérifier le dépôt.** La première ligne de l'état ci-dessus donne le dépôt (`Dépôt : …`) : toutes les commandes suivantes se lancent à sa racine. Si elle dit « PAS DE DÉPÔT GIT ICI », aucun clone local n'est connu : le plugin a été installé depuis GitHub et ne peut pas être modifié sur place. Explique alors comment faire : `git clone https://github.com/HugoFerry/claude-plugins.git`, puis installer le plugin depuis ce dossier (voir le README).
2. **Récupérer les changements faits ailleurs** avec `git pull --rebase`. En cas de conflit, arrête-toi.
3. **Faire le point.** Liste les changements depuis la dernière version, à partir de `git log` et `git diff` depuis le dernier commit « Version … ». Déduis-en le type de version, sauf si l'argument le précise :
   - **patch** (0.2.0 vers 0.2.1) : correction, précision d'un texte ;
   - **minor** (0.2.0 vers 0.3.0) : nouveau skill, agent ou hook, ou comportement modifié ;
   - **major** (0.2.0 vers 1.0.0) : commande renommée ou supprimée, qui casse les habitudes.
4. **Vérifier.**
   - **Report dans les projets** : si un modèle que `demarrer-projet` copie dans les projets a changé (`references/reglages.md`, `references/modele-claude-md.md`, ou un fichier que son étape « Mise en place » crée dans le projet), il faut une nouvelle entrée datée de cette version dans `plugins/hugo-fy/skills/mettre-a-niveau/references/changements.md`, sinon les projets déjà en place ne recevront jamais l'amélioration. S'il en manque une, arrête-toi et propose-la. Une entrée déjà publiée ne se modifie pas : on en ajoute une nouvelle.
   - `claude plugin validate .` et `claude plugin validate ./plugins/hugo-fy` : aucune erreur.
   - `npx -y @avifen/agnix --target claude-code .` : aucune erreur sur les `SKILL.md`, `CLAUDE.md`, `AGENTS.md`, hooks et MCP.
   - Tous les tests : `node tests/<dossier>/lancer.mjs`, pour chaque dossier de `tests/`.
5. **Mettre à jour.**
   - Le champ `version` de `plugins/hugo-fy/.claude-plugin/plugin.json`.
   - Le tableau « Contenu » du README, si un skill, un agent ou un hook a été ajouté, retiré ou a changé de rôle.
6. **Récapituler et demander l'accord :** version actuelle et nouvelle, liste des changements, résultat des vérifications.
7. **Publier**, après accord.
   - Commit « Version X.Y.Z : <résumé> », avec le détail des changements dans le corps du message.
   - `git push`.
   - Vérifier avec `git status -sb` que la branche est à jour avec `origin`.
8. **Conclure** en rappelant comment les autres ordinateurs reçoivent la mise à jour :
   - avec les mises à jour automatiques activées, au prochain démarrage de Claude Code, puis `/reload-plugins` ;
   - sinon, `claude plugin marketplace update hugoferry` puis `claude plugin update hugo-fy@hugoferry`.

   Sur un ordinateur où le plugin est installé depuis un dossier cloné, il suffit de faire `git pull` dans ce dossier.
