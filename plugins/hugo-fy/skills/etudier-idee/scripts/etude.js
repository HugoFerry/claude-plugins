export const meta = {
  name: 'etudier-idee',
  description: 'Étude d’une idée de projet : recherches sourcées en parallèle, synthèse, puis critiques chargés de la réfuter',
  whenToUse: 'Lancé par le skill /hugo-fy:etudier-idee, qui fournit le contexte et les briefs en arguments',
  phases: [
    { title: 'Recherche', detail: 'un chercheur par sujet, en parallèle', model: 'sonnet' },
    { title: 'Synthèse', detail: 'verdict, faisabilité, architecture, première version, risques', model: 'opus' },
    { title: 'Critique', detail: 'des critiques indépendants chargés de réfuter la synthèse', model: 'opus' },
  ],
}

// Arguments attendus (voir references/briefs.md) :
// { contexte, outils, synthese, sujets: [{ cle, brief }], angles: [{ cle, brief }],
//   modele_recherche?: 'sonnet' | 'opus', essai?: true }
const A = args || {}
const texte = v => typeof v === 'string' && v.trim().length > 0
const manque = []
for (const k of ['contexte', 'outils', 'synthese']) if (!texte(A[k])) manque.push(k)
for (const k of ['sujets', 'angles']) {
  if (!Array.isArray(A[k]) || A[k].length === 0) manque.push(`${k} (tableau non vide attendu)`)
  else if (A[k].some(x => !x || !texte(x.cle) || !texte(x.brief))) manque.push(`${k} (chaque élément demande cle et brief, en texte)`)
  else if (new Set(A[k].map(x => x.cle)).size !== A[k].length) manque.push(`${k} (clés en double)`)
}
if (Array.isArray(A.angles) && !A.angles.some(a => a && a.cle === 'utilite')) manque.push('angles (l’angle « utilite » est obligatoire)')
if (manque.length) return { erreur: `Arguments manquants ou invalides : ${manque.join(', ')}` }

const agentsPrevus = A.sujets.length + 1 + A.angles.length
if (A.essai === true) {
  return { essai: true, sujets: A.sujets.map(s => s.cle), angles: A.angles.map(a => a.cle), agents_prevus: agentsPrevus }
}

const RECHERCHE = {
  type: 'object',
  properties: {
    sujet: { type: 'string' },
    constats: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          constat: { type: 'string' },
          details: { type: 'string' },
          sources: { type: 'array', items: { type: 'string' } },
          confiance: { type: 'string', enum: ['haute', 'moyenne', 'basse'] },
          consequence_pour_le_projet: { type: 'string' },
        },
        required: ['constat', 'details', 'sources', 'confiance', 'consequence_pour_le_projet'],
      },
    },
    questions_ouvertes: { type: 'array', items: { type: 'string' } },
  },
  required: ['sujet', 'constats', 'questions_ouvertes'],
}

const CRITIQUE = {
  type: 'object',
  properties: {
    angle: { type: 'string' },
    verdict_general: { type: 'string' },
    problemes: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          probleme: { type: 'string' },
          gravite: { type: 'string', enum: ['bloquant', 'important', 'mineur'] },
          correction_proposee: { type: 'string' },
          sources: { type: 'array', items: { type: 'string' } },
        },
        required: ['probleme', 'gravite', 'correction_proposee', 'sources'],
      },
    },
    ajouts_proposes: { type: 'array', items: { type: 'string' } },
  },
  required: ['angle', 'verdict_general', 'problemes', 'ajouts_proposes'],
}

const modeleRecherche = A.modele_recherche === 'opus' ? 'opus' : 'sonnet'
log(`${agentsPrevus} agents prévus : ${A.sujets.length} chercheurs (${modeleRecherche}), 1 synthèse et ${A.angles.length} critiques (opus)`)

phase('Recherche')
const recherches = await parallel(A.sujets.map(s => () =>
  agent(`${A.contexte}\n\n${s.brief}\n\n${A.outils}`,
    { label: `recherche:${s.cle}`, phase: 'Recherche', schema: RECHERCHE, model: modeleRecherche, effort: 'medium' })))
const rendues = recherches.filter(Boolean)
const perdues = A.sujets.filter((_, i) => !recherches[i]).map(s => s.cle)
log(`${rendues.length}/${A.sujets.length} recherches rendues${perdues.length ? ` ; perdues : ${perdues.join(', ')}` : ''}`)
if (rendues.length === 0) return { erreur: 'Aucune recherche rendue : étude arrêtée avant la synthèse.' }

phase('Synthèse')
const synthese = await agent(
  `${A.contexte}\n\nVoici les recherches de ${rendues.length} chercheurs (JSON) :\n${JSON.stringify(rendues, null, 1)}\n\n${A.synthese}`,
  { label: 'synthèse', phase: 'Synthèse', model: 'opus', effort: 'high' })
if (!synthese) return { erreur: 'La synthèse n’a pas été rendue.', recherches: rendues, perdues }

phase('Critique')
const critiques = await parallel(A.angles.map(a => () =>
  agent(`${A.contexte}\n\nVoici la synthèse de faisabilité à critiquer :\n\n${synthese}\n\n${a.brief}\n\n${A.outils}\n\nSois exigeant et précis. Réponds en français.`,
    { label: `critique:${a.cle}`, phase: 'Critique', schema: CRITIQUE, model: 'opus', effort: 'medium' })))
const critiquesRendues = critiques.filter(Boolean)
const critiquesPerdues = A.angles.filter((_, i) => !critiques[i]).map(a => a.cle)
if (critiquesPerdues.length) log(`Critiques perdues : ${critiquesPerdues.join(', ')}`)
const toutesPerdues = [...perdues, ...critiquesPerdues]

if (critiquesRendues.length === 0) {
  return { erreur: 'Aucune critique rendue : la synthèse n’a pas été réfutée. Relance avec resumeFromRunId.', recherches: rendues, synthese, critiques: [], perdues: toutesPerdues }
}
const avertissement = critiquesPerdues.includes('utilite')
  ? 'La critique « utilite » est perdue : relance avec resumeFromRunId avant de consolider.'
  : undefined

return { recherches: rendues, synthese, critiques: critiquesRendues, perdues: toutesPerdues, complet: toutesPerdues.length === 0, avertissement }
