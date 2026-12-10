// Outils de fichiers : lecture, écriture, édition exacte, arborescence, recherche, déplacement, corbeille.
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, statSync, writeFileSync } from 'node:fs'
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path'
import { isInside } from '../security/policy'
import { snapshotBeforeWrite } from '../security/checkpoints'
import { num, str, type Tool, type ToolContext } from './registry'

const IGNORED_DIRS = new Set(['node_modules', '.git', 'dist', 'out', '.venv', '__pycache__', 'release'])
const MAX_READ_BYTES = 2_000_000

/** Résout un chemin : relatif = dans le workspace ; hors workspace = approbation requise. */
export async function resolveSafe(ctx: ToolContext, p: string, action: 'read' | 'write' | 'delete' | 'list'): Promise<string> {
  const abs = isAbsolute(p) ? resolve(p) : resolve(ctx.workspace, p)
  if (!isInside(ctx.workspace, abs) && action !== 'read' && action !== 'list') {
    await ctx.policy.guard(ctx.sessionId, 'outside_workspace', `Écrire hors du workspace : ${abs}`, `Action ${action} sur ${abs}`)
  }
  if (action === 'delete') {
    await ctx.policy.guard(ctx.sessionId, 'delete', `Supprimer : ${abs}`, 'Le contenu ira dans la corbeille.')
  }
  return abs
}

const rel = (ctx: ToolContext, abs: string) => {
  const r = relative(ctx.workspace, abs)
  return r && !r.startsWith('..') ? r.split(sep).join('/') : abs
}

export const readFile: Tool = {
  name: 'read_file',
  description: 'Lit un fichier texte. Renvoie le contenu avec numéros de ligne. Utiliser offset/limit (lignes) pour les gros fichiers.',
  parameters: {
    type: 'object',
    properties: {
      path: { type: 'string', description: 'Chemin relatif au workspace ou absolu' },
      offset: { type: 'number', description: 'Première ligne (1-based)' },
      limit: { type: 'number', description: 'Nombre de lignes' }
    },
    required: ['path']
  },
  concurrent: true,
  async run(args, ctx) {
    const abs = await resolveSafe(ctx, str(args, 'path'), 'read')
    if (!existsSync(abs)) throw new Error(`Fichier introuvable : ${abs}`)
    const st = statSync(abs)
    if (st.isDirectory()) throw new Error(`${abs} est un dossier ; utiliser list_dir`)
    if (st.size > MAX_READ_BYTES) throw new Error(`Fichier trop volumineux (${st.size} octets) ; utiliser offset/limit ou search_files`)
    const lines = readFileSync(abs, 'utf8').split('\n')
    const offset = Math.max(1, num(args, 'offset', 1))
    const limit = Math.min(num(args, 'limit', 400), 2000)
    const slice = lines.slice(offset - 1, offset - 1 + limit)
    return slice.map((l, i) => `${String(offset + i).padStart(5)}\t${l}`).join('\n') +
      (offset - 1 + limit < lines.length ? `\n… (${lines.length} lignes au total)` : '')
  }
}

export const writeFile: Tool = {
  name: 'write_file',
  description: 'Crée ou remplace un fichier avec le contenu fourni. Crée les dossiers parents. Une sauvegarde est faite automatiquement.',
  parameters: {
    type: 'object',
    properties: {
      path: { type: 'string' },
      content: { type: 'string' }
    },
    required: ['path', 'content']
  },
  async run(args, ctx) {
    const abs = await resolveSafe(ctx, str(args, 'path'), 'write')
    const content = str(args, 'content', false)
    const cp = snapshotBeforeWrite(ctx.sessionId, abs)
    mkdirSync(dirname(abs), { recursive: true })
    writeFileSync(abs, content, 'utf8')
    return `Écrit ${content.length} caractères dans ${rel(ctx, abs)}${cp ? ` (sauvegarde ${cp.id})` : ' (nouveau fichier)'}`
  }
}

