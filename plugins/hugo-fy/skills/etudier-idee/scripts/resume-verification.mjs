// Résume les remarques d'un tour de vérification.
// Le résultat de l'outil Workflow est tronqué dans la notification : ce script en donne la totalité, en compact,
// et signale les regards partis sans rendre de résultat.
//
// Usage : node resume-verification.mjs <source>
//   <source> : le journal du workflow (journal.jsonl), ou un fichier JSON au format du résultat de
//              verification.js : { "regards": { "<clé>": { "findings": [...], "points_ok": "...", "non_verifie": "..." } } }
//              (repli sans l'outil Workflow).
// Codes de sortie : 0 tour complet ; 1 usage ou source illisible ; 2 aucun résultat ; 3 tour incomplet (regard perdu).

import fs from 'node:fs'

const source = process.argv[2]
if (!source) {
  console.error('Usage : node resume-verification.mjs <journal.jsonl | remarques.json>')
  process.exit(1)
}

let brut
try {
  brut = fs.readFileSync(source, 'utf8')
} catch (e) {
  console.error(`Source illisible : ${source} (${e.code ?? e.message})`)
  process.exit(1)
}

// Chaque entrée : { nom, resultat } ; resultat vaut null pour un regard parti sans résultat.
const entrees = []
if (source.toLowerCase().endsWith('.jsonl')) {
  const lignes = []
  for (const l of brut.split('\n')) {
    if (!l.trim()) continue
    try { lignes.push(JSON.parse(l)) } catch { /* ligne incomplète : ignorée */ }
  }
  // Les étiquettes sont sur les lignes « started », les résultats sur les lignes « result », reliées par leur clé.
  const partis = new Map()
  for (const x of lignes) if (x.type === 'started') partis.set(x.key, x.label ?? 'regard')
  const rendus = new Map()
  for (const x of lignes) if (x.type === 'result' && x.result && Array.isArray(x.result.findings)) rendus.set(x.key, x.result)
  for (const [k, nom] of partis) entrees.push({ nom, resultat: rendus.get(k) ?? null })
  for (const [k, r] of rendus) if (!partis.has(k)) entrees.push({ nom: 'regard', resultat: r })
} else {
  let o
  try { o = JSON.parse(brut) } catch {
    console.error(`JSON invalide : ${source}`)
    process.exit(1)
  }
  for (const [nom, r] of Object.entries(o.regards ?? {})) entrees.push({ nom: `regard:${nom}`, resultat: r && Array.isArray(r.findings) ? r : null })
}

const rendus = entrees.filter(e => e.resultat)
if (rendus.length === 0) {
  console.error('Aucun résultat de regard dans la source : ce tour ne vérifie rien.')
  process.exit(2)
}

const plat = v => String(v ?? '').replace(/\s*\n\s*/g, ' ').trim()
const ordre = { bloquant: 0, a_corriger: 1, mineur: 2 }
const total = { bloquant: 0, a_corriger: 0, mineur: 0, autre: 0 }
for (const { nom, resultat: r } of rendus) {
  const findings = [...r.findings].sort((a, b) => (ordre[a.gravite] ?? 3) - (ordre[b.gravite] ?? 3))
  console.log(`\n=== ${nom} : ${findings.length} remarque(s)`)
  for (const f of findings) {
    total[f.gravite in ordre ? f.gravite : 'autre'] += 1
    console.log(`- [${f.gravite ?? '?'}] ${plat(f.fichier)}${f.ligne ? `:${plat(f.ligne)}` : ''} | ${plat(f.probleme)} => ${plat(f.correction)}`)
  }
  if (r.points_ok) console.log(`OK : ${plat(r.points_ok)}`)
  if (r.non_verifie) console.log(`NON VÉRIFIÉ : ${plat(r.non_verifie)}`)
}

const perdus = entrees.filter(e => !e.resultat).map(e => e.nom)
console.log(`\nTotal : ${total.bloquant} bloquante(s), ${total.a_corriger} à corriger, ${total.mineur} mineure(s)${total.autre ? `, ${total.autre} de gravité inconnue` : ''}`)
if (perdus.length) {
  console.error(`TOUR INCOMPLET : ${perdus.join(', ')} n'a rien rendu. Relance-le avant de conclure.`)
  process.exit(3)
}
