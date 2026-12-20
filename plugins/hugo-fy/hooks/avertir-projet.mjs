// Hook SessionStart du kit hugo-fy : au début d'une session dans un projet, fait dire à Claude où en
// est le projet face au kit, pour que Hugo ne soit pas perdu en y revenant :
//   - la note de la dernière mise à niveau automatique, pendant 7 jours (faite, partielle ou sautée,
//     pourquoi, et ce qui reste à faire à Hugo) ;
//   - les améliorations du kit en attente : celles que la tâche hebdomadaire appliquera, et celles qui
//     se font en session parce qu'elles touchent des fichiers protégés ou demandent des tests ;
//   - les changements non commités depuis plus de 12 heures, au plus une fois par jour, et seulement
//     s'ils ont changé depuis le dernier rappel (sinon une fois par semaine).
// La note est écrite par la tâche dans <dossier des projets>/_headmaster/mises-a-niveau/notes.json.
// Il ne bloque jamais rien : en cas de problème, il se tait (code 0, aucune sortie).

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ici = dirname(fileURLToPath(import.meta.url));
const OUBLI_MS = 12 * 3600 * 1000;
const JOUR_MS = 24 * 3600 * 1000;
const NOTE_MS = 7 * JOUR_MS;
export const RAPPELS = join(process.env.USERPROFILE ?? process.env.HOME ?? '.', '.claude', 'hugo-fy', 'rappels.json');

const date = (iso) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}` : '?');
export const cle = (chemin) => resolve(chemin).replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase();
const lireJson = (f) => {
  try {
    return JSON.parse(readFileSync(f, 'utf8'));
  } catch {
    return {};
  }
};

export async function message(cwd, { maintenant = Date.now(), rappels = RAPPELS, journal } = {}) {
  const { examinerProjet, lireJournal, racinePrincipale } = await import(pathToFileURL(join(ici, '..', 'skills', 'mettre-a-niveau', 'scripts', 'etat-projets.mjs')).href);
  const racine = racinePrincipale(cwd);
  if (!racine) return null; // pas un dépôt git
  if (existsSync(join(racine, 'plugins', 'hugo-fy'))) return null; // le dépôt du kit lui-même
  const parent = dirname(racine);
  const suivi = existsSync(join(parent, '_headmaster')) || existsSync(join(racine, '.hugo-fy.json'));
  if (!suivi) return null; // un dépôt hors des projets de Hugo
  const p = examinerProjet(racine, journal ?? lireJournal(), maintenant);
  if (!['a-jour', 'en-retard', 'occupe'].includes(p.etat)) return null;

  const lignes = [];
  const n = lireJson(join(parent, '_headmaster', 'mises-a-niveau', 'notes.json'))[cle(racine)];
  const notePerimee = n?.resultat === 'saute' && p.en_attente.length === 0;
  if (n?.date && !notePerimee && maintenant - new Date(n.date).getTime() < NOTE_MS) {
    const commit = n.commit ? ` (commit ${n.commit})` : '';
    if (n.resultat === 'mis-a-niveau') lignes.push(`Le ${date(n.date)}, la mise à niveau automatique du kit a modifié ce projet${commit} : ${(n.resume ?? 'voir le rapport').replace(/\.+$/, '')}.`);
    if (n.resultat === 'partiel') lignes.push(`Le ${date(n.date)}, la mise à niveau automatique du kit a modifié ce projet en partie${commit} : ${n.resume ?? '?'} ; le reste attend : ${n.raison ?? 'voir le rapport'}.`);
    if (n.resultat === 'saute') lignes.push(`Le ${date(n.date)}, la mise à niveau automatique du kit a sauté ce projet : ${n.raison ?? 'raison non précisée'}.`);
    if (n.resultat === 'echec') lignes.push(`Le ${date(n.date)}, la mise à niveau automatique du kit a échoué ici : ${n.raison ?? 'voir le rapport'}.${n.commit ? '' : ' Rien n’a été commité.'}`);
    for (const a of n.a_faire ?? []) lignes.push(`À faire par Hugo : ${a}`);
    if (n.rapport) lignes.push(`Rapport : ${n.rapport}`);
  }

  if (p.en_attente_auto?.length) lignes.push(`${p.en_attente_auto.length} amélioration(s) du kit que la tâche hebdomadaire appliquera seule (${p.en_attente_auto.join(', ')}).`);
  if (p.en_attente_session?.length) lignes.push(`${p.en_attente_session.length} amélioration(s) du kit à appliquer en session, avec l'accord de Hugo, parce qu'elles touchent des fichiers protégés de Claude Code ou demandent des tests (${p.en_attente_session.join(', ')}) : propose-lui de lancer /hugo-fy:mettre-a-niveau.`);

  if (p.modifies > 0 && p.depuis && maintenant - new Date(p.depuis).getTime() > OUBLI_MS) {
    const etats = lireJson(rappels);
    const precedent = etats[cle(racine)];
    const signature = p.fichiers.slice().sort().join('|');
    const delai = precedent ? maintenant - new Date(precedent.date).getTime() : Infinity;
    const aRappeler = !precedent || (precedent.signature !== signature ? delai > JOUR_MS : delai > 7 * JOUR_MS);
    if (aRappeler) {
      const exemples = p.fichiers.slice(0, 4).join(', ');
      lignes.push(`${p.modifies} fichier(s) modifié(s) mais non commité(s), le plus ancien depuis le ${date(p.depuis)} (${exemples}${p.modifies > 4 ? '…' : ''}). Rappelle-le à Hugo : un commit, ou un .gitignore si ces fichiers ne doivent pas être suivis.`);
      etats[cle(racine)] = { date: new Date(maintenant).toISOString(), signature };
      try {
        mkdirSync(dirname(rappels), { recursive: true });
        writeFileSync(rappels, JSON.stringify(etats, null, 1));
      } catch {
        // tant pis : le rappel reviendra
      }
    }
  }
  if (!lignes.length) return null;
  return (
    'État du projet face au kit hugo-fy (hook de démarrage de session). Si Hugo participe à cette session ' +
    '(ce n’est pas une tâche planifiée), commence ta première réponse par un résumé de deux ou trois lignes, ' +
    'puis traite sa demande. Dans une tâche planifiée, ignore ce message. ' +
    'N’agis pas de toi-même sur ces points : informe et propose.\n- ' +
    lignes.join('\n- ')
  );
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    let brut = '';
    for await (const morceau of process.stdin) brut += morceau;
    const entree = brut.trim() ? JSON.parse(brut) : {};
    const texte = await message(entree.cwd ?? process.cwd());
    if (texte) process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: 'SessionStart', additionalContext: texte } }));
  } catch {
    // jamais bloquant
  }
  process.exit(0);
}
