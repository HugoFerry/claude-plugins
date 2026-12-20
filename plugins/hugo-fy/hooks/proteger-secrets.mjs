// Hook PreToolUse de hugo-fy : empêche Claude de lire ou de modifier un fichier secret
// (.env, clés privées, keystores, identifiants), que ce soit avec un outil de fichiers,
// dans une commande du terminal (Bash, PowerShell) ou dans le terminal de l'app de bureau
// (outils MCP mcp__terminal__*). Le code de sortie 2 bloque l'action et transmet le message
// à Claude. Dans le doute (entrée illisible), le hook laisse passer.
//
// Limite connue : le hook ne lit pas le contenu des fichiers écrits. Un script écrit (par Write
// ou par un heredoc) puis exécuté peut donc lire un secret sans que son nom apparaisse dans la
// commande. Contrôler ce contenu bloquerait aussi le code normal d'une appli qui cite son .env.
// Il ne voit pas non plus les noms déguisés (motifs comme `.e*`, guillemets collés `.en""v`,
// variables) : c'est une barrière contre les erreurs, pas contre un attaquant déterminé.

let input = '';
for await (const chunk of process.stdin) input += chunk;

let entree;
try {
  entree = JSON.parse(input);
} catch {
  process.exit(0);
}

const EXEMPLES = /^\.env\.(example|sample|template|dist)$/i;
// Radicaux qui désignent vraiment un fichier de clé. Une propriété de code comme
// `item.key` ou `cacheEntries.key` n'est pas un fichier : elle ne doit pas bloquer.
const RADICAL_DE_CLE = /^(private|privkey|server|client|tls|ssl|cert|ca|signing|secret|id_\w+|.*[-_]key|key)$/i;

import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

const dossier = typeof entree.cwd === 'string' ? entree.cwd : process.cwd();
function existe(chemin) {
  try {
    return existsSync(resolve(dossier, chemin));
  } catch {
    return false;
  }
}

function estSecret(mot, depuisUneCommande) {
  const texte = String(mot);
  const nom = texte.split(/[\\/]/).pop() ?? '';
  if (EXEMPLES.test(nom)) return false;
  if (/^\.env(\..+)?$/i.test(nom) || nom.toLowerCase() === '.envrc') return true; // .env, .env.local…
  if (/^id_(rsa|dsa|ecdsa|ed25519)$/i.test(nom)) return true; // clés SSH privées (pas les .pub)
  if (nom.toLowerCase() === '.credentials.json') return true;
  const extension = nom.match(/^(.+)\.(keystore|jks|pem|key|p12|pfx)$/i);
  if (!extension) return false;
  // Dans un champ de chemin (Read, Edit…), l'extension suffit. Dans une commande, un mot
  // comme `objet.key` est souvent du code : on exige un chemin ou un radical de nom de clé.
  if (!depuisUneCommande) return true;
  const [, radical, ext] = extension;
  if (ext.toLowerCase() !== 'key') return true; // .pem, .p12… : jamais une propriété de code
  // Un fichier qui existe vraiment (master.key, prod.key…) est toujours un secret.
  return /[\\/]/.test(texte) || RADICAL_DE_CLE.test(radical) || existe(texte);
}

