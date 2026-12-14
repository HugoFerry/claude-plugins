// État des projets face au kit hugo-fy : quelles améliorations du journal (references/changements.md)
// leur manquent, et peuvent-elles être appliquées maintenant ?
//
// En ligne de commande : node etat-projets.mjs [dossier des projets] [--publie] [--journal chemin]
//   --publie : lit le journal publié (origin/main du dépôt du kit), pas la copie de travail et ses brouillons.
//   Affiche un JSON : { source, version, journal: [...], projets: [...] }. Ne modifie rien.
// En module : importé par le hook de démarrage de session (hooks/avertir-projet.mjs).
//
// Dans un projet :
//   .hugo-fy.json (racine) : le repère, { version, mis_a_jour_le, appliques: [id], ecartes: { id: raison } }
//   CLAUDE.md et .claude/ : le projet a été mis en place avec le kit
//   IDEE.md : « Arrêté le AAAA-MM-JJ » dans ses premières lignes signale un projet arrêté

import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ici = dirname(fileURLToPath(import.meta.url));
const DEPOT_KIT = resolve(ici, '..', '..', '..', '..', '..');
const CHEMIN_JOURNAL = 'plugins/hugo-fy/skills/mettre-a-niveau/references/changements.md';
export const JOURNAL_PAR_DEFAUT = join(ici, '..', 'references', 'changements.md');
export const ACTIVITE_RECENTE_MS = 2 * 3600 * 1000;
const DOSSIER_TRANSCRIPTS = join(process.env.USERPROFILE ?? process.env.HOME ?? '.', '.claude', 'projects');

function git(dossier, ...args) {
  return execFileSync('git', ['-C', dossier, '-c', 'core.quotepath=off', ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], timeout: 8000 }).trim();
}

