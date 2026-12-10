// Format Agent Skills (agentskills.io) : SKILL.md = frontmatter YAML + corps Markdown.
import YAML from 'yaml'

export interface SkillFrontmatter {
  name: string
  description: string
  license?: string
  compatibility?: string
  metadata?: Record<string, string>
  'allowed-tools'?: string
}

export interface ParsedSkill {
  frontmatter: SkillFrontmatter
  body: string
}

export const NAME_RE = /^[a-z0-9]+(-[a-z0-9]+)*$/

export function validateSkillName(name: string): string | undefined {
  if (!name || name.length > 64) return 'Le nom doit faire 1 à 64 caractères.'
  if (!NAME_RE.test(name)) return 'Le nom ne peut contenir que des lettres minuscules, chiffres et tirets (sans tiret au début, à la fin ou doublé).'
  return undefined
}

export function parseSkillMd(text: string): ParsedSkill {
  const normalized = text.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n')
  const m = normalized.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/)
  if (!m) throw new Error('SKILL.md doit commencer par un frontmatter YAML entre des lignes ---')
  const data = YAML.parse(m[1]) as Partial<SkillFrontmatter> | null
  if (!data || typeof data !== 'object') throw new Error('Frontmatter YAML invalide')
  if (!data.name || !data.description) throw new Error('Les champs name et description sont obligatoires')
  return {
    frontmatter: {
      ...data,
      name: String(data.name),
      description: String(data.description).slice(0, 1024)
    } as SkillFrontmatter,
    body: m[2].trim()
  }
}

export function buildSkillMd(name: string, description: string, body: string): string {
  const safeDesc = description.replace(/\n/g, ' ').trim()
  const fm = YAML.stringify({ name, description: safeDesc, metadata: { author: 'noagent-agent' } }).trimEnd()
  return `---\n${fm}\n---\n\n${body.trim()}\n`
}
