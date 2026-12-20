# Journal des changements à reporter dans les projets

Ce que `demarrer-projet` met dans un projet (CLAUDE.md, `.claude/settings.json`, hooks, `.gitattributes`, `REVIEW.md`…) est copié une seule fois, à la mise en place. Quand le kit améliore un de ces modèles, l'amélioration ne descend pas seule dans les projets déjà en place : ce journal la décrit pour que `/hugo-fy:mettre-a-niveau` et la tâche hebdomadaire de mise à niveau l'y reportent.

**Règles du journal**
- Une entrée par changement, ajoutée à la fin, jamais modifiée ni supprimée une fois publiée : son identifiant est noté dans le repère `.hugo-fy.json` des projets. Pour corriger une entrée publiée, ajoute-en une nouvelle.
- Titre : `### <identifiant> · <version du kit>`, avec le point médian. L'identifiant est court, en minuscules, avec des tirets, et unique. Le test `tests/mettre-a-niveau` le vérifie.
- Quatre rubriques :
  - **Automatique** : `oui` si la tâche hebdomadaire peut l'appliquer seule. `non` si l'entrée modifie un fichier que Claude Code protège (tout `.claude/`, `.mcp.json`), demande de lancer les tests du projet, ou demande un choix de Hugo : elle se fait alors en session, avec lui.
  - **S'applique si** : l'intention et la condition, vérifiables dans le projet, avec les cas limites tranchés.
  - **Changement** : ce qu'il faut faire, adapté au projet et non recopié à l'aveugle.
  - **Vérification** : comment prouver que c'est fait et que rien n'est cassé.
- Une entrée qui ne convient pas à un projet est notée « écartée » dans son repère, avec la raison, et n'est plus reproposée.
- `/hugo-fy:publier` refuse une version qui modifie un modèle copié dans les projets sans entrée ici.

## Entrées

### regles-deny-precises · 0.5.0
**Automatique** : non (`.claude/settings.json` est protégé).
**S'applique si** : l'intention est que les vrais fichiers d'environnement soient refusés à la lecture, mais que le fichier d'exemple sans valeurs (`.env.example`) reste lisible.
- `.claude/settings.json` n'a aucune règle `Read` sur les fichiers d'environnement : à appliquer.
- Il a une règle large qui bloquerait l'exemple (`Read(./.env.*)`, `Read(.env.*)`, `Read(**/.env*)`) : à appliquer.
- Il n'a que des règles précises, même si `production` ou `development` manquent : écarte avec la raison « règles déjà précises ; le hook proteger-secrets couvre les autres variantes ».
**Changement** : remplacer les seules règles `Read` des fichiers d'environnement par `Read(./.env)`, `Read(./.env.local)`, `Read(./.env.*.local)`, `Read(./.env.production)`, `Read(./.env.development)`. Garder toutes les autres règles. Retirer le motif large n'ouvre rien : le hook `proteger-secrets` du kit bloque toujours `.env.staging`, `.env.test` et les autres variantes, outil ou terminal.
**Vérification** : JSON valide ; `git diff` ne montre que les règles des fichiers d'environnement.

### fins-de-ligne · 0.5.0
**Automatique** : non (renormalise le dépôt et demande les tests).
**S'applique si** : le projet n'a pas de `.gitattributes`, et il livre ou vérifie des fichiers mot pour mot ou par empreinte, comme résultat du produit : citations exactes contrôlées, fichiers de données vérifiés par sha256, instantanés de tests (`__snapshots__`). Une empreinte qui sert seulement de clé de cache ne compte pas. Sinon, écarte avec la raison « aucun fichier vérifié octet par octet ».
**Changement** : seulement avec un dépôt sans aucun changement non commité. Créer `.gitattributes` avec `* text=auto eol=lf`, plus une ligne `eol=lf` explicite pour chaque dossier vérifié, puis `git add --renormalize .`.
**Vérification** : les tests notés dans le CLAUDE.md du projet passent ; tout fichier renormalisé part dans le même commit, et le compte rendu le dit.