// Une entrée : « ### id · version », puis une ligne « **Automatique** : oui » ou « non ».
export function analyserJournal(texte) {
  const debut = texte.indexOf('## Entrées');
  const corps = debut >= 0 ? texte.slice(debut) : texte;
  const blocs = corps.split(/^### /m).slice(1);
  return blocs.map((b) => {
    const titre = b.split('\n')[0].trim();
    const m = titre.match(/^([a-z0-9-]+) · (\d+\.\d+\.\d+)$/);
    const auto = b.match(/\*\*Automatique\*\*\s*:\s*(oui|non)/i);
    return { id: m?.[1] ?? null, version: m?.[2] ?? null, automatique: auto ? auto[1].toLowerCase() === 'oui' : false, titre };
  });
}

export function lireJournal(chemin = JOURNAL_PAR_DEFAUT) {
  return analyserJournal(readFileSync(chemin, 'utf8')).filter((e) => e.id);
}

export function lireJournalPublie() {
  try {
    return { journal: analyserJournal(git(DEPOT_KIT, 'show', `origin/main:${CHEMIN_JOURNAL}`)).filter((e) => e.id), version: JSON.parse(git(DEPOT_KIT, 'show', 'origin/main:plugins/hugo-fy/.claude-plugin/plugin.json')).version };
  } catch {
    return { journal: [], version: null }; // rien de publié : rien à reporter
  }
}

export function lireRepere(projet) {
  const chemin = join(projet, '.hugo-fy.json');
  if (!existsSync(chemin)) return null;
  try {
    const r = JSON.parse(readFileSync(chemin, 'utf8'));
    return { version: r.version ?? null, mis_a_jour_le: r.mis_a_jour_le ?? null, appliques: r.appliques ?? [], ecartes: r.ecartes ?? {} };
  } catch {
    return { version: null, mis_a_jour_le: null, appliques: [], ecartes: {}, illisible: true };
  }
}

function estArrete(projet) {
  const idee = join(projet, 'IDEE.md');
  if (!existsSync(idee)) return false;
  const debut = readFileSync(idee, 'utf8').split('\n').slice(0, 12).join('\n');
  return /arr[êe]t[ée] le \d{4}-\d{2}-\d{2}/i.test(debut);
}

// Racine principale d'un dépôt, même depuis un worktree.
export function racinePrincipale(dossier) {
  try {
    const commun = git(dossier, 'rev-parse', '--path-format=absolute', '--git-common-dir');
    return /[\\/]\.git$/.test(commun) ? dirname(commun) : git(dossier, 'rev-parse', '--show-toplevel');
  } catch {
    return null;
  }
}

// Dernière activité d'une session Claude dans ce projet ou un de ses worktrees (transcripts).
function derniereSession(projet) {
  const code = resolve(projet).replace(/[^A-Za-z0-9]/g, '-').toLowerCase();
  let plusRecent = 0;
  try {
    for (const d of readdirSync(DOSSIER_TRANSCRIPTS, { withFileTypes: true })) {
      const nom = d.name.toLowerCase();
      if (!d.isDirectory() || (nom !== code && !nom.startsWith(`${code}--`))) continue;
      for (const f of readdirSync(join(DOSSIER_TRANSCRIPTS, d.name))) {
        if (!f.endsWith('.jsonl')) continue;
        const t = statSync(join(DOSSIER_TRANSCRIPTS, d.name, f)).mtimeMs;
        if (t > plusRecent) plusRecent = t;
      }
    }
  } catch {
    // pas de transcripts lisibles
  }
  return plusRecent ? new Date(plusRecent).toISOString() : null;
}

export function etatGit(projet) {
  let sortie;
  try {
    sortie = execFileSync('git', ['-C', projet, 'status', '--porcelain', '-z', '--untracked-files=all'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], timeout: 8000 });
  } catch {
    return { depot: false, modifies: 0, fichiers: [] };
  }
  const morceaux = sortie.split('\0').filter(Boolean);
  const fichiers = [];
  for (let i = 0; i < morceaux.length; i++) {
    const code = morceaux[i].slice(0, 2);
    fichiers.push(morceaux[i].slice(3));
    if (code.includes('R') || code.includes('C')) i++; // le nom d'origine suit un renommage
  }
  let plusAncien = null;
  let plusRecent = null;
  for (const f of fichiers.slice(0, 300)) {
    try {
      const t = statSync(join(projet, f)).mtime;
      if (!plusAncien || t < plusAncien) plusAncien = t;
      if (!plusRecent || t > plusRecent) plusRecent = t;
    } catch {
      // fichier supprimé : pas de date
    }
  }
  let operation = null;
  try {
    const gitDir = resolve(projet, git(projet, 'rev-parse', '--git-dir'));
    operation = ['rebase-merge', 'rebase-apply', 'MERGE_HEAD', 'CHERRY_PICK_HEAD', 'REVERT_HEAD', 'BISECT_LOG', 'sequencer'].find((m) => existsSync(join(gitDir, m))) ?? null;
  } catch {
    // pas de dossier git lisible
  }
  let branche = '';
  let brancheDefaut = 'main';
  let dernierCommit = null;
  try {
    branche = git(projet, 'branch', '--show-current');
  } catch {
    // tête détachée ou dépôt vide
  }
  try {
    brancheDefaut = git(projet, 'symbolic-ref', '--short', 'refs/remotes/origin/HEAD').replace(/^origin\//, '');
  } catch {
    try {
      git(projet, 'rev-parse', '--verify', '--quiet', 'refs/heads/main');
    } catch {
      brancheDefaut = 'master';
    }
  }
  try {
    dernierCommit = new Date(Number(git(projet, 'log', '-1', '--format=%ct')) * 1000).toISOString();
  } catch {
    // aucun commit
  }
  return {
    depot: true,
    modifies: fichiers.length,
    fichiers: fichiers.map((f) => f.replace(/\\/g, '/')),
    depuis: plusAncien?.toISOString() ?? null,
    dernier: plusRecent?.toISOString() ?? null,
    operation_en_cours: operation,
    branche,
    branche_defaut: brancheDefaut,
    dernier_commit: dernierCommit,
  };
}

export function examinerProjet(projet, journal = lireJournal(), maintenant = Date.now()) {
  const nom = projet.split(/[\\/]/).filter(Boolean).pop();
  const base = { nom, chemin: projet };
  if (estArrete(projet)) return { ...base, etat: 'arrete' };
  if (!existsSync(join(projet, 'CLAUDE.md')) || !existsSync(join(projet, '.claude'))) return { ...base, etat: 'non-mis-en-place' };
  const repere = lireRepere(projet);
  const traites = new Set([...(repere?.appliques ?? []), ...Object.keys(repere?.ecartes ?? {})]);
  const attente = journal.filter((e) => !traites.has(e.id));
  const g = etatGit(projet);
  const session = derniereSession(projet);
  const commun = {
    ...base,
    version: repere?.version ?? null,
    mis_a_jour_le: repere?.mis_a_jour_le ?? null,
    repere: !!repere,
    repere_illisible: repere?.illisible ?? false,
    en_attente: attente.map((e) => e.id),
    en_attente_auto: attente.filter((e) => e.automatique).map((e) => e.id),
    en_attente_session: attente.filter((e) => !e.automatique).map((e) => e.id),
    derniere_session: session,
    ...g,
  };
  if (!g.depot) return { ...commun, etat: 'pas-de-git' };
  if (!attente.length) return { ...commun, etat: 'a-jour' };
  // Occupé : une session y travaille sans doute, ou le dépôt n'est pas dans un état où commiter sans risque.
  const recent = (iso) => iso && maintenant - new Date(iso).getTime() < ACTIVITE_RECENTE_MS;
  const raisons = [];
  if (recent(g.dernier)) raisons.push('un fichier modifié il y a moins de 2 h');
  if (recent(session)) raisons.push('une session Claude active il y a moins de 2 h');
  if (recent(g.dernier_commit)) raisons.push('un commit il y a moins de 2 h');
  if (g.operation_en_cours) raisons.push(`une opération git en cours (${g.operation_en_cours})`);
  if (!g.branche) raisons.push('tête détachée');
  else if (g.branche !== g.branche_defaut) raisons.push(`branche ${g.branche} au lieu de ${g.branche_defaut}`);
  if (raisons.length) return { ...commun, etat: 'occupe', raison: raisons.join(', ') };
  return { ...commun, etat: 'en-retard' };
}

export function listerProjets(racine) {
  return readdirSync(racine, { withFileTypes: true })
    .filter((d) => d.isDirectory() && !d.name.startsWith('_') && !d.name.startsWith('.'))
    .map((d) => join(racine, d.name))
    .filter((p) => !existsSync(join(p, 'plugins', 'hugo-fy'))); // le dépôt du kit lui-même
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const iJournal = args.indexOf('--journal');
  const racine = args.find((a, i) => !a.startsWith('--') && (iJournal < 0 || i !== iJournal + 1)) ?? 'C:/HugoProjects';
  let source;
  let journal;
  let version = null;
  if (args.includes('--publie')) {
    ({ journal, version } = lireJournalPublie());
    source = 'origin/main';
  } else {
    source = iJournal >= 0 ? args[iJournal + 1] : JOURNAL_PAR_DEFAUT;
    journal = lireJournal(source);
  }
  const projets = listerProjets(racine).map((p) => examinerProjet(p, journal));
  process.stdout.write(JSON.stringify({ source, version, journal, projets }, null, 1) + '\n');
}
