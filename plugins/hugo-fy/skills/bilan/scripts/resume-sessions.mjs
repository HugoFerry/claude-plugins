// Résume l'activité récente d'un projet, sans rien modifier : les demandes de l'utilisateur dans les sessions
// Claude Code (texte tronqué), les skills, agents et commandes utilisés, les passages de tâches planifiées, et
// l'historique git. Sert de matière première à /hugo-fy:bilan.
//
// Usage : node resume-sessions.mjs [nombre de sessions affichées, 20 par défaut] [options]
//   --depuis AAAA-MM-JJ  ne garde que les demandes faites depuis cette date, à minuit heure locale (git aussi).
//                        Sans elle : 30 jours pour git, et les sessions les plus récentes, quelle que soit leur date.
//   --dossier <chemin>   un dossier de sessions à lire (répétable). Sans lui : le dossier des sessions du
//                        dossier courant et ceux de ses worktrees, trouvés sans tenir compte de la casse.
//   --git <chemin>       le dépôt git à résumer. Sans lui : le dossier courant.
// Les options s'écrivent aussi --option=valeur.
//
// La date d'une session est celle de sa dernière demande, lue dans le fichier : la date de modification du
// fichier ne suffit pas, l'application réécrit parfois de vieilles sessions. Une session ouverte par une tâche
// planifiée n'est pas du travail de l'utilisateur : elle est comptée à part, et son usage n'est pas compté, sauf
// si l'utilisateur y a ensuite écrit lui-même.
//
// La première ligne de la sortie a une forme fixe, lue par d'autres scripts :
//   # K session(s) interactive(s)[ depuis le AAAA-MM-JJ] (N demande(s)), P passage(s) de tâches planifiées, dans : …
import { execFileSync } from 'node:child_process';
import { createReadStream, existsSync, readdirSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, join } from 'node:path';
import readline from 'node:readline';

function erreur(message) {
  console.error(message);
  process.exit(1);
}

const args = process.argv.slice(2).flatMap((a) => (/^--\w+=/.test(a) ? [a.slice(0, a.indexOf('=')), a.slice(a.indexOf('=') + 1)] : [a]));
let max = 20;
let depuis = null;
let depot = process.cwd();
const dossiers = [];
for (let i = 0; i < args.length; i++) {
  const option = args[i];
  if (option === '--depuis' || option === '--dossier' || option === '--git') {
    const valeur = args[++i];
    if (!valeur || valeur.startsWith('--')) erreur(`L'option ${option} attend une valeur.`);
    if (option === '--depuis') depuis = valeur;
    else if (option === '--dossier') dossiers.push(valeur);
    else depot = valeur;
  } else if (/^\d+$/.test(option)) max = Number(option);
  else erreur(`Option inconnue : ${option}`);
}
const depuisMs = depuis ? Date.parse(`${depuis}T00:00:00`) : null;
if (depuis && (!/^\d{4}-\d{2}-\d{2}$/.test(depuis) || Number.isNaN(depuisMs))) erreur(`Date invalide pour --depuis : ${depuis} (attendu AAAA-MM-JJ)`);
const jourLocal = (ms) => new Date(ms).toLocaleDateString('sv-SE');

// Claude Code range les sessions d'un dossier sous un nom tiré de son chemin, chaque caractère non
// alphanumérique devenant un tiret ; celles d'un worktree ont le suffixe --claude-worktrees-<nom>. La casse
// du nom peut différer de celle du chemin (un dossier renommé, par exemple).
if (dossiers.length === 0) {
  const racine = join(homedir(), '.claude', 'projects');
  const nom = process.cwd().replace(/[^A-Za-z0-9]/g, '-').toLowerCase();
  let entrees = [];
  try {
    entrees = readdirSync(racine, { withFileTypes: true });
  } catch {
    entrees = [];
  }
  for (const e of entrees) {
    const n = e.name.toLowerCase();
    if (e.isDirectory() && (n === nom || n.startsWith(`${nom}--claude-worktrees-`))) dossiers.push(join(racine, e.name));
  }
}

