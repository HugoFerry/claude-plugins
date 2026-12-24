// Hook SessionStart du kit hugo-fy : rappelle à Claude, au début de chaque session, d'annoncer le
// modèle et l'effort conseillés avant de commencer une tâche. La règle complète est dans le
// CLAUDE.md global de Hugo ; ce rappel existe parce qu'elle était parfois oubliée.
// Il ne bloque jamais rien : en cas de problème, il se tait (code 0, aucune sortie).

import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export function rappel(entree = {}) {
  const modele = typeof entree.model === 'string' && /^[\w.[\]:-]{1,80}$/.test(entree.model) ? ` Modèle de cette session : ${entree.model}.` : '';
  return (
    'Rappel du kit hugo-fy : quand Hugo commence une tâche, ta réponse s’ouvre par la ligne « Modèle conseillé : …, effort … », ' +
    'avec la raison et ce que la session actuelle a de différent (règle « Modèle et effort » de son CLAUDE.md global). ' +
    'Fixe aussi le modèle et l’effort de chaque sous-agent et sous-session.' +
    modele +
    ' Dans une tâche planifiée ou une sous-session lancée avec sa consigne, n’annonce rien et fais le travail demandé.'
  );
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    let brut = '';
    for await (const morceau of process.stdin) brut += morceau;
    const entree = brut.trim() ? JSON.parse(brut) : {};
    process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: 'SessionStart', additionalContext: rappel(entree) } }));
  } catch {
    // jamais bloquant
  }
}
