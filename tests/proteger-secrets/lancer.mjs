// Passe chaque cas de cas.json au hook proteger-secrets et vérifie sa décision.
// Usage (depuis la racine du dépôt) : node tests/proteger-secrets/lancer.mjs
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ici = dirname(fileURLToPath(import.meta.url));
const hook = join(ici, '..', '..', 'plugins', 'hugo-fy', 'hooks', 'proteger-secrets.mjs');
const cas = JSON.parse(readFileSync(join(ici, 'cas.json'), 'utf8'));

// Dossier factice pour les cas qui dépendent de l'existence d'un fichier (cwd: "DOSSIER_AVEC_CLE") :
// il contient un faux fichier de clé, créé ici et supprimé à la fin.
const dossierAvecCle = mkdtempSync(join(tmpdir(), 'hugo-fy-test-'));
writeFileSync(join(dossierAvecCle, 'master.key'), 'factice\n');

let echecs = 0;
for (const { attendu, entree: brute } of cas) {
  const entree = brute.cwd === 'DOSSIER_AVEC_CLE' ? { ...brute, cwd: dossierAvecCle } : brute;
  const r = spawnSync(process.execPath, [hook], { input: JSON.stringify(entree), encoding: 'utf8' });
  const obtenu = r.status === 2 ? 'bloqué' : r.status === 0 ? 'autorisé' : `erreur (code ${r.status})`;
  const ok = obtenu === attendu;
  if (!ok) echecs++;
  const cible = entree.tool_input.file_path ?? entree.tool_input.path ?? entree.tool_input.command;
  console.log(`${ok ? 'OK   ' : 'ÉCHEC'} ${entree.tool_name.padEnd(10)} ${cible.padEnd(44)} attendu ${attendu}, obtenu ${obtenu}`);
}
// Cas Antigravity (payload toolCall.args, réponse JSON stdout + code 0)
const casAg = [
  { attendu: 'deny', entree: { toolCall: { name: 'read_file', args: { Path: '.env.local' } } } },
  { attendu: 'allow', entree: { toolCall: { name: 'run_command', args: { CommandLine: 'npm test' } } } },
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
  console.log(`${ok ? 'OK   ' : 'ÉCHEC'} ag:${entree.toolCall.name.padEnd(11)} attendu ${attendu}, obtenu ${decision}`);
}
const total = cas.length + casAg.length;
rmSync(dossierAvecCle, { recursive: true, force: true });
console.log(`\n${total - echecs}/${total} cas conformes`);
process.exit(echecs ? 1 : 0);
