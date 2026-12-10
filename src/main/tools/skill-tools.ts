// Outils de skills : découverte progressive (liste → lecture), installation depuis GitHub, création.
import { str, type Tool } from './registry'

const skillsList: Tool = {
  name: 'skills_list',
  description: 'Liste les skills disponibles (nom + description uniquement). Charger ensuite le détail avec skill_view.',
  parameters: { type: 'object', properties: {} },
  concurrent: true,
  async run(_args, ctx) {
    const list = ctx.services.skills.list()
    if (list.length === 0) return 'Aucun skill installé. Utiliser skill_install pour en ajouter depuis GitHub.'
    return list.map((s) => `- ${s.name} [${s.source}] : ${s.description}`).join('\n')
  }
}

const skillView: Tool = {
  name: 'skill_view',
  description: 'Charge les instructions complètes d’un skill (SKILL.md), ou un fichier de ses ressources si file est fourni.',
  parameters: {
    type: 'object',
    properties: { name: { type: 'string' }, file: { type: 'string', description: 'Chemin relatif dans le skill, ex. references/api.md' } },
    required: ['name']
  },
  concurrent: true,
  async run(args, ctx) {
    return ctx.services.skills.view(str(args, 'name'), str(args, 'file', false) || undefined)
  }
}

const skillInstall: Tool = {
  name: 'skill_install',
  description: 'Installe des skills depuis un dépôt GitHub, au format owner/repo (ou owner/repo/dossier). Tous les SKILL.md trouvés sont importés.',
  parameters: { type: 'object', properties: { repo: { type: 'string' } }, required: ['repo'] },
  async run(args, ctx) {
    await ctx.policy.guard(ctx.sessionId, 'skill_install', `Installer des skills depuis ${str(args, 'repo')}`, 'Téléchargement depuis github.com (archive publique).')
    return ctx.services.skills.install(str(args, 'repo'))
  }
}

const skillCreate: Tool = {
  name: 'skill_create',
  description:
    'Crée un nouveau skill réutilisable à partir d’une procédure qui vient de fonctionner. name : minuscules, chiffres, tirets. body : instructions Markdown claires (étapes, commandes, pièges).',
  parameters: {
    type: 'object',
    properties: {
      name: { type: 'string' },
      description: { type: 'string', description: 'Une phrase : ce que fait le skill et quand l’utiliser' },
      body: { type: 'string' }
    },
    required: ['name', 'description', 'body']
  },
  async run(args, ctx) {
    return ctx.services.skills.create(str(args, 'name'), str(args, 'description'), str(args, 'body'))
  }
}

export const skillTools = [skillsList, skillView, skillInstall, skillCreate]
