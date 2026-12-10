// Routeur multi-fournisseurs : choisit un fournisseur disponible, respecte les quotas,
// met en pause ceux qui renvoient 429 et bascule automatiquement sur le suivant.

import type { ProviderDef, ProviderStatus } from '@shared/types'
import { chatCompletion, ChatCompletionMessage, ChatResult, ProviderError, ToolSpec } from './openai'
import { DailyCounter, RateWindow } from './limiter'

export interface ResolvedProvider {
  def: ProviderDef
  baseUrl: string
  apiKey?: string
  model: string
}

/** Accès aux réglages et aux secrets, injecté pour rester testable. */
export interface ProviderEnvironment {
  catalog(): ProviderDef[]
  settingsFor(id: string): { enabled: boolean; model: string; accountId?: string } | undefined
  keyFor(id: string): string | undefined
  usage(): Record<string, { day: string; count: number }>
  saveUsage(id: string, usage: { day: string; count: number }): void
}

interface RuntimeState {
  window: RateWindow
  daily: DailyCounter
  cooldownUntil?: number
  lastError?: string
  authFailed?: boolean
}

const COOLDOWN_DEFAULT_MS = 60_000
const MAX_WAIT_MS = 20_000

export class ProviderRouter {
  private state = new Map<string, RuntimeState>()

  constructor(
    private readonly env: ProviderEnvironment,
    private readonly now: () => number = Date.now
  ) {}

  private runtime(def: ProviderDef): RuntimeState {
    let st = this.state.get(def.id)
    if (!st) {
      const persisted = this.env.usage()[def.id]
      st = {
        window: new RateWindow(def.rpm ?? Number.POSITIVE_INFINITY, this.now),
        daily: new DailyCounter(def.rpd, persisted)
      }
      this.state.set(def.id, st)
    }
    return st
  }

  /** Fournisseurs configurés et utilisables, dans l'ordre de préférence (locaux d'abord). */
  candidates(): ResolvedProvider[] {
    const out: ResolvedProvider[] = []
    for (const def of this.env.catalog()) {
      const s = this.env.settingsFor(def.id)
      if (!s || !s.enabled || !s.model) continue
      const key = this.env.keyFor(def.id) ?? def.anonymousKey
      if (def.keyRequired && !key) continue
      if (def.requiresAccountId && !s.accountId) continue
      const baseUrl = def.requiresAccountId
        ? def.baseUrl.replace('{accountId}', encodeURIComponent(s.accountId ?? ''))
        : def.baseUrl
      out.push({ def, baseUrl, apiKey: key, model: s.model })
    }
    // Local d'abord (illimité), puis gratuit, puis le reste.
    const rank = (d: ProviderDef) => (d.local ? 0 : d.tier === 'free' || d.tier === 'anonymous' ? 1 : 2)
    return out.sort((a, b) => rank(a.def) - rank(b.def))
  }

  status(): ProviderStatus[] {
    return this.env.catalog().map((def) => {
      const s = this.env.settingsFor(def.id)
      const st = this.runtime(def)
      return {
        id: def.id,
        name: def.name,
        enabled: s?.enabled ?? false,
        model: s?.model ?? '',
        accountId: s?.accountId,
        hasKey: Boolean(this.env.keyFor(def.id)),
        cooldownUntil: st.cooldownUntil && st.cooldownUntil > this.now() ? st.cooldownUntil : undefined,
        lastError: st.lastError,
        requestsToday: st.daily.count,
        rpm: def.rpm,
        rpd: def.rpd
      }
    })
  }

  /** Réinitialise la pause et l'erreur d'un fournisseur (après changement de clé, par ex.). */
  reset(id: string): void {
    this.state.delete(id)
  }

  async chat(opts: {
    messages: ChatCompletionMessage[]
    tools?: ToolSpec[]
    signal?: AbortSignal
    onDelta?: (text: string) => void
    onFallback?: (from: ResolvedProvider, reason: string) => void
    preferred?: string
  }): Promise<ChatResult & { provider: ResolvedProvider }> {
    const all = this.candidates()
    if (all.length === 0) {
      throw new ProviderError(
        'Aucun fournisseur disponible. Ajoutez une clé gratuite (ou activez Ollama / LM Studio) dans l’onglet Fournisseurs.',
        undefined,
        undefined,
        'auth'
      )
    }
    const ordered = opts.preferred
      ? [...all.filter((p) => p.def.id === opts.preferred), ...all.filter((p) => p.def.id !== opts.preferred)]
      : all

    let lastError: Error | undefined
    for (const provider of ordered) {
      const st = this.runtime(provider.def)
      if (st.authFailed) continue
      if (st.cooldownUntil && st.cooldownUntil > this.now()) {
        lastError = new ProviderError(`${provider.def.name} en pause jusqu'à ${new Date(st.cooldownUntil).toLocaleTimeString()}`, 429, undefined, 'rate_limit')
        opts.onFallback?.(provider, 'pause (quota)')
        continue
      }
      if (!st.daily.allowed()) {
        opts.onFallback?.(provider, 'quota journalier atteint')
        continue
      }
      const wait = st.window.waitMs()
      if (wait > MAX_WAIT_MS) {
        opts.onFallback?.(provider, 'trop de requêtes par minute')
        continue
      }
      if (wait > 0) await sleep(wait, opts.signal)

      st.window.record()
      st.daily.record()
      this.env.saveUsage(provider.def.id, st.daily.snapshot())

      try {
        const result = await chatCompletion({
          baseUrl: provider.baseUrl,
          apiKey: provider.apiKey,
          model: provider.model,
          messages: opts.messages,
          tools: opts.tools,
          signal: opts.signal,
          onDelta: opts.onDelta
        })
        st.lastError = undefined
        return { ...result, provider }
      } catch (err) {
        if ((err as Error).name === 'AbortError') throw err
        if (!(err instanceof ProviderError)) throw err
        lastError = err
        st.lastError = err.message.slice(0, 300)
        if (err.kind === 'rate_limit') {
          st.cooldownUntil = this.now() + (err.retryAfterMs ?? COOLDOWN_DEFAULT_MS)
          opts.onFallback?.(provider, 'limite de débit (429)')
          continue
        }
        if (err.kind === 'auth') {
          st.authFailed = true
          opts.onFallback?.(provider, 'clé refusée')
          continue
        }
        if (err.kind === 'server' || err.kind === 'network') {
          st.cooldownUntil = this.now() + 15_000
          opts.onFallback?.(provider, 'service indisponible')
          continue
        }
        // Erreur de requête (400, modèle inconnu, etc.) : inutile de réessayer ailleurs avec le même payload.
        throw err
      }
    }
    throw lastError ?? new ProviderError('Tous les fournisseurs sont indisponibles.', undefined, undefined, 'unknown')
  }
}

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const t = setTimeout(resolve, ms)
    signal?.addEventListener('abort', () => {
      clearTimeout(t)
      reject(Object.assign(new Error('Aborted'), { name: 'AbortError' }))
    })
  })
}