// Le texte brut d'un contenu de message, qu'il soit une chaîne ou une liste de blocs.
const brutDe = (contenu) => (typeof contenu === 'string'
  ? contenu
  : Array.isArray(contenu) ? contenu.filter((p) => p.type === 'text').map((p) => p.text).join(' ') : '');

// Le texte lisible d'une demande : les rappels du système et les balises connues de Claude Code sont retirés,
// une commande garde son nom. Le reste du texte (y compris des < et > écrits par l'utilisateur) est gardé.
const BALISES = 'system-reminder|command-message|command-args|command-stdout|command-stderr|local-command-stdout|local-command-stderr|local-command-caveat|task-notification|scheduled-task';
function texteDe(contenu) {
  return brutDe(contenu)
    .replace(/<system-reminder>[\s\S]*?<\/system-reminder>/g, ' ')
    .replace(/<command-name>\s*([^<]*?)\s*<\/command-name>/g, ' $1 ')
    .replace(/<command-message>[\s\S]*?<\/command-message>/g, ' ')
    .replace(new RegExp(`</?(?:${BALISES})(?:\\s[^>]*)?>`, 'g'), ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

// Les commandes qui ne disent rien du travail : déplacements, filtres de texte, mots-clés du shell.
const IGNORED = new Set(['cd', 'Set-Location', 'echo', 'head', 'tail', 'grep', 'cut', 'wc', 'sort', 'uniq', 'tr', 'cat', 'ls', 'sed', 'awk',
  'for', 'do', 'done', 'if', 'then', 'fi', 'while', 'time', 'Where-Object', 'Select-Object', 'ForEach-Object', 'Sort-Object', 'Out-Null', 'Measure-Object']);
const count = (map, key, n = 1) => map.set(key, (map.get(key) ?? 0) + n);

function compterCommande(commandes, ligne) {
  // Une ligne peut enchaîner plusieurs commandes : on compte chacune. On retire d'abord le corps
  // des heredocs et le contenu des chaînes entre guillemets/apostrophes pour ne pas couper sur un
  // « | » présent dans du texte. On ne coupe pas sur « ; », très présent dans les scripts.
  const nettoye = String(ligne ?? '')
    .replace(/<<-?\s*(['"]?)(\w+)\1[^\n]*\n[\s\S]*?\n\s*\2(?=\s|$)/g, ' ')
    .replace(/"(?:\\.|[^"\\])*"|'[^']*'/g, '""');
  for (const segment of nettoye.split(/&&|\|\||\|/)) {
    const mots = segment.trim().split(/\s+/);
    while (mots.length && /^\w+=\S*$/.test(mots[0])) mots.shift(); // VAR=valeur commande
    if (!mots[0] || IGNORED.has(mots[0]) || !/^[A-Za-z][\w.:-]*$/.test(mots[0])) continue;
    if (mots[0] === 'git' && mots[1] === '-C') mots.splice(1, 2); // git -C <chemin> status
    const taille = ['npm', 'pnpm'].includes(mots[0]) && mots[1] === 'run' && mots[2]
      ? 3
      : ['npm', 'npx', 'pnpm', 'git', 'claude'].includes(mots[0]) ? 2 : 1;
    count(commandes, mots.slice(0, taille).join(' ').slice(0, 40));
  }
}

// Lit une session ligne à ligne (certaines dépassent plusieurs centaines de Mo).
async function lireSession(fichier) {
  const session = { fichier, demandes: [], debut: 0, derniere: 0, planifiee: null, skills: new Map(), agents: new Map(), commandes: new Map(), commandesSlash: new Map() };
  let premiere = true;
  const rl = readline.createInterface({ input: createReadStream(fichier, 'utf8'), crlfDelay: Infinity });
  for await (const ligneBrute of rl) {
    const ligne = ligneBrute.replace(/^﻿/, '');
    if (!ligne.startsWith('{')) continue;
    let entree;
    try {
      entree = JSON.parse(ligne);
    } catch {
      continue;
    }
    const contenu = entree.message?.content;
    const quand = Date.parse(entree.timestamp ?? '') || 0;
    if (quand && (!session.debut || quand < session.debut)) session.debut = quand;
    if (entree.type === 'user' && premiere) {
      premiere = false;
      const texte = brutDe(contenu).replace(/<system-reminder>[\s\S]*?<\/system-reminder>/g, '').trim();
      if (entree.origin?.subkind === 'scheduled-trigger' || texte.startsWith('<scheduled-task')) {
        session.planifiee = texte.match(/<scheduled-task name="([^"]+)"/)?.[1] ?? 'tâche planifiée';
        continue; // le message qui lance la tâche n'est pas une demande de l'utilisateur
      }
    }
    const dansLaPeriode = !depuisMs || quand >= depuisMs;
    if (entree.type === 'user' && entree.origin?.kind === 'human' && dansLaPeriode) {
      const brut = brutDe(contenu);
      for (const m of brut.matchAll(/<command-name>\s*(\/[^\s<]+)\s*<\/command-name>/g)) {
        count(session.commandesSlash, m[1]);
      }
      const texte = texteDe(contenu);
      if (texte) {
        session.demandes.push(texte.slice(0, 300));
        session.derniere = Math.max(session.derniere, quand);
      }
    }
    if (entree.type === 'assistant' && Array.isArray(contenu) && dansLaPeriode) {
      for (const part of contenu) {
        if (part.type !== 'tool_use') continue;
        if (part.name === 'Skill') count(session.skills, part.input?.skill ?? '?');
        if (part.name === 'Agent' || part.name === 'Task') count(session.agents, part.input?.subagent_type ?? 'general-purpose');
        if (part.name === 'Workflow') count(session.agents, 'Workflow');
        if (part.name === 'Bash' || part.name === 'PowerShell') compterCommande(session.commandes, part.input?.command);
      }
    }
  }
  return session;
}

// Les fichiers candidats. Avec --depuis, la date de modification sert seulement de préfiltre : un fichier non
// modifié depuis la date ne peut rien contenir de récent. Sans --depuis, on lit les plus récemment modifiés.
// Si un même nom de fichier .jsonl existe dans le dossier du projet et dans un worktree, on garde le plus récent.
const parNom = new Map();
for (const dossier of dossiers) {
  let noms = [];
  try {
    noms = readdirSync(dossier).filter((f) => f.endsWith('.jsonl'));
  } catch {
    noms = [];
  }
  for (const f of noms) {
    try {
      const fichier = join(dossier, f);
      const modifie = statSync(fichier).mtimeMs;
      const cle = f.toLowerCase();
      const existant = parNom.get(cle);
      if (!existant || modifie > existant.modifie) parNom.set(cle, { fichier, modifie });
    } catch {
      // fichier disparu entre-temps
    }
  }
}
const fichiers = [...parNom.values()];
const candidats = (depuisMs ? fichiers.filter((f) => f.modifie >= depuisMs) : fichiers.sort((a, b) => b.modifie - a.modifie).slice(0, max * 3));

const sessions = [];
const illisibles = [];
for (const { fichier } of candidats) {
  try {
    sessions.push(await lireSession(fichier));
  } catch (e) {
    illisibles.push(`${basename(fichier)} (${e.code ?? e.message})`);
  }
}
// Une session ouverte par une tâche planifiée, mais où l'utilisateur a ensuite écrit, compte comme interactive.
const toutesInteractives = sessions.filter((s) => s.demandes.length).sort((a, b) => b.derniere - a.derniere);
const interactives = toutesInteractives.slice(0, max);
const planifiees = new Map();
// Un passage planifié compte s'il a commencé dans la période, d'après sa première entrée.
for (const s of sessions.filter((x) => x.planifiee && !x.demandes.length && (!depuisMs || x.debut >= depuisMs))) count(planifiees, s.planifiee);

const totalDemandes = toutesInteractives.reduce((n, s) => n + s.demandes.length, 0);
const nomsDossiers = dossiers.map((d) => basename(d)).join(', ') || 'aucun dossier de sessions trouvé';
console.log(`# ${toutesInteractives.length} session(s) interactive(s)${depuis ? ` depuis le ${depuis}` : ''} (${totalDemandes} demande(s)), ${[...planifiees.values()].reduce((a, b) => a + b, 0)} passage(s) de tâches planifiées, dans : ${nomsDossiers}`);
if (toutesInteractives.length > interactives.length) console.log(`(${toutesInteractives.length - interactives.length} session(s) plus ancienne(s) non affichée(s), leurs demandes sont comptées ci-dessus)`);
if (illisibles.length) console.log(`(session(s) illisible(s), ignorée(s) : ${illisibles.join(', ')})`);
for (const s of interactives) {
  const ou = dossiers.length > 1 ? ` (${basename(join(s.fichier, '..'))})` : '';
  const lancee = s.planifiee ? `, ouverte par la tâche planifiée ${s.planifiee}` : '';
  console.log(`\n## Session du ${jourLocal(s.derniere)}${ou}${lancee} : ${s.demandes.length} demande(s)`);
  for (const d of s.demandes) console.log(`- ${d}`);
}
if (planifiees.size) {
  console.log(`\n## Passages de tâches planifiées (pas du travail de l'utilisateur, leur usage n'est pas compté)`);
  for (const [nom, n] of planifiees) console.log(`- ${nom} : ${n}`);
}

const skills = new Map();
const agents = new Map();
const commandes = new Map();
const commandesSlash = new Map();
for (const s of toutesInteractives) {
  for (const [k, v] of s.skills) count(skills, k, v);
  for (const [k, v] of s.agents) count(agents, k, v);
  for (const [k, v] of s.commandes) count(commandes, k, v);
  for (const [k, v] of s.commandesSlash) count(commandesSlash, k, v);
}
const top = (map, n) => [...map].sort((a, b) => b[1] - a[1]).slice(0, n).map(([k, v]) => `${k} (${v})`).join(', ') || 'aucun';
console.log(`\n## Utilisation (sessions interactives)\n- Skills : ${top(skills, 15)}\n- Commandes slash : ${top(commandesSlash, 15)}\n- Sous-agents : ${top(agents, 10)}\n- Commandes les plus lancées : ${top(commandes, 15)}`);

// Historique git, toutes branches comprises (le travail des worktrees vit sur leurs branches) : les commits à
// la même forme trahissent une procédure répétée, et les fichiers souvent modifiés montrent où se concentre le
// travail. La date affichée est celle du commit, celle que --since filtre ; une date seule y est prise à minuit.
const depuisGit = depuis ? `${depuis} 00:00:00` : '30 days ago';
const git = (a) => execFileSync('git', ['-C', depot, ...a], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 30_000, maxBuffer: 50_000_000 });
let estUnDepot = false;
try {
  estUnDepot = existsSync(depot) && git(['rev-parse', '--is-inside-work-tree']).trim() === 'true';
} catch {
  estUnDepot = false;
}
if (!estUnDepot) {
  console.log('\n## Git : pas de dépôt git ici.');
} else {
  try {
    const commits = git(['log', '--branches', `--since=${depuisGit}`, '--date=short', '--pretty=format:%cd %s']).trim().split('\n').filter(Boolean);
    console.log(`\n## Git : ${commits.length} commit(s) depuis ${depuis ? `le ${depuis}` : '30 jours'}`);
    for (const c of commits.slice(0, 80)) console.log(`- ${c}`);
    const modifies = new Map();
    for (const f of git(['log', '--branches', `--since=${depuisGit}`, '--name-only', '--pretty=format:']).split('\n')) if (f.trim()) count(modifies, f.trim());
    console.log(`\nFichiers les plus modifiés : ${top(modifies, 15)}`);
  } catch (e) {
    console.log(`\n## Git : erreur de git (${String(e.message).split('\n')[0]})`);
  }
}