// Un texte d'echo n'est inoffensif que s'il ne fait rien exécuter. Entre apostrophes, rien ne
// s'exécute ; entre guillemets, seuls $( ), ` ` et ${ } ; hors guillemets, aussi ( ), <( ), >( ),
// qui exécutent leur contenu en PowerShell ou en Bash.
function executeQuelqueChose(texte) {
  const sansApostrophes = texte.replace(/'[^']*'/g, "''");
  const entreGuillemets = [...sansApostrophes.matchAll(/"([^"]*)"/g)].map((m) => m[1]).join(' ');
  const horsGuillemets = sansApostrophes.replace(/"[^"]*"/g, '""');
  return /\$\(|`|\$\{/.test(entreGuillemets) || /\$\(|`|\$\{|\(/.test(horsGuillemets);
}

// Un texte versé dans un tuyau n'est inoffensif que si le programme qui le reçoit l'écrit
// sans l'exécuter : tee, Out-File, Set-Content, Add-Content (leur cible reste contrôlée), et ce
// à chaque étage du tuyau. Tout autre programme (sh, bash, iex, xargs, while read…) pourrait
// l'exécuter ou s'en servir comme nom de fichier ; cat aussi, qui en PowerShell est Get-Content.
function suiteSansDanger(suite) {
  let reste = suite;
  for (;;) {
    const etage = reste.match(/^\s*\|(?!\|)&?\s*([^|;&\n]*)/);
    if (!etage) return true;
    if (!/^(tee|Out-File|Set-Content|Add-Content)\b/i.test(etage[1]) || /[<>]\(/.test(etage[1])) return false;
    reste = reste.slice(etage[0].length);
  }
}

// Découpe les arguments d'une commande en respectant apostrophes et guillemets.
function decouperArguments(texte) {
  const tokens = [];
  const re = /"((?:\\.|[^"\\])*)"|'([^']*)'|(\S+)/g;
  let m;
  let courant = '';
  let debut = -1;
  let finPrecedente = -1;
  for (const part of texte.matchAll(re)) {
    const pos = part.index;
    const morceau = part[0];
    if (finPrecedente === pos && debut >= 0) {
      courant += morceau;
      finPrecedente = pos + morceau.length;
    } else {
      if (debut >= 0) tokens.push(courant);
      courant = morceau;
      debut = pos;
      finPrecedente = pos + morceau.length;
    }
  }
  if (debut >= 0) tokens.push(courant);
  return tokens;
}

const OPTIONS_MOTIF = new Set(['-e', '--regexp', '-pattern']);
const OPTIONS_FICHIER = new Set(['-f', '--file']);
const OPTIONS_AVEC_VALEUR = new Set(['-m', '-a', '-b', '-c', '--max-count', '--after-context', '--before-context', '--context', '--include', '--exclude', '--glob', '-g', '-t', '-T']);

// Pour grep/egrep/fgrep/rg/Select-String, neutralise seulement le motif de recherche (jamais
// les fichiers lus, ni -f/--file, ni un segment où le shell exécute quelque chose).
function neutraliserMotifGrep(verbe, reste) {
  if (executeQuelqueChose(reste)) return `${verbe}${reste}`;
  const tokens = decouperArguments(reste);
  const gardes = [];
  let motifVu = false;
  let finOptions = false;
  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i];
    if (/^>{1,2}$/.test(tok)) {
      if (i + 1 < tokens.length) gardes.push(tokens[++i]);
      continue;
    }
    if (/^>{1,2}/.test(tok)) {
      gardes.push(tok.replace(/^>{1,2}/, ''));
      continue;
    }
    if (!finOptions && tok === '--') {
      finOptions = true;
      continue;
    }
    if (!finOptions && tok.startsWith('-') && tok !== '-') {
      const low = tok.toLowerCase();
      if (OPTIONS_MOTIF.has(low)) {
        i++; // saute le motif
        motifVu = true;
        continue;
      }
      if (/^--regexp=/.test(low) || /^-pattern[:=]/.test(low) || /^-e.+/.test(tok)) {
        motifVu = true;
        continue;
      }
      if (OPTIONS_FICHIER.has(low)) {
        if (i + 1 < tokens.length) gardes.push(tokens[++i]); // garde le fichier à contrôler
        motifVu = true;
        continue;
      }
      if (/^--file=/.test(low)) {
        gardes.push(tok.slice(tok.indexOf('=') + 1));
        motifVu = true;
        continue;
      }
      if (OPTIONS_AVEC_VALEUR.has(low) || OPTIONS_AVEC_VALEUR.has(tok)) {
        i++;
        continue;
      }
      // Options courtes combinées finissant par e (ex. -ie motif) ou f (ex. -if fichier).
      if (/^-[A-Za-z]{2,}$/.test(tok)) {
        if (tok.endsWith('e')) {
          i++;
          motifVu = true;
          continue;
        }
        if (tok.endsWith('f')) {
          if (i + 1 < tokens.length) gardes.push(tokens[++i]);
          motifVu = true;
          continue;
        }
      }
      continue;
    }
    if (!motifVu) {
      motifVu = true; // premier argument positionnel = motif
      continue;
    }
    gardes.push(tok);
  }
  return `${verbe} ${gardes.join(' ')}`;
}

