// Client minimal et robuste pour les API compatibles OpenAI (Chat Completions, streaming, tools).

import type { ChatMessage, ToolCall } from '@shared/types'

export class ProviderError extends Error {
  constructor(
    message: string,
    readonly status: number | undefined,
    readonly retryAfterMs?: number,
    readonly kind: 'rate_limit' | 'auth' | 'server' | 'network' | 'bad_request' | 'unknown' = 'unknown'
  ) {
    super(message)
    this.name = 'ProviderError'
  }
}

export interface ToolSpec {
  type: 'function'
  function: { name: string; description: string; parameters: Record<string, unknown> }
}

export interface ChatRequest {
  baseUrl: string
  apiKey?: string
  model: string
  messages: ChatCompletionMessage[]
  tools?: ToolSpec[]
  temperature?: number
  signal?: AbortSignal
  onDelta?: (text: string) => void
}

export interface ChatCompletionMessage {
  role: 'system' | 'user' | 'assistant' | 'tool'
  content: string | null
  tool_calls?: ToolCall[]
  tool_call_id?: string
  name?: string
}

export interface ChatResult {
  content: string
  toolCalls: ToolCall[]
  finishReason: string | null
}

/** Convertit l'historique interne en messages acceptés par l'API. */
export function toApiMessages(messages: ChatMessage[]): ChatCompletionMessage[] {
  return messages.map((m) => {
    const base: ChatCompletionMessage = { role: m.role, content: m.content }
    if (m.role === 'assistant' && m.tool_calls?.length) {
      base.tool_calls = m.tool_calls
      if (!m.content) base.content = null
    }
    if (m.role === 'tool') {
      base.tool_call_id = m.tool_call_id
      if (m.name) base.name = m.name
    }
    return base
  })
}

function classify(status: number): ProviderError['kind'] {
  if (status === 429) return 'rate_limit'
  if (status === 401 || status === 403) return 'auth'
  if (status >= 500) return 'server'
  if (status >= 400) return 'bad_request'
  return 'unknown'
}

function parseRetryAfter(value: string | null): number | undefined {
  if (!value) return undefined
  const seconds = Number(value)
  if (!Number.isNaN(seconds)) return Math.max(0, seconds * 1000)
  const date = Date.parse(value)
  return Number.isNaN(date) ? undefined : Math.max(0, date - Date.now())
}

function headers(apiKey?: string): Record<string, string> {
  const h: Record<string, string> = { 'Content-Type': 'application/json', Accept: 'text/event-stream' }
  if (apiKey) h.Authorization = `Bearer ${apiKey}`
  return h
}

/** Découpe un flux SSE en lignes `data:` (la valeur `[DONE]` est renvoyée telle quelle). */
export async function* readSSE(body: ReadableStream<Uint8Array>): AsyncGenerator<string> {
  const reader = body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  for (;;) {
    const { value, done } = await reader.read()
    if (done) break
    buffer += decoder.decode(value, { stream: true })
    let idx: number
    while ((idx = buffer.indexOf('\n')) >= 0) {
      const line = buffer.slice(0, idx).replace(/\r$/, '')
      buffer = buffer.slice(idx + 1)
      if (line.startsWith('data:')) yield line.slice(5).trim()
    }
  }
  const rest = buffer.trim()
  if (rest.startsWith('data:')) yield rest.slice(5).trim()
}

/** Accumule les deltas de tool_calls (indexés) en appels complets. */
class ToolCallAccumulator {
  private calls = new Map<number, ToolCall>()
  push(deltas: Array<{ index: number; id?: string; function?: { name?: string; arguments?: string } }>): void {
    for (const d of deltas) {
      let call = this.calls.get(d.index)
      if (!call) {
        call = { id: d.id ?? `call_${d.index}_${Date.now().toString(36)}`, type: 'function', function: { name: '', arguments: '' } }
        this.calls.set(d.index, call)
      }
      if (d.id) call.id = d.id
      if (d.function?.name) call.function.name += d.function.name
      if (d.function?.arguments) call.function.arguments += d.function.arguments
    }
  }
  result(): ToolCall[] {
    return [...this.calls.entries()].sort((a, b) => a[0] - b[0]).map(([, c]) => c)
  }
}

export async function chatCompletion(req: ChatRequest): Promise<ChatResult> {
  const body: Record<string, unknown> = {
    model: req.model,
    messages: req.messages,
    stream: true,
    temperature: req.temperature ?? 0.2
  }
  if (req.tools?.length) {
    body.tools = req.tools
    body.tool_choice = 'auto'
  }

  let res: Response
  try {
    res = await fetch(`${req.baseUrl.replace(/\/$/, '')}/chat/completions`, {
      method: 'POST',
      headers: headers(req.apiKey),
      body: JSON.stringify(body),
      signal: req.signal
    })
  } catch (err) {
    if ((err as Error).name === 'AbortError') throw err
    throw new ProviderError(`Connexion impossible à ${req.baseUrl} : ${(err as Error).message}`, undefined, undefined, 'network')
  }

  if (!res.ok || !res.body) {
    const text = await res.text().catch(() => '')
    throw new ProviderError(
      `HTTP ${res.status} : ${text.slice(0, 500) || res.statusText}`,
      res.status,
      parseRetryAfter(res.headers.get('retry-after')),
      classify(res.status)
    )
  }

  let content = ''
  let finishReason: string | null = null
  const tools = new ToolCallAccumulator()

  for await (const data of readSSE(res.body)) {
    if (!data || data === '[DONE]') continue
    let chunk: any
    try {
      chunk = JSON.parse(data)
    } catch {
      continue
    }
    if (chunk.error) {
      throw new ProviderError(`Erreur du fournisseur : ${chunk.error.message ?? JSON.stringify(chunk.error)}`, undefined, undefined, 'server')
    }
    const choice = chunk.choices?.[0]
    if (!choice) continue
    const delta = choice.delta ?? {}
    if (typeof delta.content === 'string' && delta.content.length > 0) {
      content += delta.content
      req.onDelta?.(delta.content)
    }
    if (Array.isArray(delta.tool_calls)) tools.push(delta.tool_calls)
    if (choice.finish_reason) finishReason = choice.finish_reason
  }

  return { content, toolCalls: tools.result(), finishReason }
}

/** Liste les modèles exposés par un fournisseur (GET /models). */
export async function listModels(baseUrl: string, apiKey?: string): Promise<string[]> {
  const res = await fetch(`${baseUrl.replace(/\/$/, '')}/models`, {
    headers: apiKey ? { Authorization: `Bearer ${apiKey}` } : {},
    signal: AbortSignal.timeout(15_000)
  })
  if (!res.ok) throw new ProviderError(`HTTP ${res.status} sur /models`, res.status, undefined, classify(res.status))
  const json = (await res.json()) as { data?: Array<{ id: string }> }
  return (json.data ?? []).map((m) => m.id)
}
