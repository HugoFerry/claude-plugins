// Passe chaque cas de cas.json au hook proteger-commandes et vérifie sa décision.
// Usage (depuis la racine du dépôt) : node tests/proteger-commandes/lancer.mjs
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ici = dirname(fileURLToPath(import.meta.url));
const hook = join(ici, '..', '..', 'plugins', 'hugo-fy', 'hooks', 'proteger-commandes.mjs');
const cas = JSON.parse(readFileSync(join(ici, 'cas.json'), 'utf8'));

let echecs = 0;
for (const { attendu, entree } of cas) {
  const r = spawnSync(process.execPath, [hook], { input: JSON.stringify(entree), encoding: 'utf8' });
  const obtenu = r.status === 2 ? 'bloqué' : r.status === 0 ? 'autorisé' : `erreur (code ${r.status})`;
  const ok = obtenu === attendu;
  if (!ok) echecs++;
  console.log(`${ok ? 'OK   ' : 'ÉCHEC'} ${entree.tool_name.padEnd(10)} ${entree.tool_input.command.padEnd(48)} attendu ${attendu}, obtenu ${obtenu}`);
}
// Cas Antigravity (payload toolCall.args, réponse JSON stdout + code 0)
const casAg = [
  { attendu: 'deny', entree: { toolCall: { name: 'run_command', args: { CommandLine: 'git reset --hard' } } } },
  { attendu: 'allow', entree: { toolCall: { name: 'run_command', args: { CommandLine: 'git status' } } } },
];
for (const { attendu, entree } of casAg) {
  const r = spawnSync(process.execPath, [hook], { input: JSON.stringify(entree), encoding: 'utf8' });
  let decision = `erreur (code ${r.status})`;
  try {
    if (r.status === 0) decision = JSON.parse(r.stdout).decision;
  } catch {
    decision = 'json invalide';
  }
  const ok = decision === attendu;
  if (!ok) echecs++;
  console.log(`${ok ? 'OK   ' : 'ÉCHEC'} ag:${entree.toolCall.name.padEnd(11)} ${entree.toolCall.args.CommandLine.padEnd(40)} attendu ${attendu}, obtenu ${decision}`);
}
const total = cas.length + casAg.length;
console.log(`\n${total - echecs}/${total} cas conformes`);
process.exit(echecs ? 1 : 0);