export const editFile: Tool = {
  name: 'edit_file',
  description:
    'Remplace une chaîne EXACTE dans un fichier. old_string doit être unique sauf si replace_all=true. Préférer ceci à write_file pour les modifications ciblées.',
  parameters: {
    type: 'object',
    properties: {
      path: { type: 'string' },
      old_string: { type: 'string' },
      new_string: { type: 'string' },
      replace_all: { type: 'boolean' }
    },
    required: ['path', 'old_string', 'new_string']
  },
  async run(args, ctx) {
    const abs = await resolveSafe(ctx, str(args, 'path'), 'write')
    if (!existsSync(abs)) throw new Error(`Fichier introuvable : ${abs}`)
    const oldS = str(args, 'old_string')
    const newS = str(args, 'new_string', false)
    const text = readFileSync(abs, 'utf8')
    const count = text.split(oldS).length - 1
    if (count === 0) throw new Error('old_string introuvable dans le fichier (vérifier les espaces et fins de ligne)')
    if (count > 1 && args.replace_all !== true) {
      throw new Error(`old_string apparaît ${count} fois ; fournir plus de contexte ou replace_all=true`)
    }
    const updated = args.replace_all === true ? text.split(oldS).join(newS) : text.replace(oldS, () => newS)
    snapshotBeforeWrite(ctx.sessionId, abs)
    writeFileSync(abs, updated, 'utf8')
    return `Modifié ${rel(ctx, abs)} (${count} occurrence${count > 1 ? 's' : ''})`
  }
}

export const listDir: Tool = {
  name: 'list_dir',
  description: 'Liste le contenu d’un dossier (non récursif).',
  parameters: { type: 'object', properties: { path: { type: 'string' } } },
  concurrent: true,
  async run(args, ctx) {
    const abs = await resolveSafe(ctx, str(args, 'path', false) || '.', 'list')
    const entries = readdirSync(abs, { withFileTypes: true })
      .sort((a, b) => Number(b.isDirectory()) - Number(a.isDirectory()) || a.name.localeCompare(b.name))
    return entries.map((e) => `${e.isDirectory() ? '[dir] ' : '      '}${e.name}`).join('\n') || '(dossier vide)'
  }
}

export const makeDir: Tool = {
  name: 'make_dir',
  description: 'Crée un dossier (et ses parents).',
  parameters: { type: 'object', properties: { path: { type: 'string' } }, required: ['path'] },
  async run(args, ctx) {
    const abs = await resolveSafe(ctx, str(args, 'path'), 'write')
    mkdirSync(abs, { recursive: true })
    return `Dossier prêt : ${rel(ctx, abs)}`
  }
}

export const movePath: Tool = {
  name: 'move_path',
  description: 'Déplace ou renomme un fichier ou un dossier.',
  parameters: {
    type: 'object',
    properties: { from: { type: 'string' }, to: { type: 'string' } },
    required: ['from', 'to']
  },
  async run(args, ctx) {
    const from = await resolveSafe(ctx, str(args, 'from'), 'write')
    const to = await resolveSafe(ctx, str(args, 'to'), 'write')
    if (!existsSync(from)) throw new Error(`Source introuvable : ${from}`)
    mkdirSync(dirname(to), { recursive: true })
    renameSync(from, to)
    return `Déplacé ${rel(ctx, from)} → ${rel(ctx, to)}`
  }
}

export const deletePath: Tool = {
  name: 'delete_path',
  description: 'Envoie un fichier ou dossier à la corbeille (réversible). Demande toujours une approbation.',
  parameters: { type: 'object', properties: { path: { type: 'string' } }, required: ['path'] },
  async run(args, ctx) {
    const abs = await resolveSafe(ctx, str(args, 'path'), 'delete')
    if (!existsSync(abs)) throw new Error(`Introuvable : ${abs}`)
    await ctx.services.trash(abs)
    return `Envoyé à la corbeille : ${rel(ctx, abs)}`
  }
}

