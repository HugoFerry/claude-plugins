// Vérifie le script resume-sessions.mjs du skill bilan sur de fausses sessions, dans un faux dossier personnel
// (USERPROFILE et HOME pointent vers un dossier temporaire) : rien n'est lu ni écrit dans le vrai ~/.claude.
// Usage (depuis la racine du dépôt) : node tests/bilan/lancer.mjs
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ici = dirname(fileURLToPath(import.meta.url));
const script = join(ici, '..', '..', 'plugins', 'hugo-fy', 'skills', 'bilan', 'scripts', 'resume-sessions.mjs');
const temporaire = mkdtempSync(join(tmpdir(), 'hugo-fy-bilan-'));
const maison = join(temporaire, 'maison');
const projet = join(temporaire, 'MonProjet');
mkdirSync(projet, { recursive: true });

const JOUR = 86_400_000;
const maintenant = Date.now();
const iso = (ms) => new Date(ms).toISOString();
const jour = (ms) => new Date(ms).toLocaleDateString('sv-SE');
const humain = (texte, ms) => ({ type: 'user', origin: { kind: 'human' }, timestamp: iso(ms), message: { content: texte } });
const outil = (nom, input, ms) => ({ type: 'assistant', timestamp: iso(ms), message: { content: [{ type: 'tool_use', name: nom, input }] } });
const ecrire = (dossier, nom, entrees) => {
  mkdirSync(dossier, { recursive: true });
  const f = join(dossier, nom);
  writeFileSync(f, entrees.map((e) => JSON.stringify(e)).join('\n'));
  return f;
};

// Le dossier des sessions porte le nom tiré du chemin, en minuscules pour vérifier que la casse est ignorée.
const nom = projet.replace(/[^A-Za-z0-9]/g, '-');
const sessions = join(maison, '.claude', 'projects', nom.toLowerCase());
const worktree = join(maison, '.claude', 'projects', `${nom}--claude-worktrees-essai`);
ecrire(sessions, 'recente.jsonl', [
  humain('Bonjour <system-reminder>texte caché</system-reminder> monde', maintenant - JOUR),
  outil('Skill', { skill: 'hugo-fy:bilan' }, maintenant - JOUR),
  outil('Workflow', { script: 'x' }, maintenant - JOUR),
  outil('Bash', { command: 'npm run test:db' }, maintenant - JOUR),
  outil('Bash', { command: 'echo "a | motfaux | b"' }, maintenant - JOUR),
  humain('<command-message>bilan</command-message> <command-name>/hugo-fy:bilan</command-name>', maintenant - JOUR),
]);
// Une vieille session réécrite récemment par l'application : sa date de modification est récente.
ecrire(sessions, 'ancienne.jsonl', [humain('Une demande de septembre', maintenant - 60 * JOUR)]);
ecrire(sessions, 'planifiee.jsonl', [
  { type: 'user', origin: { kind: 'task-notification', subkind: 'scheduled-trigger' }, timestamp: iso(maintenant - 2 * JOUR), message: { content: '<scheduled-task name="ma-tache" file="x">' } },
  outil('Bash', { command: 'curl https://exemple.test' }, maintenant - 2 * JOUR),
]);
ecrire(worktree, 'w.jsonl', [humain('Travail dans le worktree', maintenant - 3 * JOUR)]);
// Un même fichier présent à la fois dans le dossier du projet et dans un worktree : compté une seule fois.
const d1 = ecrire(sessions, 'doublon.jsonl', [humain('Demande doublon', maintenant - JOUR)]);
const d2 = ecrire(worktree, 'doublon.jsonl', [humain('Demande doublon', maintenant - JOUR)]);
utimesSync(d1, new Date(maintenant - 2 * JOUR), new Date(maintenant - 2 * JOUR));
utimesSync(d2, new Date(maintenant - JOUR), new Date(maintenant - JOUR));
// Une session dont la première ligne commence par un BOM, avec un texte où l'utilisateur écrit lui-même < et >.
writeFileSync(join(sessions, 'bom.jsonl'), `﻿${JSON.stringify(humain('Liste <string> et a < b > c', maintenant - JOUR))}`);
// Une session dont la date de modification est ancienne : écartée d'office par le préfiltre de --depuis.
const vieux = ecrire(sessions, 'vieux-fichier.jsonl', [humain('Fichier jamais retouché', maintenant - 40 * JOUR)]);
utimesSync(vieux, new Date(maintenant - 40 * JOUR), new Date(maintenant - 40 * JOUR));

const lancer = (args, cwd = projet) => spawnSync(process.execPath, [script, ...args], {
  cwd, encoding: 'utf8', env: { ...process.env, USERPROFILE: maison, HOME: maison },
});
const semaine = jour(maintenant - 7 * JOUR);

