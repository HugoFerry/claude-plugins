// Tests de l'état des projets (skills/mettre-a-niveau/scripts/etat-projets.mjs), du journal
// (references/changements.md) et du hook de démarrage de session (hooks/avertir-projet.mjs).
// Crée de faux projets dans un dossier temporaire, puis le supprime. Lancement : node tests/mettre-a-niveau/lancer.mjs

import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ici = dirname(fileURLToPath(import.meta.url));
const kit = join(ici, '..', '..', 'plugins', 'hugo-fy');
const { analyserJournal, examinerProjet, lireJournal, listerProjets } = await import(pathToFileURL(join(kit, 'skills', 'mettre-a-niveau', 'scripts', 'etat-projets.mjs')).href);
const { message, cle } = await import(pathToFileURL(join(kit, 'hooks', 'avertir-projet.mjs')).href);

const racine = mkdtempSync(join(tmpdir(), 'hugo-fy-niveau-'));
const MAINTENANT = Date.now();
const ilYa = (heures) => new Date(MAINTENANT - heures * 3600 * 1000);
const VIEUX = ilYa(240).toISOString();
const git = (dossier, ...a) => execFileSync('git', ['-C', dossier, ...a], { stdio: 'pipe', env: { ...process.env, GIT_AUTHOR_DATE: VIEUX, GIT_COMMITTER_DATE: VIEUX } });

const journalTest = join(racine, 'changements.md');
writeFileSync(journalTest, '# Journal\n\n## Entrées\n\n### premier-changement · 0.5.0\n**Automatique** : oui.\nx\n\n### second-changement · 0.5.0\n**Automatique** : non (protégé).\ny\n');
const journal = lireJournal(journalTest);

function projet(nom, { claude = true, depot = true, repere, idee, sale, branche } = {}) {
  const d = join(racine, nom);
  mkdirSync(d, { recursive: true });
  if (claude) {
    writeFileSync(join(d, 'CLAUDE.md'), '# Projet\n');
    mkdirSync(join(d, '.claude'), { recursive: true });
    writeFileSync(join(d, '.claude', 'settings.json'), '{}\n');
  }
  if (idee) writeFileSync(join(d, 'IDEE.md'), idee);
  if (repere) writeFileSync(join(d, '.hugo-fy.json'), JSON.stringify(repere));
  if (depot) {
    git(d, 'init', '-q', '-b', 'main');
    git(d, 'add', '-A');
    git(d, '-c', 'user.name=test', '-c', 'user.email=test@example.invalid', 'commit', '-q', '-m', 'init', '--allow-empty');
    if (branche) git(d, 'checkout', '-q', '-b', branche);
  }
  if (sale) {
    const f = join(d, 'travail é.md');
    writeFileSync(f, 'en cours\n');
    utimesSync(f, sale, sale);
  }
  return d;
}

const p = {
  aJour: projet('a-jour', { repere: { version: '0.5.0', appliques: ['premier-changement'], ecartes: { 'second-changement': 'sans objet' } } }),
  enRetard: projet('en-retard', { repere: { version: '0.4.0', appliques: ['premier-changement'] } }),
  vieuxTravail: projet('vieux-travail', { sale: ilYa(72) }),
  occupe: projet('occupe', { sale: ilYa(0.5) }),
  autreBranche: projet('autre-branche', { branche: 'essai' }),
  arrete: projet('arrete', { idee: '# Idée\n\n> **Arrêté le 2026-11-30, après l’étude.**\n' }),
  nonMisEnPlace: projet('non-mis-en-place', { claude: false }),
  sansGit: projet('sans-git', { depot: false }),
};
mkdirSync(join(racine, 'kit', 'plugins', 'hugo-fy'), { recursive: true });
mkdirSync(join(racine, '_headmaster', 'mises-a-niveau'), { recursive: true });
const notes = join(racine, '_headmaster', 'mises-a-niveau', 'notes.json');

let echecs = 0;
let total = 0;
function verifier(nom, ok, detail = '') {
  total++;
  if (!ok) echecs++;
  console.log(`${ok ? 'OK  ' : 'ÉCHEC'} ${nom}${ok ? '' : ` — ${detail}`}`);
}