function globToRegExp(glob: string): RegExp {
  const esc = glob.replace(/[.+^${}()|[\]\\]/g, '\\$&')
  const re = esc.replace(/\*\*\/?/g, '\u0000').replace(/\*/g, '[^/]*').replace(/\?/g, '[^/]').replace(/\u0000/g, '(?:.*/)?')
  return new RegExp(`^${re}$`, 'i')
}

function walk(dir: string, out: string[], limit: number): void {
  if (out.length >= limit) return
  let entries: import('node:fs').Dirent[]
  try {
    entries = readdirSync(dir, { withFileTypes: true })
  } catch {
    return
  }
  for (const e of entries) {
    if (out.length >= limit) return
    if (e.isDirectory()) {
      if (!IGNORED_DIRS.has(e.name)) walk(join(dir, e.name), out, limit)
    } else {
      out.push(join(dir, e.name))
    }
  }
}

export const searchFiles: Tool = {
  name: 'search_files',
  description:
    'Recherche un texte ou une expression régulière dans les fichiers (ignore node_modules, .git, dist). Renvoie fichier:ligne:contenu. Filtre optionnel par glob (ex. **/*.ts).',
  parameters: {
    type: 'object',
    properties: {
      pattern: { type: 'string', description: 'Texte ou regex JavaScript' },
      path: { type: 'string', description: 'Dossier de départ (défaut : workspace)' },
      glob: { type: 'string', description: 'Filtre sur le chemin, ex. **/*.tsx' },
      max_results: { type: 'number' }
    },
    required: ['pattern']
  },
  concurrent: true,
  async run(args, ctx) {
    const root = await resolveSafe(ctx, str(args, 'path', false) || '.', 'list')
    const pattern = new RegExp(str(args, 'pattern'), 'i')
    const filter = str(args, 'glob', false)
    const globRe = filter ? globToRegExp(filter) : undefined
    const max = Math.min(num(args, 'max_results', 80), 500)
    const files: string[] = []
    walk(root, files, 20_000)
    const hits: string[] = []
    for (const f of files) {
      if (hits.length >= max) break
      const r = relative(root, f).split(sep).join('/')
      if (globRe && !globRe.test(r)) continue
      const st = statSync(f)
      if (st.size > 1_000_000) continue
      let content: string
      try {
        content = readFileSync(f, 'utf8')
      } catch {
        continue
      }
      if (content.includes('\u0000')) continue
      const lines = content.split('\n')
      for (let i = 0; i < lines.length && hits.length < max; i++) {
        if (pattern.test(lines[i])) hits.push(`${rel(ctx, f)}:${i + 1}:${lines[i].trim().slice(0, 200)}`)
      }
    }
    return hits.length ? hits.join('\n') : 'Aucun résultat.'
  }
}

export const findFiles: Tool = {
  name: 'find_files',
  description: 'Trouve des fichiers par nom (glob), ex. **/package.json. Ignore node_modules et .git.',
  parameters: {
    type: 'object',
    properties: { glob: { type: 'string' }, path: { type: 'string' } },
    required: ['glob']
  },
  concurrent: true,
  async run(args, ctx) {
    const root = await resolveSafe(ctx, str(args, 'path', false) || '.', 'list')
    const re = globToRegExp(str(args, 'glob'))
    const files: string[] = []
    walk(root, files, 20_000)
    const found = files.map((f) => relative(root, f).split(sep).join('/')).filter((r) => re.test(r)).slice(0, 300)
    return found.length ? found.join('\n') : 'Aucun fichier trouvé.'
  }
}

export const fsTools = [readFile, writeFile, editFile, listDir, makeDir, movePath, deletePath, searchFiles, findFiles]

export const _testing = { globToRegExp, isInside }
