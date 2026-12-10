// Registre d'outils : chaque outil déclare son schéma JSON, son mode d'exécution et son handler.
import type { ToolSpec } from '../providers/openai'
import type { Policy } from '../security/policy'
import type { AgentEvent, AppSettings } from '@shared/types'

export const MAX_OUTPUT_CHARS = 12_000

export interface ToolContext {
  sessionId: string
  workspace: string
  signal: AbortSignal
  policy: Policy
  emit: (event: AgentEvent) => void
  services: Services
  /** Profondeur de délégation (0 = agent principal). */
  depth: number
}

/** Services fournis par le processus principal (injectés pour rester testables). */
export interface Services {
  settings(): AppSettings
  trash(absPath: string): Promise<void>
  processes: ProcessService
  skills: SkillService
  memory: MemoryService
  delegate(task: string, ctx: ToolContext): Promise<string>
  webSearch(query: string, limit: number): Promise<Array<{ title: string; url: string; snippet: string }>>
}

export interface ProcessService {
  start(sessionId: string, name: string, command: string, cwd: string): Promise<string>
  logs(id: string, tail: number): string
  stop(id: string): Promise<boolean>
  list(): string
}

export interface SkillService {
  list(): Array<{ name: string; description: string; source: string }>
  view(name: string, file?: string): string
  install(repo: string): Promise<string>
  create(name: string, description: string, body: string): string
}

export interface MemoryService {
  read(target: 'agent' | 'user'): string
  write(target: 'agent' | 'user', content: string, mode: 'append' | 'replace'): void
}

export interface Tool {
  name: string
  description: string
  parameters: Record<string, unknown>
  /** Peut s'exécuter en parallèle avec d'autres outils de même nature. */
  concurrent?: boolean
  /** Outil réservé à l'agent principal (ex. délégation). */
  mainOnly?: boolean
  run(args: Record<string, unknown>, ctx: ToolContext): Promise<string>
}

export interface ToolResult {
  ok: boolean
  output: string
}

export class ToolRegistry {
  private tools = new Map<string, Tool>()

  register(...tools: Tool[]): void {
    for (const t of tools) this.tools.set(t.name, t)
  }

  get(name: string): Tool | undefined {
    return this.tools.get(name)
  }

  specs(options: { subagent?: boolean } = {}): ToolSpec[] {
    return [...this.tools.values()]
      .filter((t) => !(options.subagent && t.mainOnly))
      .map((t) => ({ type: 'function' as const, function: { name: t.name, description: t.description, parameters: t.parameters } }))
  }

  async execute(name: string, rawArgs: string, ctx: ToolContext): Promise<ToolResult> {
    const tool = this.tools.get(name)
    if (!tool) return { ok: false, output: `Outil inconnu : ${name}` }
    let args: Record<string, unknown>
    try {
      args = rawArgs.trim() ? (JSON.parse(rawArgs) as Record<string, unknown>) : {}
    } catch {
      return { ok: false, output: `Arguments JSON invalides pour ${name} : ${rawArgs.slice(0, 200)}` }
    }
    try {
      const out = await tool.run(args, ctx)
      return { ok: true, output: truncate(out) }
    } catch (err) {
      return { ok: false, output: truncate(`Erreur dans ${name} : ${(err as Error).message}`) }
    }
  }
}

export function truncate(text: string, max = MAX_OUTPUT_CHARS): string {
  if (text.length <= max) return text
  const head = text.slice(0, Math.floor(max * 0.7))
  const tail = text.slice(-Math.floor(max * 0.25))
  return `${head}\n\n… [${text.length - head.length - tail.length} caractères omis] …\n\n${tail}`
}

export function str(args: Record<string, unknown>, key: string, required = true): string {
  const v = args[key]
  if (v === undefined || v === null || v === '') {
    if (required) throw new Error(`Paramètre manquant : ${key}`)
    return ''
  }
  return String(v)
}

export function num(args: Record<string, unknown>, key: string, fallback: number): number {
  const v = args[key]
  const n = typeof v === 'number' ? v : Number(v)
  return Number.isFinite(n) ? n : fallback
}

