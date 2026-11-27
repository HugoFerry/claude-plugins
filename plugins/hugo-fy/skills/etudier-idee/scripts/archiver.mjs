// Archive la matière brute d'une étude dans docs/etude/ : recherches.md, synthese.md, critiques.md.
//
// Usage : node archiver.mjs <source> <dossier de sortie> [nom du projet]
//   <source> : le journal du workflow d'étude (journal.jsonl), ou un fichier JSON
//              { "recherches": [...], "synthese": "...", "critiques": [...] } (repli sans l'outil Workflow),
//              où chaque recherche et chaque critique est un objet au format des schémas de references/briefs.md.
//
// Les résultats sont reconnus à leur forme, pas à l'ordre ni aux étiquettes :
// une recherche a des « constats », une critique des « problemes », la synthèse est un texte.
// Codes de sortie : 0 étude complète ; 1 usage ou source illisible ; 2 rien de reconnu ;
// 3 étude incomplète (fichiers écrits, mais sans recherches ou sans critiques).

import fs from 'node:fs'
import path from 'node:path'

const [source, sortie, nomProjet = 'le projet'] = process.argv.slice(2)
if (!source || !sortie) {
  console.error('Usage : node archiver.mjs <journal.jsonl | resultat.json> <dossier de sortie> [nom du projet]')
  process.exit(1)
}

let brut
try {
  brut = fs.readFileSync(source, 'utf8')
} catch (e) {
  console.error(`Source illisible : ${source} (${e.code ?? e.message})`)
  process.exit(1)
}

let resultats = []
if (source.toLowerCase().endsWith('.jsonl')) {
  for (const ligne of brut.split('\n')) {
    if (!ligne.trim()) continue
    let x
    try { x = JSON.parse(ligne) } catch { continue }
    if (x.type === 'result' && x.result != null) resultats.push(x.result)
  }
} else {
  let o
  try { o = JSON.parse(brut) } catch {
    console.error(`JSON invalide : ${source}. Attendu : { "recherches": [...], "synthese": "...", "critiques": [...] }, ou un journal .jsonl.`)
    process.exit(1)
  }
  resultats = [...(o.recherches ?? []), ...(o.synthese ? [o.synthese] : []), ...(o.critiques ?? [])]
}

const recherches = resultats.filter(r => r && typeof r === 'object' && Array.isArray(r.constats))
const critiques = resultats.filter(r => r && typeof r === 'object' && Array.isArray(r.problemes))
const syntheses = resultats.filter(r => typeof r === 'string' && r.trim().length > 0)

if (recherches.length === 0 && syntheses.length === 0 && critiques.length === 0) {
  console.error('Aucun résultat reconnu dans la source : rien n’a été écrit.')
  process.exit(2)
}

const date = new Date().toLocaleDateString('fr-FR')
const entete = titre => `# ${titre}\n\n> Étude de ${nomProjet}, archivée le ${date}. Document brut, non corrigé : la version consolidée, qui intègre les critiques, est [../faisabilite.md](../faisabilite.md).\n\n`
const liste = (titre, items) => items?.length ? `**${titre}**\n\n${items.map(i => `- ${i}`).join('\n')}\n\n` : ''

let md = entete('Les recherches')
for (const r of recherches) {
  md += `## ${r.sujet}\n\n`
  for (const c of r.constats) {
    md += `### ${c.constat} (confiance : ${c.confiance})\n\n${c.details}\n\n`
    md += `*Pour le projet :* ${c.consequence_pour_le_projet ?? ''}\n\n`
    if (c.sources?.length) md += `*Sources :* ${c.sources.join(' ; ')}\n\n`
  }
  md += liste('Questions ouvertes', r.questions_ouvertes)
}

let mdCritiques = entete('Les critiques')
for (const c of critiques) {
  mdCritiques += `## ${c.angle}\n\n**Verdict :** ${c.verdict_general}\n\n`
  for (const p of c.problemes) {
    mdCritiques += `- **[${p.gravite}]** ${p.probleme}\n  - *Correction proposée :* ${p.correction_proposee}\n`
    if (p.sources?.length) mdCritiques += `  - *Sources :* ${p.sources.join(' ; ')}\n`
  }
  mdCritiques += '\n' + liste('Ajouts proposés', c.ajouts_proposes)
}

fs.mkdirSync(sortie, { recursive: true })
const ecrits = []
const ecrire = (nom, contenu) => {
  const p = path.join(sortie, nom)
  const remplace = fs.existsSync(p)
  fs.writeFileSync(p, contenu)
  ecrits.push(`${nom} : ${Buffer.byteLength(contenu)} octets${remplace ? ' (remplace la version précédente)' : ''}`)
}
if (recherches.length) ecrire('recherches.md', md)
if (syntheses.length) ecrire('synthese.md', entete('La synthèse') + syntheses.join('\n\n---\n\n') + '\n')
if (critiques.length) ecrire('critiques.md', mdCritiques)

console.log(`${recherches.length} recherche(s), ${syntheses.length} synthèse(s), ${critiques.length} critique(s) reconnues.`)
console.log(ecrits.join('\n'))

const manquants = [recherches.length === 0 && 'recherches', syntheses.length === 0 && 'synthèse', critiques.length === 0 && 'critiques'].filter(Boolean)
if (manquants.length) {
  console.error(`ÉTUDE INCOMPLÈTE : aucune ${manquants.join(', ')} reconnue. Vérifie le format des résultats (references/briefs.md) ou relance les agents manquants.`)
  process.exit(3)
}
