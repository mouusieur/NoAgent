// Politique d'approbation : décide quelles actions de l'agent nécessitent la validation de l'utilisateur.
import { randomUUID } from 'node:crypto'
import { isAbsolute, relative, resolve } from 'node:path'
import type { ApprovalMode, ApprovalRequest } from '@shared/types'

export type ApprovalKind = ApprovalRequest['kind']

/** Commandes réputées sans effet de bord : exécutées sans demander, même en mode « ask ». */
const READ_ONLY_COMMANDS = [
  /^\s*(git\s+(status|diff|log|branch|show|remote)\b)/,
  /^\s*(ls|dir|pwd|cat|type|echo|where|which|tree)\b/,
  /^\s*(node|npm|pnpm|yarn|python|python3|py|go|cargo|dotnet|java|ruby|php)\s+(-v|--version|version)\s*$/,
  /^\s*(npm|pnpm|yarn)\s+(test|run\s+(test|lint|typecheck|build))\b/
]

export function isReadOnlyCommand(command: string): boolean {
  // Un chaînage (&&, ;, |, >) rend la commande potentiellement dangereuse : on demande.
  if (/[;&|><`]|\$\(/.test(command)) return false
  return READ_ONLY_COMMANDS.some((re) => re.test(command))
}

export function isInside(root: string, target: string): boolean {
  const rel = relative(resolve(root), resolve(target))
  return rel === '' || (!rel.startsWith('..') && !isAbsolute(rel))
}

export type ApprovalSink = (sessionId: string, request: ApprovalRequest) => void

export class Policy {
  private pending = new Map<string, { resolve: (ok: boolean) => void; timer: NodeJS.Timeout }>()
  private allowedForSession = new Set<string>()

  constructor(
    private readonly mode: () => ApprovalMode,
    private readonly sink: ApprovalSink,
    private readonly timeoutMs = 10 * 60_000
  ) {}

  /** Demande une approbation si le mode l'exige. Lève une erreur si refusée. */
  async guard(sessionId: string, kind: ApprovalKind, summary: string, detail: string): Promise<void> {
    if (this.mode() === 'auto') return
    const scope = `${sessionId}:${kind}`
    if (this.allowedForSession.has(scope) && kind !== 'delete' && kind !== 'outside_workspace') return

    const request: ApprovalRequest = { id: randomUUID(), kind, summary, detail }
    const ok = await new Promise<boolean>((resolveFn) => {
      const timer = setTimeout(() => {
        this.pending.delete(request.id)
        resolveFn(false)
      }, this.timeoutMs)
      this.pending.set(request.id, { resolve: resolveFn, timer })
      this.sink(sessionId, request)
    })
    if (!ok) throw new Error(`Action refusée par l'utilisateur : ${summary}`)
  }

  /** Réponse de l'interface. `remember` autorise ce type d'action pour la session. */
  respond(id: string, approved: boolean, remember = false, sessionId?: string, kind?: ApprovalKind): boolean {
    const entry = this.pending.get(id)
    if (!entry) return false
    clearTimeout(entry.timer)
    this.pending.delete(id)
    if (approved && remember && sessionId && kind) this.allowedForSession.add(`${sessionId}:${kind}`)
    entry.resolve(approved)
    return true
  }

  cancelAll(): void {
    for (const [id, entry] of this.pending) {
      clearTimeout(entry.timer)
      entry.resolve(false)
      this.pending.delete(id)
    }
  }
}
