// Hook PreToolUse de hugo-fy : bloque les commandes destructrices irréversibles
// (git reset --hard, git push --force/-f, git clean -f, git checkout -- ., git restore .,
// git branch -D, rm -rf / Remove-Item -Recurse -Force sur une cible critique) dans le
// terminal (Bash, PowerShell) ou le terminal de l'app de bureau (mcp__terminal__*).
// Code de sortie 2 = bloqué avec message sur stderr ; entrée illisible = autorisé (code 0).

let input = '';
for await (const chunk of process.stdin) input += chunk;

let entree;
try {
  entree = JSON.parse(input);
} catch {
  process.exit(0);
}

const estAntigravity = Boolean(entree && typeof entree.toolCall === 'object' && entree.toolCall !== null);
const commande = estAntigravity
  ? (entree.toolCall.args?.CommandLine ?? entree.toolCall.args?.command)
  : entree?.tool_input?.command;
if (typeof commande !== 'string' || !commande.trim()) {
  if (estAntigravity) process.stdout.write(JSON.stringify({ decision: 'allow' }));
  process.exit(0);
}

// Un texte d'echo/printf n'est inoffensif que s'il ne fait rien exécuter.
function executeQuelqueChose(texte) {
  const sansApostrophes = texte.replace(/'[^']*'/g, "''");
  const entreGuillemets = [...sansApostrophes.matchAll(/"([^"]*)"/g)].map((m) => m[1]).join(' ');
  const horsGuillemets = sansApostrophes.replace(/"[^"]*"/g, '""');
  return /\$\(|`|\$\{/.test(entreGuillemets) || /\$\(|`|\$\{|\(/.test(horsGuillemets);
}

function suiteSansDanger(suite) {
  let reste = suite;
  for (;;) {
    const etage = reste.match(/^\s*\|(?!\|)&?\s*([^|;&\n]*)/);
    if (!etage) return true;
    if (!/^(tee|Out-File|Set-Content|Add-Content)\b/i.test(etage[1]) || /[<>]\(/.test(etage[1])) return false;
    reste = reste.slice(etage[0].length);
  }
}

// Retire les heredocs à marqueur quoté versés dans cat/tee et les arguments de echo/printf/Write-Output.
function nettoyer(brute) {
  let c = brute.replace(
    /\b(cat|tee)\b([^\n]*?)<<-?\s*(['"])(\w+)\3([^\n]*)\n[\s\S]*?\n\s*\4\s*(\n|$)/g,
    (tout, verbe, avant, _guillemet, _marqueur, apres) =>
      /\||[<>]\(/.test(avant + apres) ? tout : ` ${verbe}${avant} ${apres} `,
  );
  c = c.replace(
    /(^|[;&|\n]\s*)(echo|printf|Write-Output|Write-Host)\b([^;&|\n]*)/gi,
    (tout, debut, verbe, reste, position, texteEntier) => {
      const suite = texteEntier.slice(position + tout.length);
      if (executeQuelqueChose(reste) || !suiteSansDanger(suite)) return tout;
      return `${debut}${verbe} `;
    },
  );
  return c;
}

function decouperTokens(segment) {
  const tokens = [];
  for (const m of segment.matchAll(/"((?:\\.|[^"\\])*)"|'([^']*)'|(\S+)/g)) {
    tokens.push(m[1] ?? m[2] ?? m[3]);
  }
  return tokens;
}

function estCibleCritique(cible) {
  const t = cible.trim().replace(/[\\/]+$/, (s) => (s.length ? '/' : ''));
  if (!t) return false;
  if (['/', '~', '$HOME', '${HOME}', '.', '..', '*', './*', '../*', '~/*'].includes(t)) return true;
  if (/^[A-Za-z]:[\\/]?$/.test(cible.trim())) return true;
  if (/^[A-Za-z]:[\\/]\*$/.test(cible.trim())) return true;
  if (/^(\$env:USERPROFILE|\$USERPROFILE|%USERPROFILE%|\$HOME)[\\/]?(\*)?$/i.test(cible.trim())) return true;
  return false;
}

function verifierSegment(segment) {
  const tokens = decouperTokens(segment);
  while (tokens.length && /^\w+=\S*$/.test(tokens[0])) tokens.shift();
  if (!tokens.length) return null;

  const cmd = tokens[0].toLowerCase();

  // --- Commandes git ---
  if (cmd === 'git') {
    const args = [];
    for (let i = 1; i < tokens.length; i++) {
      if (['-C', '-c', '--git-dir', '--work-tree'].includes(tokens[i])) {
        i++;
        continue;
      }
      args.push(tokens[i]);
    }
    const sub = args[0];
    const reste = args.slice(1);

    if (sub === 'reset' && reste.includes('--hard')) {
      return 'git reset --hard efface définitivement les modifications non commitées';
    }
    if (sub === 'push') {
      const aLease = reste.some((a) => a === '--force-with-lease' || a.startsWith('--force-with-lease=') || a === '--force-if-includes');
      const aForce = reste.some((a) => a === '--force' || a === '-f' || /^-[A-Za-z]*f[A-Za-z]*$/.test(a));
      if (aForce && !aLease) {
        return 'git push --force/-f écrase l’historique distant (préférer --force-with-lease si nécessaire et validé)';
      }
    }
    if (sub === 'clean') {
      const dryRun = reste.some((a) => a === '-n' || a === '--dry-run' || /^-[A-Za-z]*n[A-Za-z]*$/.test(a));
      const force = reste.some((a) => a === '--force' || /^-[A-Za-z]*f[A-Za-z]*$/.test(a));
      if (force && !dryRun) {
        return 'git clean -f supprime définitivement les fichiers non suivis';
      }
    }
    if (sub === 'checkout') {
      const idx = reste.indexOf('--');
      const cibles = idx >= 0 ? reste.slice(idx + 1) : [];
      if (idx >= 0 && cibles.some((c) => c === '.' || c === './')) {
        return 'git checkout -- . annule toutes les modifications locales non commitées';
      }
    }
    if (sub === 'restore') {
      const staged = reste.includes('--staged') && !reste.includes('--worktree');
      const cibles = reste.filter((a) => !a.startsWith('-'));
      if (!staged && cibles.some((c) => c === '.' || c === './')) {
        return 'git restore . annule toutes les modifications locales non commitées';
      }
    }
    if (sub === 'branch' && reste.includes('-D')) {
      return 'git branch -D supprime une branche sans vérifier si elle est fusionnée (préférer -d)';
    }
    return null;
  }

  // --- rm récursif + forcé sur une cible critique ---
  if (cmd === 'rm') {
    let rec = false;
    let force = false;
    let finOpts = false;
    const cibles = [];
    for (let i = 1; i < tokens.length; i++) {
      const t = tokens[i];
      if (!finOpts && t === '--') { finOpts = true; continue; }
      if (!finOpts && t.startsWith('-') && t !== '-') {
        if (t === '--recursive') rec = true;
        else if (t === '--force') force = true;
        else if (/^-[A-Za-z]+$/.test(t)) {
          if (/[rR]/.test(t)) rec = true;
          if (/f/.test(t)) force = true;
        }
        continue;
      }
      cibles.push(t);
    }
    if (rec && force && cibles.some(estCibleCritique)) {
      return 'rm -rf sur une cible critique (/, ~, ., .., * ou racine de disque)';
    }
    return null;
  }

  // --- PowerShell / cmd : Remove-Item, ri, del, rd ---
  if (['remove-item', 'ri', 'del', 'rd'].includes(cmd)) {
    const bas = tokens.slice(1).map((t) => t.toLowerCase());
    const rec = bas.includes('-recurse') || bas.includes('/s');
    const force = bas.includes('-force') || bas.includes('/q');
    const cibles = tokens.slice(1).filter((t) => !t.startsWith('-') && !t.startsWith('/'));
    if (rec && force && cibles.some(estCibleCritique)) {
      return `${tokens[0]} récursif et forcé sur une cible critique`;
    }
  }

  return null;
}

const propre = nettoyer(commande);
for (const segment of propre.split(/&&|\|\||[;|\n]/)) {
  const raison = verifierSegment(segment);
  if (raison) {
    const message =
      `Commande bloquée par hugo-fy (proteger-commandes) : ${raison}. ` +
      `Utilise une alternative sûre ou demande explicitement à l'utilisateur de la lancer lui-même.`;
    if (estAntigravity) {
      process.stdout.write(JSON.stringify({ decision: 'deny', reason: message }));
      process.exit(0);
    }
    process.stderr.write(`${message}\n`);
    process.exit(2);
  }
}
if (estAntigravity) {
  process.stdout.write(JSON.stringify({ decision: 'allow' }));
}
