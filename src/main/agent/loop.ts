// Boucle agentique : modèle → appels d'outils → observations → … jusqu'à une réponse finale.
import { randomUUID } from 'node:crypto'
import type { AgentEvent, ChatMessage, ToolCall } from '@shared/types'
import type { ChatCompletionMessage } from '../providers/openai'
import type { ProviderRouter } from '../providers/router'
import type { ToolContext, ToolRegistry } from '../tools/registry'

export interface LoopOptions {
  sessionId: string
  /** Messages envoyés au modèle (système inclus). Muté au fil de la boucle. */
  messages: ChatCompletionMessage[]
  router: ProviderRouter
  registry: ToolRegistry
  ctx: ToolContext
  signal: AbortSignal
  maxIterations: number
  /** Sous-agent : ne diffuse pas le texte au chat (seuls les outils sont visibles). */
  quiet?: boolean
  /** Filtre des outils disponibles (ex. reviewer en lecture seule). */
  toolFilter?: (name: string) => boolean
  /** Outils réservés au sous-agent ou au reviewer : exclus de la liste normale. */
  subagent?: boolean
  emit: (e: AgentEvent) => void
  /** Notifie chaque message produit (pour la persistance). */
  onMessage?: (m: ChatMessage) => void
  onProvider?: (provider: string, model: string) => void
}

export interface LoopResult {
  finalText: string
  stopped: boolean
  toolLog: Array<{ name: string; args: string; ok: boolean; output: string }>
  messages: ChatMessage[]
}

const MAX_CONTEXT_CHARS = 320_000

export async function runAgentLoop(opts: LoopOptions): Promise<LoopResult> {
  const { sessionId, messages, router, registry, signal, emit } = opts
  const produced: ChatMessage[] = []
  const toolLog: LoopResult['toolLog'] = []
  let finalText = ''

  const record = (m: ChatMessage) => {
    produced.push(m)
    opts.onMessage?.(m)
    if (!opts.quiet) emit({ type: 'message', sessionId, message: m })
  }

  for (let iter = 0; iter < opts.maxIterations; iter++) {
    if (signal.aborted) return { finalText, stopped: true, toolLog, messages: produced }

    if (!opts.quiet) emit({ type: 'thinking', sessionId, active: true })
    let res
    try {
      res = await router.chat({
        messages: compactContext(messages),
        tools: registry.specs({ subagent: opts.subagent }).filter((t) => !opts.toolFilter || opts.toolFilter(t.function.name)),
        signal,
        onDelta: opts.quiet ? undefined : (delta) => emit({ type: 'text', sessionId, delta }),
        onFallback: (from, reason) => {
          if (!opts.quiet) emit({ type: 'error', sessionId, message: `${from.def.name} ignoré : ${reason}` })
        }
      })
    } finally {
      if (!opts.quiet) emit({ type: 'thinking', sessionId, active: false })
    }
    opts.onProvider?.(res.provider.def.name, res.provider.model)
    if (!opts.quiet) emit({ type: 'provider', sessionId, provider: res.provider.def.name, model: res.provider.model })

    const toolCalls: ToolCall[] = res.toolCalls
    const assistant: ChatMessage = {
      id: randomUUID(),
      role: 'assistant',
      content: res.content,
      tool_calls: toolCalls.length ? toolCalls : undefined,
      createdAt: Date.now()
    }
    record(assistant)
    messages.push({ role: 'assistant', content: res.content || null, tool_calls: toolCalls.length ? toolCalls : undefined })

    if (toolCalls.length === 0) {
      finalText = res.content
      return { finalText, stopped: false, toolLog, messages: produced }
    }

    // Exécution : les outils « concurrent » d'un même lot tournent en parallèle, les autres à la suite.
    const outcomes = await executeToolCalls(toolCalls, opts, sessionId)
    for (const { call, ok, output, name, args } of outcomes) {
      toolLog.push({ name, args, ok, output })
      const toolMsg: ChatMessage = {
        id: randomUUID(),
        role: 'tool',
        content: output,
        tool_call_id: call.id,
        name,
        createdAt: Date.now(),
        meta: { ok }
      }
      record(toolMsg)
      messages.push({ role: 'tool', tool_call_id: call.id, name, content: output })
    }
    if (signal.aborted) return { finalText, stopped: true, toolLog, messages: produced }
  }

  finalText = `Limite d'itérations atteinte (${opts.maxIterations}). Le travail peut être incomplet.`
  if (!opts.quiet) emit({ type: 'error', sessionId, message: finalText })
  return { finalText, stopped: false, toolLog, messages: produced }
}

interface Outcome {
  call: ToolCall
  name: string
  args: string
  ok: boolean
  output: string
}

async function executeToolCalls(calls: ToolCall[], opts: LoopOptions, sessionId: string): Promise<Outcome[]> {
  const outcomes: Outcome[] = []
  const runOne = async (call: ToolCall): Promise<Outcome> => {
    const name = call.function.name
    const args = call.function.arguments || '{}'
    if (!opts.quiet) opts.emit({ type: 'tool_start', sessionId, callId: call.id, name, args })
    const result = await opts.registry.execute(name, args, opts.ctx)
    if (!opts.quiet) opts.emit({ type: 'tool_end', sessionId, callId: call.id, ok: result.ok, output: result.output })
    return { call, name, args, ok: result.ok, output: result.output }
  }

  let batch: ToolCall[] = []
  const flush = async () => {
    if (batch.length === 0) return
    outcomes.push(...(await Promise.all(batch.map(runOne))))
    batch = []
  }
  for (const call of calls) {
    if (opts.signal.aborted) break
    const tool = opts.registry.get(call.function.name)
    if (tool?.concurrent) {
      batch.push(call)
    } else {
      await flush()
      outcomes.push(await runOne(call))
    }
  }
  await flush()
  return outcomes
}

/**
 * Compacte le contexte : les anciennes sorties d'outils sont tronquées, puis les plus
 * anciens tours sont retirés si le total dépasse le budget. Le système et le dernier tour restent.
 */
export function compactContext(messages: ChatCompletionMessage[]): ChatCompletionMessage[] {
  const KEEP_RECENT = 12
  const out = messages.map((m, i) => {
    if (m.role === 'tool' && m.content && i < messages.length - KEEP_RECENT && m.content.length > 1500) {
      return { ...m, content: `${m.content.slice(0, 600)}\n… [sortie ancienne tronquée]` }
    }
    return m
  })
  let total = out.reduce((n, m) => n + (m.content?.length ?? 0), 0)
  if (total <= MAX_CONTEXT_CHARS) return out
  // Retire les messages les plus anciens (après le système) jusqu'à repasser sous le budget.
  const system = out.filter((m) => m.role === 'system')
  const rest = out.filter((m) => m.role !== 'system')
  while (rest.length > 2 && total > MAX_CONTEXT_CHARS) {
    const dropped = rest.shift()
    total -= dropped?.content?.length ?? 0
  }
  // Un message « tool » orphelin (sans son appel assistant) fait échouer les API : on le retire.
  while (rest.length && rest[0].role === 'tool') rest.shift()
  rest.unshift({ role: 'user', content: '[Historique ancien compacté pour tenir dans le contexte.]' })
  return [...system, ...rest]
}
