// Service de skills : découverte (bundled + utilisateur), lecture progressive, installation GitHub, création.
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, relative, resolve, sep } from 'node:path'
import AdmZip from 'adm-zip'
import type { SkillMeta } from '@shared/types'
import { buildSkillMd, parseSkillMd, validateSkillName } from './skill-format'
import type { SkillService } from '../tools/registry'

export interface SkillRoot {
  dir: string
  source: 'bundled' | 'user'
}

const MAX_SKILL_FILES = 200

export function listSkillDirs(root: SkillRoot): SkillMeta[] {
  if (!existsSync(root.dir)) return []
  const out: SkillMeta[] = []
  for (const entry of readdirSync(root.dir, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue
    const dir = join(root.dir, entry.name)
    const file = join(dir, 'SKILL.md')
    if (!existsSync(file)) continue
    try {
      const parsed = parseSkillMd(readFileSync(file, 'utf8'))
      out.push({
        name: parsed.frontmatter.name,
        description: parsed.frontmatter.description,
        path: dir,
        source: root.source,
        files: listFiles(dir)
      })
    } catch {
      // Un skill invalide est ignoré (signalé dans les logs de l'application)
    }
  }
  return out
}

function listFiles(dir: string, base = dir, acc: string[] = []): string[] {
  if (acc.length >= MAX_SKILL_FILES) return acc
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name)
    if (e.isDirectory()) listFiles(p, base, acc)
    else acc.push(relative(base, p).split(sep).join('/'))
  }
  return acc
}

/** Parse "owner/repo", "owner/repo/sous-dossier" ou une URL github.com. */
export function parseRepoRef(input: string): { owner: string; repo: string; subpath: string } {
  let s = input.trim().replace(/\.git$/, '')
  s = s.replace(/^https?:\/\/github\.com\//i, '').replace(/^github\.com\//i, '')
  s = s.replace(/\/tree\/[^/]+\//, '/')
  const parts = s.split('/').filter(Boolean)
  if (parts.length < 2) throw new Error('Format attendu : owner/repo ou owner/repo/dossier')
  const [owner, repo, ...rest] = parts
  if (!/^[\w.-]+$/.test(owner) || !/^[\w.-]+$/.test(repo)) throw new Error('Nom de dépôt invalide')
  return { owner, repo, subpath: rest.join('/') }
}

async function downloadRepoZip(owner: string, repo: string): Promise<Buffer> {
  for (const branch of ['HEAD', 'main', 'master']) {
    const url = `https://codeload.github.com/${owner}/${repo}/zip/refs/heads/${branch}`
    const res = await fetch(url, { redirect: 'follow', signal: AbortSignal.timeout(60_000) })
    if (res.ok) return Buffer.from(await res.arrayBuffer())
  }
  throw new Error(`Impossible de télécharger ${owner}/${repo} (dépôt privé, inexistant, ou branche introuvable)`)
}

export class SkillsManager implements SkillService {
  constructor(
    private readonly roots: () => SkillRoot[],
    private readonly userDir: () => string,
    private readonly fetchZip: (owner: string, repo: string) => Promise<Buffer> = downloadRepoZip
  ) {}

  all(): SkillMeta[] {
    const seen = new Map<string, SkillMeta>()
    // Le répertoire utilisateur prime sur les skills intégrés.
    for (const root of this.roots()) {
      for (const s of listSkillDirs(root)) seen.set(s.name, s)
    }
    return [...seen.values()].sort((a, b) => a.name.localeCompare(b.name))
  }

  list(): Array<{ name: string; description: string; source: string }> {
    return this.all().map((s) => ({ name: s.name, description: s.description, source: s.source === 'bundled' ? 'intégré' : 'utilisateur' }))
  }

  view(name: string, file?: string): string {
    const skill = this.all().find((s) => s.name === name)
    if (!skill) throw new Error(`Skill inconnu : ${name}. Utiliser skills_list.`)
    if (!file) return readFileSync(join(skill.path, 'SKILL.md'), 'utf8')
    const target = resolve(skill.path, file)
    if (!target.startsWith(resolve(skill.path) + sep)) throw new Error('Chemin hors du skill refusé')
    if (!existsSync(target) || statSync(target).isDirectory()) throw new Error(`Fichier introuvable dans le skill : ${file}`)
    return readFileSync(target, 'utf8')
  }

  async install(repoInput: string): Promise<string> {
    const { owner, repo, subpath } = parseRepoRef(repoInput)
    const zip = new AdmZip(await this.fetchZip(owner, repo))
    const tmp = mkdtempSync(join(tmpdir(), 'noagent-skill-'))
    try {
      zip.extractAllTo(tmp, true)
      const top = readdirSync(tmp).find((d) => statSync(join(tmp, d)).isDirectory())
      if (!top) throw new Error('Archive vide')
      const base = join(tmp, top, subpath)
      if (!existsSync(base)) throw new Error(`Dossier introuvable dans le dépôt : ${subpath || '/'}`)

      const found: string[] = []
      const scan = (dir: string, depth: number) => {
        if (depth > 6) return
        if (existsSync(join(dir, 'SKILL.md'))) found.push(dir)
        for (const e of readdirSync(dir, { withFileTypes: true })) {
          if (e.isDirectory() && e.name !== 'node_modules' && !e.name.startsWith('.')) scan(join(dir, e.name), depth + 1)
        }
      }
      scan(base, 0)
      if (found.length === 0) throw new Error('Aucun SKILL.md trouvé dans ce dépôt')

      const installed: string[] = []
      const skipped: string[] = []
      for (const dir of found) {
        try {
          const parsed = parseSkillMd(readFileSync(join(dir, 'SKILL.md'), 'utf8'))
          const nameErr = validateSkillName(parsed.frontmatter.name)
          if (nameErr) {
            skipped.push(`${parsed.frontmatter.name} (${nameErr})`)
            continue
          }
          const dest = join(this.userDir(), parsed.frontmatter.name)
          mkdirSync(dest, { recursive: true })
          cpSync(dir, dest, { recursive: true, force: true })
          installed.push(parsed.frontmatter.name)
        } catch (err) {
          skipped.push(`${relative(base, dir) || '.'} (${(err as Error).message})`)
        }
      }
      const parts = [`Installés : ${installed.join(', ') || 'aucun'}`]
      if (skipped.length) parts.push(`Ignorés : ${skipped.join('; ')}`)
      return parts.join('\n')
    } finally {
      rmSync(tmp, { recursive: true, force: true })
    }
  }

  create(name: string, description: string, body: string): string {
    const err = validateSkillName(name)
    if (err) throw new Error(err)
    const dir = join(this.userDir(), name)
    mkdirSync(dir, { recursive: true })
    writeFileSync(join(dir, 'SKILL.md'), buildSkillMd(name, description, body), 'utf8')
    return `Skill « ${name} » créé dans ${dir}`
  }

  remove(name: string): boolean {
    const skill = this.all().find((s) => s.name === name && s.source === 'user')
    if (!skill) return false
    rmSync(skill.path, { recursive: true, force: true })
    return true
  }
}
