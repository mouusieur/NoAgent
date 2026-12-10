import { test } from 'node:test'
import assert from 'node:assert/strict'
import { chatCompletion, readSSE } from '../src/main/providers/openai'
import { ProviderRouter, type ProviderEnvironment } from '../src/main/providers/router'
import type { ProviderDef } from '../src/shared/types'

const sse = (events: unknown[]) => {
  const body = events.map((e) => `data: ${JSON.stringify(e)}\n\n`).join('') + 'data: [DONE]\n\n'
  return new Response(body, { status: 200, headers: { 'content-type': 'text/event-stream' } })
}

const realFetch = globalThis.fetch
function mockFetch(handler: (url: string, init: RequestInit) => Response | Promise<Response>) {
  globalThis.fetch = (async (input: any, init: any) => handler(String(input), init ?? {})) as typeof fetch
}
test.after(() => {
  globalThis.fetch = realFetch
})

test('readSSE découpe les événements, y compris ceux coupés entre deux chunks', async () => {
  const enc = new TextEncoder()
  const stream = new ReadableStream<Uint8Array>({
    start(c) {
      c.enqueue(enc.encode('data: {"a":1}\n\nda'))
      c.enqueue(enc.encode('ta: {"b":2}\n\n'))
      c.close()
    }
  })
  const out: string[] = []
  for await (const d of readSSE(stream)) out.push(d)
  assert.deepEqual(out, ['{"a":1}', '{"b":2}'])
})

test('chatCompletion : texte streamé et appels d’outils reconstitués par index', async () => {
  mockFetch(() =>
    sse([
      { choices: [{ delta: { content: 'Bonjour ' } }] },
      { choices: [{ delta: { content: 'monde' } }] },
      { choices: [{ delta: { tool_calls: [{ index: 0, id: 'call_1', function: { name: 'read_file', arguments: '{"pa' } }] } }] },
      { choices: [{ delta: { tool_calls: [{ index: 0, function: { arguments: 'th":"a.txt"}' } }] } }] },
      { choices: [{ delta: {}, finish_reason: 'tool_calls' }] }
    ])
  )
  const deltas: string[] = []
  const res = await chatCompletion({ baseUrl: 'https://x.test/v1', model: 'm', messages: [{ role: 'user', content: 'hi' }], onDelta: (d) => deltas.push(d) })
  assert.equal(res.content, 'Bonjour monde')
  assert.deepEqual(deltas, ['Bonjour ', 'monde'])
  assert.equal(res.toolCalls.length, 1)
  assert.equal(res.toolCalls[0].function.name, 'read_file')
  assert.equal(res.toolCalls[0].function.arguments, '{"path":"a.txt"}')
  assert.equal(res.finishReason, 'tool_calls')
})

test('chatCompletion : une erreur HTTP 429 expose Retry-After', async () => {
  mockFetch(() => new Response('slow down', { status: 429, headers: { 'retry-after': '7' } }))
  await assert.rejects(
    chatCompletion({ baseUrl: 'https://x.test/v1', model: 'm', messages: [] }),
    (err: any) => err.kind === 'rate_limit' && err.retryAfterMs === 7000
  )
})

function env(defs: ProviderDef[], keys: Record<string, string>, settings: Record<string, any>): ProviderEnvironment {
  return {
    catalog: () => defs,
    settingsFor: (id) => settings[id],
    keyFor: (id) => keys[id],
    usage: () => ({}),
    saveUsage: () => undefined
  }
}

const base = { name: 'X', keyRequired: true, suggestedModels: [], note: '', tier: 'free' as const, lastVerified: '2026' }

test('router : bascule sur le fournisseur suivant après un 429 et le met en pause', async () => {
  const defs: ProviderDef[] = [
    { ...base, id: 'a', baseUrl: 'https://a.test/v1' },
    { ...base, id: 'b', baseUrl: 'https://b.test/v1' }
  ]
  const calls: string[] = []
  mockFetch((url) => {
    calls.push(url)
    if (url.startsWith('https://a.test')) return new Response('rate', { status: 429, headers: { 'retry-after': '30' } })
    return sse([{ choices: [{ delta: { content: 'depuis B' } }] }])
  })
  const router = new ProviderRouter(
    env(defs, { a: 'ka', b: 'kb' }, { a: { enabled: true, model: 'ma', hasKey: true }, b: { enabled: true, model: 'mb', hasKey: true } })
  )
  const fallbacks: string[] = []
  const res = await router.chat({ messages: [{ role: 'user', content: 'x' }], onFallback: (p, r) => fallbacks.push(`${p.def.id}:${r}`) })
  assert.equal(res.content, 'depuis B')
  assert.equal(res.provider.def.id, 'b')
  assert.deepEqual(fallbacks, ['a:limite de débit (429)'])
  // Deuxième appel : A est en pause, on ne le rappelle pas.
  await router.chat({ messages: [{ role: 'user', content: 'y' }], onFallback: (p, r) => fallbacks.push(`${p.def.id}:${r}`) })
  assert.equal(calls.filter((u) => u.startsWith('https://a.test')).length, 1)
  const status = router.status().find((s) => s.id === 'a')
  assert.ok(status?.cooldownUntil && status.cooldownUntil > Date.now())
})

test('router : un fournisseur sans clé ou désactivé est ignoré ; local passe en premier', () => {
  const defs: ProviderDef[] = [
    { ...base, id: 'cloud', baseUrl: 'https://c.test/v1' },
    { ...base, id: 'off', baseUrl: 'https://o.test/v1' },
    { ...base, id: 'ollama', baseUrl: 'http://localhost:11434/v1', local: true, keyRequired: false }
  ]
  const router = new ProviderRouter(
    env(
      defs,
      { cloud: 'k' },
      {
        cloud: { enabled: true, model: 'm' },
        off: { enabled: false, model: 'm' },
        ollama: { enabled: true, model: 'llama' }
      }
    )
  )
  const c = router.candidates().map((p) => p.def.id)
  assert.deepEqual(c, ['ollama', 'cloud'])
})

test('router : erreur 400 remontée sans essayer les autres (payload invalide)', async () => {
  const defs: ProviderDef[] = [
    { ...base, id: 'a', baseUrl: 'https://a.test/v1' },
    { ...base, id: 'b', baseUrl: 'https://b.test/v1' }
  ]
  let hits = 0
  mockFetch(() => {
    hits++
    return new Response('bad request', { status: 400 })
  })
  const router = new ProviderRouter(env(defs, { a: 'k', b: 'k' }, { a: { enabled: true, model: 'm' }, b: { enabled: true, model: 'm' } }))
  await assert.rejects(router.chat({ messages: [{ role: 'user', content: 'x' }] }), /HTTP 400/)
  assert.equal(hits, 1)
})