try {
  // Le vrai journal du kit
  const texteReel = readFileSync(join(kit, 'skills', 'mettre-a-niveau', 'references', 'changements.md'), 'utf8');
  const reel = analyserJournal(texteReel);
  verifier('journal du kit : chaque titre ### est au format « id · version »', reel.every((e) => e.id), reel.filter((e) => !e.id).map((e) => e.titre).join(' ; '));
  verifier('journal du kit : identifiants uniques', new Set(reel.map((e) => e.id)).size === reel.length);
  verifier('journal du kit : chaque entrée a sa rubrique Automatique', (texteReel.split('## Entrées')[1].match(/\*\*Automatique\*\* : (oui|non)/g) ?? []).length === reel.length);

  verifier('journal de test : deux entrées, automatique lu', journal.length === 2 && journal[0].automatique === true && journal[1].automatique === false, JSON.stringify(journal));
  const ex = (d) => examinerProjet(d, journal, MAINTENANT);
  const r = Object.fromEntries(Object.entries(p).map(([k, d]) => [k, ex(d)]));
  verifier('à jour : appliqué + écarté = rien en attente', r.aJour.etat === 'a-jour' && r.aJour.en_attente.length === 0, JSON.stringify(r.aJour));
  verifier('en retard : seule l’entrée non traitée, côté session', r.enRetard.etat === 'en-retard' && r.enRetard.en_attente_session.join() === 'second-changement' && !r.enRetard.en_attente_auto.length, JSON.stringify(r.enRetard));
  verifier('vieux travail non commité : en retard quand même, nom accentué lu', r.vieuxTravail.etat === 'en-retard' && r.vieuxTravail.fichiers[0] === 'travail é.md' && r.vieuxTravail.depuis, JSON.stringify(r.vieuxTravail));
  verifier('modification de moins de 2 h : occupé', r.occupe.etat === 'occupe' && /moins de 2 h/.test(r.occupe.raison), JSON.stringify(r.occupe));
  verifier('autre branche que la principale : occupé', r.autreBranche.etat === 'occupe' && /branche essai/.test(r.autreBranche.raison), JSON.stringify(r.autreBranche));
  verifier('IDEE.md « Arrêté le » : arrêté', r.arrete.etat === 'arrete');
  verifier('sans CLAUDE.md ni .claude : non mis en place', r.nonMisEnPlace.etat === 'non-mis-en-place');
  verifier('sans dépôt git : pas-de-git', r.sansGit.etat === 'pas-de-git');
  const liste = listerProjets(racine).map((d) => d.split(/[\\/]/).pop()).sort();
  verifier('liste : ni le kit ni les dossiers _', !liste.includes('kit') && !liste.includes('_headmaster') && liste.length === 8, liste.join(','));

  // Hook de démarrage
  const rappels = join(racine, 'rappels.json');
  const opts = { maintenant: MAINTENANT, rappels, journal };
  verifier('hook : rien pour un projet à jour et propre', (await message(p.aJour, opts)) === null);
  verifier('hook : rien pour un projet arrêté', (await message(p.arrete, opts)) === null);
  verifier('hook : rien dans le dépôt du kit', (await message(join(racine, 'kit'), opts)) === null);
  const m1 = await message(p.vieuxTravail, opts);
  verifier('hook : amélioration automatique annoncée pour la tâche', /1 amélioration\(s\) du kit que la tâche hebdomadaire appliquera seule \(premier-changement\)/.test(m1 ?? ''), m1);
  verifier('hook : amélioration en session proposée', /à appliquer en session.*second-changement.*\/hugo-fy:mettre-a-niveau/.test(m1 ?? ''), m1);
  verifier('hook : vieux changements non commités rappelés', /1 fichier\(s\) modifié/.test(m1 ?? '') && /travail é\.md/.test(m1 ?? ''), m1);
  const m1bis = await message(p.vieuxTravail, opts);
  verifier('hook : rappel pas répété le même jour', !/non commité/.test(m1bis ?? ''), m1bis);
  const m1ter = await message(p.vieuxTravail, { ...opts, maintenant: MAINTENANT + 3 * 24 * 3600 * 1000 });
  verifier('hook : mêmes fichiers, pas de rappel avant une semaine', !/non commité/.test(m1ter ?? ''), m1ter);
  const m1quater = await message(p.vieuxTravail, { ...opts, maintenant: MAINTENANT + 8 * 24 * 3600 * 1000 });
  verifier('hook : mêmes fichiers, rappel au bout d’une semaine', /non commité/.test(m1quater ?? ''), m1quater);
  const m2 = await message(p.occupe, opts);
  verifier('hook : changement récent non rappelé', !/non commité/.test(m2 ?? ''), m2);

  const date = new Date(MAINTENANT - 24 * 3600 * 1000).toISOString().slice(0, 10);
  writeFileSync(notes, JSON.stringify({
    [cle(p.aJour)]: { date, resultat: 'mis-a-niveau', commit: 'abc1234', resume: 'REVIEW.md ajouté', a_faire: ['limiter le serveur MCP au projet'] },
    [cle(p.enRetard)]: { date, resultat: 'partiel', commit: 'def5678', resume: 'REVIEW.md ajouté', raison: '2 fichiers non commités depuis le 29/11' },
    [cle(p.vieuxTravail)]: { date: '2026-01-01', resultat: 'saute', raison: 'vieille note' },
  }));
  const m3 = await message(p.aJour, opts);
  verifier('hook : note de mise à niveau montrée', /abc1234/.test(m3 ?? '') && /À faire par Hugo : limiter/.test(m3 ?? ''), m3);
  verifier('hook : note encore montrée à la session suivante', /abc1234/.test((await message(p.aJour, opts)) ?? ''));
  const m4 = await message(p.enRetard, opts);
  verifier('hook : partiel, raison de l’attente donnée', /en partie.*def5678.*le reste attend : 2 fichiers non commités/.test(m4 ?? ''), m4);
  verifier('hook : note de plus de 7 jours ignorée', !/vieille note/.test((await message(p.vieuxTravail, opts)) ?? ''));

  writeFileSync(notes, JSON.stringify({
    [cle(p.aJour)]: { date, resultat: 'saute', raison: 'occupé', a_faire: ['ajouter REVIEW.md'] },
  }));
  verifier('hook : note « saute » tue quand le projet est à jour', (await message(p.aJour, opts)) === null);

  // Contrôles de taille (CLAUDE.md / AGENTS.md) et de parité des skills (.claude ↔ .agents)
  const pGros = projet('gros-docs', { repere: { version: '0.5.0', appliques: ['premier-changement'], ecartes: { 'second-changement': 'sans objet' } } });
  writeFileSync(join(pGros, 'CLAUDE.md'), 'x'.repeat(20_500));
  writeFileSync(join(pGros, 'AGENTS.md'), 'y'.repeat(1_200));
  mkdirSync(join(pGros, '.claude', 'skills', 'foo'), { recursive: true });
  mkdirSync(join(pGros, '.agents', 'skills', 'foo'), { recursive: true });
  writeFileSync(join(pGros, '.claude', 'skills', 'foo', 'SKILL.md'), '# foo v2\n');
  writeFileSync(join(pGros, '.agents', 'skills', 'foo', 'SKILL.md'), '# foo v1\n');
  const mGros = await message(pGros, opts);
  verifier('hook : CLAUDE.md > 20 000 octets signalé', /CLAUDE\.md pèse 20500 octets/.test(mGros ?? ''), mGros);
  verifier('hook : AGENTS.md > 1 024 octets signalé', /AGENTS\.md pèse 1200 octets/.test(mGros ?? ''), mGros);
  verifier('hook : divergence .claude/skills ↔ .agents/skills signalée', /foo \(contenu différent\)/.test(mGros ?? ''), mGros);

  writeFileSync(join(pGros, 'CLAUDE.md'), '# Projet\n');
  writeFileSync(join(pGros, 'AGENTS.md'), '# Pointeur\n');
  writeFileSync(join(pGros, '.agents', 'skills', 'foo', 'SKILL.md'), '# foo v2\n');
  verifier('hook : aucun rappel quand tailles et skills sont alignés', (await message(pGros, opts)) === null);

  const sortie = execFileSync('node', [join(kit, 'hooks', 'avertir-projet.mjs')], { input: 'pas du json', encoding: 'utf8' });
  verifier('hook : entrée illisible, aucune sortie et code 0', sortie === '');
} finally {
  rmSync(racine, { recursive: true, force: true });
}

console.log(`\n${total - echecs}/${total} cas conformes`);
process.exit(echecs ? 1 : 0);