// Un dépôt git dont le seul commit date du premier jour de la période, à 00:30 heure locale.
const depot = join(temporaire, 'depot');
mkdirSync(depot);
const enGit = (args, env = {}) => spawnSync('git', ['-C', depot, '-c', 'user.name=Essai', '-c', 'user.email=essai@exemple.test', ...args], { encoding: 'utf8', env: { ...process.env, ...env } });
enGit(['init', '-q']);
writeFileSync(join(depot, 'a.txt'), 'a');
enGit(['add', 'a.txt']);
const tot = `${semaine}T00:30:00`;
enGit(['commit', '-q', '-m', 'Commit du premier jour'], { GIT_AUTHOR_DATE: tot, GIT_COMMITTER_DATE: tot });

const r1 = lancer(['20', '--depuis', semaine]);
const r2 = lancer(['20']);
const r3 = lancer(['20', '--depuis', semaine, '--dossier', worktree]);
const r4 = lancer(['20', '--depuis', 'hier']);
const r5 = lancer(['20', '--depuis', semaine, '--git', depot]);
const r6 = lancer(['20', '--dossier']);
const r7 = lancer([`--depuis=${semaine}`]);

// La première ligne, telle que preparer.mjs (_headmaster du Headmaster) la lit.
const ENTETE = /^# \d+ session\(s\) interactive\(s\).*\((\d+) demande\(s\)\), (\d+) passage\(s\) de tâches planifiées/;
const cas = [
  ['--depuis : sortie sans erreur', r1.status === 0],
  ['--depuis : 4 sessions interactives (doublon dédoublonné)', /^# 4 session\(s\) interactive\(s\)/.test(r1.stdout)],
  ['en-tête lisible par preparer.mjs : 5 demandes, 1 passage planifié', ENTETE.test(r1.stdout) && r1.stdout.match(ENTETE)[1] === '5' && r1.stdout.match(ENTETE)[2] === '1'],
  ['ligne précédée d’un BOM lue, < et > de l’utilisateur gardés', r1.stdout.includes('Liste <string> et a < b > c')],
  ['commit du premier jour à 00:30 compté', /## Git : 1 commit\(s\)/.test(r5.stdout) && r5.stdout.includes('Commit du premier jour')],
  ['--dossier sans valeur refusé', r6.status === 1],
  ['--depuis=AAAA-MM-JJ accepté', r7.status === 0 && /^# 4 session\(s\)/.test(r7.stdout)],
  ['casse du dossier de sessions ignorée, worktree trouvé', r1.stdout.includes('Travail dans le worktree')],
  ['balises système retirées, commande gardée par son nom', r1.stdout.includes('Bonjour monde') && !r1.stdout.includes('texte caché') && r1.stdout.includes('/hugo-fy:bilan')],
  ['vieille session réécrite écartée', !r1.stdout.includes('Une demande de septembre')],
  ['passage planifié compté à part', /- ma-tache : 1/.test(r1.stdout)],
  ['usage d’un passage planifié non compté', !r1.stdout.includes('curl')],
  ['skill utilisé compté', r1.stdout.includes('hugo-fy:bilan (1)')],
  ['commande slash comptée', r1.stdout.includes('Commandes slash : /hugo-fy:bilan (1)')],
  ['outil Workflow compté dans Sous-agents', r1.stdout.includes('Workflow (1)')],
  ['commande npm run détaillée (npm run test:db)', r1.stdout.includes('npm run test:db (1)')],
  ['pipe dans une chaîne entre guillemets ignoré', !r1.stdout.includes('motfaux')],
  ['sans --depuis : toutes les sessions interactives', /^# 6 session\(s\) interactive\(s\)/.test(r2.stdout) && r2.stdout.includes('Une demande de septembre')],
  ['--dossier : seulement le dossier demandé', /^# 2 session\(s\) interactive\(s\)/.test(r3.stdout) && !r3.stdout.includes('Bonjour monde')],
  ['date invalide refusée', r4.status === 1],
  ['git absent signalé sans erreur', r1.stdout.includes('pas de dépôt git ici')],
];

let echecs = 0;
for (const [nomCas, ok] of cas) {
  if (!ok) echecs++;
  console.log(`${ok ? 'OK   ' : 'ÉCHEC'} ${nomCas}`);
}
if (echecs) console.log(`\n--- sortie avec --depuis ---\n${r1.stdout}\n${r1.stderr}`);
rmSync(temporaire, { recursive: true, force: true });
console.log(`\n${cas.length - echecs}/${cas.length} cas conformes`);
process.exit(echecs ? 1 : 0);
