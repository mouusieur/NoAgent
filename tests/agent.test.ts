// Test de bout en bout : la boucle agent appelle un outil réel (écriture de fichier) puis conclut.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { initPaths } from '../src/main/paths'
import { ProviderRouter, type ProviderEnvironment } from '../src/main/providers/router'
import { runAgentLoop } from '../src/main/agent/loop'
import { createRegistry } from '../src/main/tools'
import { Policy } from '../src/main/security/policy'
import type { ProviderDef, AgentEvent } from '../src/shared/types'

const userData = mkdtempSync(join(tmpdir(), 'cairn-agent-'))
initPaths({ resources: join(process.cwd(), 'resources'), userData })

const sse = (events: unknown[]) =>
  new Response(events.map((e) => `data: ${JSON.stringify(e)}\n\n`).join('') + 'data: [DONE]\n\n', {
    status: 200,
    headers: { 'content-type': 'text/event-stream' }
  })

test('boucle complète : outil write_file puis réponse finale', async () => {
  const workspace = mkdtempSync(join(tmpdir(), 'cairn-ws-'))
  const requests: any[] = []
  const realFetch = globalThis.fetch
  globalThis.fetch = (async (_url: any, init: any) => {
    const body = JSON.parse(init.body)
    requests.push(body)
    const isFirst = requests.length === 1
    if (isFirst) {
      return sse([
        { choices: [{ delta: { tool_calls: [{ index: 0, id: 'c1', function: { name: 'write_file', arguments: JSON.stringify({ path: 'hello.py', content: 'print("ok")\n' }) } }] } }] },
        { choices: [{ delta: {}, finish_reason: 'tool_calls' }] }
      ])
    }
    return sse([{ choices: [{ delta: { content: 'Fichier créé.' } }] }])
  }) as typeof fetch

  try {
    const defs: ProviderDef[] = [
      { id: 'p', name: 'P', baseUrl: 'https://p.test/v1', keyRequired: true, suggestedModels: [], note: '', tier: 'free', lastVerified: '2026' }
    ]
    const envi: ProviderEnvironment = {
      catalog: () => defs,
      settingsFor: () => ({ enabled: true, model: 'm' }),
      keyFor: () => 'k',
      usage: () => ({}),
      saveUsage: () => undefined
    }
    const registry = createRegistry()
    const events: AgentEvent[] = []
    const ctrl = new AbortController()
    const services: any = {
      trash: async () => undefined,
      processes: { start: async () => 'x', logs: () => '', stop: async () => false, list: () => '' },
      skills: { list: () => [], view: () => '', install: async () => '', create: () => '' },
      memory: { read: () => '', write: () => undefined },
      delegate: async () => '',
      webSearch: async () => []
    }
    const result = await runAgentLoop({
      sessionId: 's1',
      messages: [{ role: 'system', content: 'sys' }, { role: 'user', content: 'Crée hello.py' }],
      router: new ProviderRouter(envi),
      registry,
      ctx: {
        sessionId: 's1',
        workspace,
        signal: ctrl.signal,
        policy: new Policy(() => 'auto', () => undefined),
        emit: (e) => events.push(e),
        services,
        depth: 0
      },
      signal: ctrl.signal,
      maxIterations: 5,
      emit: (e) => events.push(e)
    })

    assert.equal(result.finalText, 'Fichier créé.')
    assert.equal(readFileSync(join(workspace, 'hello.py'), 'utf8'), 'print("ok")\n')
    assert.equal(result.toolLog.length, 1)
    assert.equal(result.toolLog[0].ok, true)
    assert.ok(events.some((e) => e.type === 'tool_start' && e.name === 'write_file'))
    assert.ok(events.some((e) => e.type === 'tool_end' && e.ok === true))
    // Le second appel modèle doit voir le résultat de l'outil.
    const second = requests[1].messages
    assert.ok(second.some((m: any) => m.role === 'tool' && m.tool_call_id === 'c1'))
    assert.ok(existsSync(join(workspace, 'hello.py')))
  } finally {
    globalThis.fetch = realFetch
  }
})

test('outil en échec : l’erreur est renvoyée au modèle, pas levée', async () => {
  const workspace = mkdtempSync(join(tmpdir(), 'cairn-ws-'))
  const registry = createRegistry()
  const ctrl = new AbortController()
  const res = await registry.execute('read_file', JSON.stringify({ path: 'absent.txt' }), {
    sessionId: 's',
    workspace,
    signal: ctrl.signal,
    policy: new Policy(() => 'auto', () => undefined),
    emit: () => undefined,
    services: {} as any,
    depth: 0
  })
  assert.equal(res.ok, false)
  assert.match(res.output, /introuvable/)
})
