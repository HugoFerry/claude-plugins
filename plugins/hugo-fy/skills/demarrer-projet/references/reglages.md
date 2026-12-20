# Permissions et hooks du projet

## `.claude/settings.json`

Ce fichier est partagé via git. Les réglages personnels, non partagés, vont dans `.claude/settings.local.json`, qui doit être ignoré par git.

```json
{
  "permissions": {
    "allow": ["Bash(npm test *)", "Bash(npm run lint *)", "Bash(npm run typecheck *)"],
    "deny": ["Read(./.env)", "Read(./.env.local)", "Read(./.env.*.local)", "Read(./.env.production)", "Read(./.env.development)"]
  }
}
```

- **`allow`** : uniquement les commandes du projet sans risque (tests, lint, typecheck, build). Jamais une commande qui publie, déploie ou supprime.
- **`deny`** : les fichiers secrets que Claude ne doit pas lire. N'écris pas de motif large comme `.env.*` : il bloquerait aussi le fichier d'exemple sans valeurs (`.env.example`), que le hook du kit autorise exprès. Le hook `proteger-secrets` du kit couvre de toute façon tous les fichiers d'environnement : ces règles sont une seconde barrière.
- **Serveurs MCP d'un service en ligne** (Supabase, Vercel…) : déclare-les dans `.mcp.json` en les limitant au projet quand le service le permet (par exemple `project_ref` pour Supabase). Mets en `allow` leurs outils de lecture et en `ask` ceux qui écrivent, déploient ou lancent du SQL.
- La syntaxe des règles évolue. En cas de doute, vérifie-la sur https://code.claude.com/docs/en/permissions.

## Hooks selon la stack

| Signal dans le projet | Hook | Événement |
|---|---|---|
| Linter configuré (oxlint, eslint, ruff) | Lint du fichier modifié, erreurs renvoyées à Claude | `PostToolUse`, matcher `Edit\|Write` |
| Formateur configuré (prettier, black) | Formatage du fichier modifié | `PostToolUse`, matcher `Edit\|Write` |
| Fichiers à ne jamais modifier (générés, fichiers de verrouillage) | Blocage, avec la raison | `PreToolUse`, code de sortie 2 |
| Tests rapides (moins de 10 secondes) | Tests à la fin du tour, seulement si le code a changé | `Stop` |

Un hook `Stop` qui renvoie le code 2 oblige Claude à continuer. Pour éviter une boucle sans fin quand un test reste rouge, le script doit sortir avec 0 si le champ `stop_hook_active` de son entrée vaut `true`.

Règles pour un bon hook :
- **Rapide :** quelques secondes au plus.
- **Ciblé :** il ne traite que le fichier concerné.
- **Silencieux quand tout va bien.**
- **Portable :** un script Node pour les projets JavaScript ou TypeScript, Python sinon. Évite `jq`, absent sur Windows.
- **Forme « exec »** (`"command": "node", "args": [...]`, sans shell) : une note de septembre 2026 dit que la documentation des hooks la recommande pour un script désigné par un chemin. Vérifie-le sur https://code.claude.com/docs/en/hooks avant de l'utiliser ; sinon, garde la forme du modèle ci-dessous, qui a fait ses preuves.

## Modèle : lint d'un projet JavaScript ou TypeScript

À ajouter dans `.claude/settings.json` :

```json
"hooks": {
  "PostToolUse": [
    {
      "matcher": "Edit|Write",
      "hooks": [
        { "type": "command", "command": "node \"$CLAUDE_PROJECT_DIR/.claude/hooks/lint-fichier.mjs\"", "timeout": 30 }
      ]
    }
  ]
}
```

Fichier `.claude/hooks/lint-fichier.mjs` (remplacer `oxlint` par le linter du projet) :

```js
// Hook PostToolUse : lance le linter sur le fichier que Claude vient de modifier
// et lui renvoie les erreurs (code de sortie 2). Silencieux quand tout va bien.
import { execSync } from 'node:child_process';

let input = '';
for await (const chunk of process.stdin) input += chunk;
const file = JSON.parse(input).tool_input?.file_path ?? '';
if (!/\.[cm]?[jt]sx?$/.test(file)) process.exit(0);

try {
  execSync(`npx --no-install oxlint --deny-warnings "${file}"`, { stdio: 'pipe' });
} catch (e) {
  process.stderr.write(
    `Lint de ${file} : corrige ce que ta modification a introduit, ` +
      `et laisse le lint vert : le script lint du projet échoue au moindre avertissement.\n` +
      `${e.stdout ?? ''}${e.stderr ?? ''}`,
  );
  process.exit(2);
}
```

Beaucoup de linters terminent sans erreur quand ils ne trouvent que des avertissements, et le hook ne dirait alors rien. Force-les : `--deny-warnings` pour oxlint, `--max-warnings 0` pour eslint.

Tester le hook : introduire exprès un problème de lint dans un fichier (par exemple une instruction `debugger`), vérifier que Claude reçoit le message, puis annuler la modification.

## Modèle : Supabase limité au projet

Pour tout projet Supabase, éviter le connecteur Supabase général (qui voit aussi les autres projets) et brancher un serveur dédié dans `.mcp.json` :

```json
{
  "mcpServers": {
    "supabase-<projet>": {
      "type": "http",
      "url": "https://mcp.supabase.com/mcp?project_ref=<PROJECT_REF>&features=database,docs,development,functions,debugging"
    }
  }
}
```

Dans `.claude/settings.json` :
- **Connecteur Supabase général** en `deny` (pour empêcher tout accès aux autres projets).
- **Outils de lecture** en `allow` : `list_tables`, `list_extensions`, `list_migrations`, `get_advisors`, `get_issues`, `query_logs`, `search_docs`, `get_project_url`, `get_publishable_keys`, `generate_typescript_types`, `list_edge_functions`, `get_edge_function`.
- **Outils d'écriture / déploiement** (`apply_migration`, `execute_sql`, `deploy_edge_function`) en `ask` (ou laissés hors de `allow`), et `create_edge_function_secret` en `deny`.
- **Vérifications** : contrôler `/mcp` en début de session (seul `supabase-<projet>` doit répondre côté Supabase) et lancer `get_issues` (sécurité) après chaque migration.
