// Vérifie les scripts du skill etudier-idee.
// - etude.js et verification.js (scripts de l'outil Workflow) sont exécutés avec de faux agents :
//   on teste leur logique (arguments, essai, agents perdus), sans lancer de vrai agent.
// - archiver.mjs et resume-verification.mjs sont lancés sur de faux journaux, écrits dans un dossier temporaire.
// Usage (depuis la racine du dépôt) : node tests/etudier-idee/lancer.mjs
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ici = dirname(fileURLToPath(import.meta.url));
const scripts = join(ici, '..', '..', 'plugins', 'hugo-fy', 'skills', 'etudier-idee', 'scripts');
const temporaire = mkdtempSync(join(tmpdir(), 'hugo-fy-etudier-'));

// --- Exécuter un script de workflow avec de faux agents -------------------------------------------
const AsyncFunction = Object.getPrototypeOf(async () => {}).constructor;
const charger = nom => {
  const source = readFileSync(join(scripts, nom), 'utf8').replace(/^export const meta/m, 'const meta');
  return new AsyncFunction('args', 'agent', 'parallel', 'log', 'phase', source);
};
const etude = charger('etude.js');
const verification = charger('verification.js');
const parallel = async thunks => Promise.all(thunks.map(t => t().catch(() => null)));
const lancer = async (fn, args, repondre) => {
  const appels = [];
  const agent = async (prompt, opts) => { appels.push(opts); return repondre(opts); };
  const resultat = await fn(args, agent, parallel, () => {}, () => {});
  return { resultat, appels };
};

const recherche = { sujet: 's', constats: [{ constat: 'c', details: 'd', sources: [], confiance: 'haute', consequence_pour_le_projet: 'p' }], questions_ouvertes: [] };
const critique = { angle: 'a', verdict_general: 'v', problemes: [], ajouts_proposes: [] };
const argsEtude = {
  contexte: 'Projet : essai.', outils: 'Outils.', synthese: 'Synthèse.',
  sujets: [{ cle: 'existant', brief: 'b' }, { cle: 'technique', brief: 'b' }],
  angles: [{ cle: 'utilite', brief: 'b' }, { cle: 'methode', brief: 'b' }],
};
const reponseEtude = (perdus = []) => opts => {
  if (perdus.includes(opts.label)) return null;
  if (opts.label.startsWith('recherche:')) return recherche;
  if (opts.label === 'synthèse') return 'La synthèse.';
  return critique;
};
const regard = { findings: [{ gravite: 'mineur', fichier: 'f', probleme: 'p', correction: 'c' }], points_ok: 'ok', non_verifie: '' };
const argsVerif = {
  contexte: 'Contexte.', fichiers: ['C:\\a.md', 'C:\\b.md'],
  regards: [{ cle: 'coherence', brief: 'b', modele: 'sonnet' }, { cle: 'executant', brief: 'b', modele: 'opus' }],
};

const casWorkflow = [
  ['étude : essai sans agent', async () => {
    const { resultat, appels } = await lancer(etude, { ...argsEtude, essai: true }, reponseEtude());
    return resultat.essai === true && resultat.agents_prevus === 5 && appels.length === 0;
  }],
  ['étude : « essai » en texte ne déclenche pas l’essai', async () => {
    const { appels } = await lancer(etude, { ...argsEtude, essai: 'false' }, reponseEtude());
    return appels.length === 5;
  }],
  ['étude : angle « utilite » obligatoire', async () => {
    const { resultat, appels } = await lancer(etude, { ...argsEtude, angles: [{ cle: 'methode', brief: 'b' }] }, reponseEtude());
    return /utilite/.test(resultat.erreur ?? '') && appels.length === 0;
  }],
  ['étude : clés en double refusées', async () => {
    const { resultat } = await lancer(etude, { ...argsEtude, sujets: [{ cle: 'x', brief: 'b' }, { cle: 'x', brief: 'b' }] }, reponseEtude());
    return /double/.test(resultat.erreur ?? '');
  }],
  ['étude : complète, modèles sonnet puis opus', async () => {
    const { resultat, appels } = await lancer(etude, argsEtude, reponseEtude());
    const modeles = appels.map(o => o.model).join(',');
    return resultat.complet === true && resultat.critiques.length === 2 && modeles === 'sonnet,sonnet,opus,opus,opus';
  }],
  ['étude : critique « utilite » perdue signalée', async () => {
    const { resultat } = await lancer(etude, argsEtude, reponseEtude(['critique:utilite']));
    return resultat.complet === false && /utilite/.test(resultat.avertissement ?? '');
  }],
  ['étude : toutes les critiques perdues = erreur', async () => {
    const { resultat } = await lancer(etude, argsEtude, reponseEtude(['critique:utilite', 'critique:methode']));
    return /Aucune critique/.test(resultat.erreur ?? '') && resultat.synthese === 'La synthèse.';
  }],
  ['étude : aucune recherche = arrêt avant la synthèse', async () => {
    const { resultat, appels } = await lancer(etude, argsEtude, reponseEtude(['recherche:existant', 'recherche:technique']));
    return /Aucune recherche/.test(resultat.erreur ?? '') && appels.length === 2;
  }],
  ['vérification : tableau de fichiers accepté, essai', async () => {
    const { resultat, appels } = await lancer(verification, { ...argsVerif, essai: true }, () => regard);
    return resultat.essai === true && resultat.regards.join() === 'coherence (sonnet),executant (opus)' && appels.length === 0;
  }],
  ['vérification : modèle absent refusé', async () => {
    const { resultat } = await lancer(verification, { ...argsVerif, regards: [{ cle: 'x', brief: 'b', model: 'sonnet' }] }, () => regard);
    return /modele/.test(resultat.erreur ?? '');
  }],
  ['vérification : décompte et modèles', async () => {
    const { resultat, appels } = await lancer(verification, argsVerif, () => regard);
    return resultat.complet === true && resultat.decompte.mineur === 2 && appels.map(o => o.model).join() === 'sonnet,opus';
  }],
  ['vérification : regard perdu = tour incomplet', async () => {
    const { resultat } = await lancer(verification, argsVerif, o => (o.label === 'regard:executant' ? null : regard));
    return resultat.complet === false && resultat.perdus.join() === 'executant';
  }],
  ['vérification : tous perdus = erreur', async () => {
    const { resultat } = await lancer(verification, argsVerif, () => null);
    return /Aucun regard/.test(resultat.erreur ?? '');
  }],
];