### review-md · 0.5.0
**Automatique** : oui.
**S'applique si** : il n'y a pas de `REVIEW.md` à la racine, et le CLAUDE.md du projet porte au moins 3 règles vérifiables sur un diff (architecture, sécurité, données, conventions). Avec moins de 3, écarte avec la raison « pas assez de règles vérifiables dans le CLAUDE.md ».
**Changement** : écrire `REVIEW.md`, les règles que `/code-review` doit vérifier, chacune reprise ou reformulée d'une règle du CLAUDE.md, jusqu'à 10. Pas de règle inventée. Une phrase d'en-tête : « Règles tirées de CLAUDE.md ; à garder alignées avec lui. »
**Vérification** : chaque règle renvoie à une règle du CLAUDE.md ; moins de 40 lignes ; le fichier est sur la branche principale (c'est celle que `/code-review` lit).

### lint-message-strict · 0.5.0
**Automatique** : non (`.claude/hooks/` est protégé).
**S'applique si** : le projet a un hook de lint (`.claude/hooks/*lint*`), son script `lint` échoue au moindre avertissement (`--deny-warnings`, `--max-warnings 0`), et le message du hook autorise à laisser des avertissements (par exemple « les avertissements déjà présents peuvent rester »). Un message qui demande déjà de tout corriger, ou de laisser le lint vert, est au moins aussi strict : écarte avec la raison « message déjà strict ».
**Changement** : remplacer la phrase permissive par celle du modèle de `reglages.md` : « corrige ce que ta modification a introduit, et laisse le lint vert : le script lint du projet échoue au moindre avertissement. »
**Vérification** : `node --check` sur le script du hook ; le lancer sur un fichier propre du projet (aucun message attendu).

### mcp-limite-au-projet · 0.5.0
**Automatique** : non (`.mcp.json` et `.claude/settings.json` sont protégés, et le choix revient à Hugo).
**S'applique si** : le projet a un `.mcp.json` qui déclare un serveur d'un service en ligne (Supabase, Vercel…) sans le limiter au projet (pour Supabase, pas de `project_ref` dans l'adresse), ou sans répartir ses outils entre `allow` (lecture) et `ask` (écriture, déploiement, SQL) dans `.claude/settings.json`. Sinon, écarte avec la raison « déjà limité ».
**Changement** : proposer à Hugo l'adresse limitée au projet et la répartition des outils, puis appliquer ce qu'il accepte. Ne recopie dans aucun compte rendu une valeur de `.mcp.json` (adresse complète, en-tête, jeton) : nomme seulement le serveur.
**Vérification** : JSON valide ; le serveur répond encore à la session suivante (à dire à Hugo, car la liste des serveurs se lit au démarrage).

### agents-md-pointeur · 0.6.0
**Automatique** : oui.
**S'applique si** : il n'y a pas de `AGENTS.md` à la racine, ou `AGENTS.md` dépasse 1 024 octets (copie dupliquée de `CLAUDE.md` qui risque de dériver ou d'être tronquée par la limite cumulée de 32 KiB de Codex). Si `AGENTS.md` est déjà un pointeur court (< 1 Ko) renvoyant à `CLAUDE.md`, écarte avec la raison « déjà un pointeur court ».
**Changement** : écrire à la racine un `AGENTS.md` court (< 1 Ko) renvoyant vers `CLAUDE.md` (source unique de vérité) et vers les fiches `.claude/rules/*.md` ou `<dossier>/CLAUDE.md` si le projet en utilise. Suivre `AGENTS.md` dans git (retirer `/AGENTS.md` de `.gitignore` s'il y figure). Si `.codex/` ou `.agents/` existent, les suivre aussi dans git après avoir vérifié qu'aucun fichier privé local n'y figure (ou l'exclure explicitement dans `.gitignore`).
**Vérification** : `AGENTS.md` fait moins de 1 024 octets, cite `CLAUDE.md`, et `git status` confirme qu'il est suivi.
