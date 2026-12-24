# Les plugins Claude Code de Hugo Ferry

Cette marketplace, `hugoferry`, contient pour l'instant un plugin : **hugo-fy**, mon kit Claude Code, réutilisable dans tous mes projets.

## Contenu de hugo-fy

| Élément | Rôle |
|---|---|
| Skill `/hugo-fy:aide-memoire` | Les briques de Claude Code, les commandes utiles, le choix entre travailler seul, avec des sous-agents ou en équipe, la façon de formuler une demande, l'autocritique et la relecture adverse |
| Skill `/hugo-fy:etudier-idee` | Étudier une idée de projet avant de la lancer : recherches sourcées, synthèse, critiques chargés de la réfuter, puis un dossier (faisabilité, prompts de chaque étape) vérifié par une relecture adverse en plusieurs tours. Lancé seulement par l'utilisateur ; une quinzaine d'agents |
| Skill `/hugo-fy:demarrer-projet` | Mettre en place un projet, neuf ou existant : CLAUDE.md, permissions, hooks, agents propres au projet. Lancé seulement par l'utilisateur |
| Skill `/hugo-fy:bilan` | Repérer, à partir des sessions et de l'historique git, ce qui mérite de devenir un skill, un hook, un agent ou une partie du kit, et ce qui ne sert plus. Lancé seulement par l'utilisateur |
| Skill `/hugo-fy:mettre-a-niveau` | Reporter dans un projet déjà en place les améliorations du kit faites depuis sa mise en place (journal `references/changements.md`, repère `.hugo-fy.json` dans le projet). Ne commite que ses propres fichiers. Une tâche planifiée du mardi applique seule les améliorations sans risque ; les autres (fichiers protégés de Claude Code, tests) se font en session |
| Skill `/hugo-fy:publier` | Publier une nouvelle version du kit : récupérer les changements, vérifier, augmenter la version, commiter et pousser après accord. Lancé seulement par l'utilisateur |
| Agents `relecteur`, `critique` et `verificateur` | `relecteur` (Sonnet) relit du code sans le modifier. `critique` (Opus) attaque un plan, un document ou des prompts en se mettant à la place de celui qui devra les exécuter. `verificateur` (Haiku) lance tests, typecheck, lint et build, et ne rend que les échecs |
| Hook `proteger-secrets` | Empêche Claude de lire ou de modifier un fichier secret (`.env`, clés, keystores, identifiants), avec un outil comme dans le terminal (Bash, PowerShell, terminal de l'app de bureau), sans bloquer un simple texte qui cite un de ces noms. Les modèles comme `.env.example` restent lisibles |
| Hook `proteger-commandes` | Bloque les commandes destructrices irréversibles (`git reset --hard`, `git push --force/-f` sans `--force-with-lease`, `git clean -f`, `git checkout -- .`, `git restore .`, `git branch -D`, `rm -rf` / `Remove-Item -Recurse -Force` sur cible critique) dans Bash, PowerShell et le terminal de l'app de bureau |
| Hook `avertir-projet` | Au début de chaque session dans un projet, fait dire à Claude où en est le projet : la dernière mise à niveau automatique (faite, partielle ou sautée, et pourquoi), les améliorations du kit en attente et qui les appliquera, et les changements non commités oubliés depuis plus de 12 heures |
| Hook `rappel-modele` | Au début de chaque session, rappelle à Claude d'annoncer le modèle et l'effort conseillés avant une tâche, et de les fixer pour chaque sous-agent |

S'installent avec le kit : `claude-code-setup` et `claude-md-management`, de la marketplace officielle d'Anthropic.

Prérequis : Node.js, utilisé par le hook et par les scripts de `bilan` et d'`etudier-idee`. `etudier-idee` passe de préférence par l'outil Workflow de Claude Code, et sinon par des sous-agents classiques.

## Installer

```bash
claude plugin marketplace add https://github.com/anthropics/claude-plugins-official.git
claude plugin marketplace add https://github.com/HugoFerry/claude-plugins.git
claude plugin install hugo-fy@hugoferry
```

- **La première commande** n'est utile que si la marketplace officielle n'est pas encore déclarée. C'est elle qui fournit les dépendances du kit. Garde l'adresse HTTPS complète : la forme courte `anthropics/claude-plugins-official` passe par SSH et échoue sans clé SSH.
- **Mises à jour automatiques.** Elles sont désactivées par défaut pour une marketplace personnelle. Pour les activer, lance `claude` dans un terminal, tape `/plugin`, ouvre l'onglet « Marketplaces », choisis `hugoferry`, puis « Enable auto-update ». Sinon, mets à jour à la main :

  ```bash
  claude plugin marketplace update hugoferry
  claude plugin update hugo-fy@hugoferry
  ```
- **Sous Windows**, si l'installation échoue avec « Filename too long », le dossier de configuration de Claude est trop profond : Windows limite les chemins à 260 caractères.

## Faire évoluer le kit

Sur l'ordinateur où l'on modifie le kit, on l'installe depuis le dossier cloné plutôt que depuis GitHub. Il est alors lu sur place : une modification s'applique dès la session suivante, sans réinstaller.

```bash
git clone https://github.com/HugoFerry/claude-plugins.git
claude plugin marketplace add <chemin du dossier cloné>
claude plugin install hugo-fy@hugoferry
```

Pour publier une modification, lance `/hugo-fy:publier` : il récupère les changements faits ailleurs, vérifie, augmente la version (sans quoi les autres ordinateurs ne voient rien), commite et pousse après accord.

Pour un essai ponctuel sans rien installer :

```bash
claude --plugin-dir ./plugins/hugo-fy
```

## Partager avec Antigravity

Les mêmes `skills/`, `agents/`, `rules/` et hooks de sécurité (`proteger-secrets`, `proteger-commandes`, compatibles à la fois Claude Code et Antigravity) sont partagés sans duplication dans `%USERPROFILE%\.gemini\config\plugins\hugo-fy\` :
- `plugin.json` et `hooks.json` au format natif Antigravity ;
- jonctions Windows vers `plugins/hugo-fy/skills`, `plugins/hugo-fy/agents` et `plugins/hugo-fy/rules` (source unique de vérité) :

```powershell
cmd /c mklink /J "$env:USERPROFILE\.gemini\config\plugins\hugo-fy\skills" "C:\HugoProjects\claude-plugins\plugins\hugo-fy\skills"
cmd /c mklink /J "$env:USERPROFILE\.gemini\config\plugins\hugo-fy\agents" "C:\HugoProjects\claude-plugins\plugins\hugo-fy\agents"
cmd /c mklink /J "$env:USERPROFILE\.gemini\config\plugins\hugo-fy\rules" "C:\HugoProjects\claude-plugins\plugins\hugo-fy\rules"
```

## Tests

```bash
claude plugin validate .
claude plugin validate ./plugins/hugo-fy
node tests/proteger-secrets/lancer.mjs
node tests/proteger-commandes/lancer.mjs
node tests/publier/lancer.mjs
node tests/rappel-modele/lancer.mjs
node tests/bilan/lancer.mjs
node tests/etudier-idee/lancer.mjs
```