// Retire le texte qui n'est que du texte : le corps d'un heredoc versé dans cat ou tee, et les
// arguments d'un echo ou printf. Les cibles de redirection (> fichier, >> fichier) restent contrôlées.
function mots(commande) {
  // Un heredoc n'est du texte que si son marqueur est entre guillemets (sinon le shell exécute
  // les $( ) du corps) et s'il n'est versé dans aucun programme (| sh, >( ) …). On garde la fin
  // de la première ligne (ex. `> fichier`), qui reste contrôlée.
  let c = commande.replace(
    /\b(cat|tee)\b([^\n]*?)<<-?\s*(['"])(\w+)\3([^\n]*)\n[\s\S]*?\n\s*\4\s*(\n|$)/g,
    (tout, verbe, avant, _guillemet, _marqueur, apres) =>
      /\||[<>]\(/.test(avant + apres) ? tout : ` ${verbe}${avant} ${apres} `,
  );
  const cibles = [];
  c = c.replace(
    /(^|[;&|\n]\s*)(echo|printf|Write-Output|Write-Host)\b([^;&|\n]*)/gi,
    (tout, debut, verbe, reste, position, texteEntier) => {
      const suite = texteEntier.slice(position + tout.length);
      if (executeQuelqueChose(reste) || !suiteSansDanger(suite)) return tout; // on contrôle tout
      for (const m of reste.matchAll(/>{1,2}\s*("[^"]*"|'[^']*'|[^\s;&|]+)/g)) cibles.push(m[1].replace(/^["']|["']$/g, ''));
      return `${debut}${verbe} `;
    },
  );
  c = c.replace(
    /(^|[;&|\n]\s*)(grep|egrep|fgrep|rg|Select-String)\b([^;&|\n]*)/gi,
    (_tout, debut, verbe, reste) => `${debut}${neutraliserMotifGrep(verbe, reste)}`,
  );
  return [...c.split(/[\s"'`;|&<>(){}=,]+/).filter(Boolean), ...cibles];
}

const estAntigravity = Boolean(entree && typeof entree.toolCall === 'object' && entree.toolCall !== null);
const outil = estAntigravity ? (entree.toolCall.args ?? {}) : (entree.tool_input ?? {});
const champs = estAntigravity
  ? [outil.Path, outil.AbsolutePath, outil.TargetFile, outil.file_path, outil.path].filter(Boolean)
  : [outil.file_path, outil.notebook_path, outil.path].filter(Boolean);
const commande = estAntigravity ? (outil.CommandLine ?? outil.command) : outil.command;
const secret =
  champs.find((chemin) => estSecret(chemin, false)) ??
  (typeof commande === 'string' ? mots(commande).find((mot) => estSecret(mot, true)) : undefined);

if (secret) {
  const message =
    `Accès refusé par hugo-fy : « ${secret} » est un fichier secret (clés, mots de passe). ` +
    `Ne le lis pas et ne le modifie pas, par aucun moyen (outil ou terminal). ` +
    `Si l'opération est nécessaire, explique à l'utilisateur ce qu'il doit faire lui-même.`;
  if (estAntigravity) {
    process.stdout.write(JSON.stringify({ decision: 'deny', reason: message }));
    process.exit(0);
  }
  process.stderr.write(`${message}\n`);
  process.exit(2);
}
if (estAntigravity) {
  process.stdout.write(JSON.stringify({ decision: 'allow' }));
}