// --- Lancer les scripts Node sur de faux journaux --------------------------------------------------
const ecrire = (nom, lignes) => {
  const p = join(temporaire, nom);
  writeFileSync(p, Array.isArray(lignes) ? lignes.map(l => JSON.stringify(l)).join('\n') : JSON.stringify(lignes));
  return p;
};
const node = (script, ...a) => spawnSync(process.execPath, [join(scripts, script), ...a], { encoding: 'utf8' });

const journalEtude = ecrire('etude.jsonl', [
  { type: 'launched' },
  { type: 'started', key: 'k1', label: 'recherche:existant' }, { type: 'result', key: 'k1', result: recherche },
  { type: 'started', key: 'k2', label: 'synthèse' }, { type: 'result', key: 'k2', result: 'La synthèse.' },
  { type: 'started', key: 'k3', label: 'critique:utilite' }, { type: 'result', key: 'k3', result: critique },
]);
const journalVerif = ecrire('verif.jsonl', [
  { type: 'started', key: 'r1', label: 'regard:coherence' },
  { type: 'result', key: 'r1', result: { ...regard, findings: [{ gravite: 'bloquant', fichier: 'f', probleme: 'deux\nlignes', correction: 'c' }] } },
  { type: 'started', key: 'r2', label: 'regard:executant' },
]);
const journalVerifComplet = ecrire('verif-complet.jsonl', [
  { type: 'started', key: 'r1', label: 'regard:coherence' }, { type: 'result', key: 'r1', result: regard },
]);
const replisTexte = ecrire('repli.json', { recherches: ['du texte'], synthese: 'La synthèse.', critiques: ['du texte'] });
const remarquesJson = ecrire('remarques.json', { regards: { coherence: regard, executant: null } });

const casNode = [
  ['archiver : étude complète', () => {
    const r = node('archiver.mjs', journalEtude, join(temporaire, 'a'), 'Essai');
    return r.status === 0 && existsSync(join(temporaire, 'a', 'critiques.md')) && existsSync(join(temporaire, 'a', 'recherches.md'));
  }],
  ['archiver : journal sans étude = code 2', () => node('archiver.mjs', journalVerifComplet, join(temporaire, 'b')).status === 2],
  ['archiver : repli en texte libre = étude incomplète (code 3)', () => {
    const r = node('archiver.mjs', replisTexte, join(temporaire, 'c'));
    return r.status === 3 && /INCOMPLÈTE/.test(r.stderr);
  }],
  ['archiver : source absente = code 1', () => node('archiver.mjs', join(temporaire, 'absent.jsonl'), join(temporaire, 'd')).status === 1],
  ['résumé : regard perdu signalé (code 3), remarque sur une ligne', () => {
    const r = node('resume-verification.mjs', journalVerif);
    return r.status === 3 && /regard:executant/.test(r.stderr) && /deux lignes/.test(r.stdout);
  }],
  ['résumé : tour complet (code 0)', () => node('resume-verification.mjs', journalVerifComplet).status === 0],
  ['résumé : journal d’étude = aucun regard (code 2)', () => node('resume-verification.mjs', journalEtude).status === 2],
  ['résumé : fichier JSON du repli, regard perdu (code 3)', () => node('resume-verification.mjs', remarquesJson).status === 3],
];

let echecs = 0;
const total = casWorkflow.length + casNode.length;
for (const [nom, test] of [...casWorkflow, ...casNode]) {
  let ok;
  try { ok = await test(); } catch (e) { ok = false; console.log(`       ${e.message}`); }
  if (!ok) echecs++;
  console.log(`${ok ? 'OK   ' : 'ÉCHEC'} ${nom}`);
}
rmSync(temporaire, { recursive: true, force: true });
console.log(`\n${total - echecs}/${total} cas conformes`);
process.exit(echecs ? 1 : 0);
