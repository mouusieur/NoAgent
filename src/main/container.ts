// Composition du backend : fournisseurs, outils, skills, sessions, approbations, processus.
import { shell } from 'electron'
import { existsSync, mkdirSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import type { AgentEvent, AppSettings, FsEntry, ProcessInfo, ProviderDef, ProviderStatus, Session } from '@shared/types'
import { resourcePath, userPath } from './paths'
import { SettingsStore, loadCatalog } from './store/settings'
import { SessionStore } from './store/sessions'
import { ProviderRouter } from './providers/router'
import { listModels } from './providers/openai'
import { Policy } from './security/policy'
import { listCheckpoints, restoreCheckpoint, type Checkpoint } from './security/checkpoints'
import { ProcessManager } from './tools/process-manager'
import { createRegistry } from './tools'
import type { Services, ToolContext } from './tools/registry'
import { SkillsManager } from './skills/service'
import { MemoryStore } from './services/memory'
import { webSearch } from './services/search'
import { AgentRunner } from './agent/orchestrator'
import { runAgentLoop } from './agent/loop'
import { subagentPrompt, type PromptContext } from './agent/prompts'

export type EventSink = (event: AgentEvent) => void

export function createContainer(opts: { onAgentEvent: EventSink; onProcesses: (list: ProcessInfo[]) => void; defaultWorkspace: string }) {
  const settingsStore = new SettingsStore()
  const sessions = new SessionStore()
  const memory = new MemoryStore()
  const registry = createRegistry()
  const catalog: ProviderDef[] = loadCatalog()
  const processes = new ProcessManager(opts.onProcesses)
  const skills = new SkillsManager(
    () => [
      { dir: resourcePath('skills'), source: 'bundled' as const },
      { dir: userPath('skills'), source: 'user' as const }
    ],
    () => {
      const d = userPath('skills')
      mkdirSync(d, { recursive: true })
      return d
    }
  )

  const router = new ProviderRouter({
    catalog: () => catalog,
    settingsFor: (id) => settingsStore.providerSettings(id),
    keyFor: (id) => settingsStore.getKey(id),
    usage: () => settingsStore.getUsage(),
    saveUsage: (id, u) => settingsStore.saveUsage(id, u)
  })

  const policy = new Policy(
    () => settingsStore.get().approvalMode,
    (sessionId, request) => opts.onAgentEvent({ type: 'approval', sessionId, request })
  )

  const services: Services = {
    settings: () => settingsStore.get(),
    trash: async (absPath) => {
      await shell.trashItem(absPath)
    },
    processes: {
      start: async (sessionId, name, command, cwd) => {
        const info = processes.start({ name, command, cwd, sessionId })
        return `Processus lancé : id=${info.id} (${info.name}), pid=${info.pid ?? '?'}. Utiliser process_logs pour suivre la sortie.`
      },
      logs: (id, tail) => processes.logs(id, tail),
      stop: (id) => processes.stop(id),
      list: () => {
        const list = processes.list()
        if (list.length === 0) return 'Aucun processus.'
        return list
          .map((p) => `- ${p.id} ${p.name} [${p.running ? 'en cours' : `arrêté (${p.exitCode ?? '?'})`}]${p.ports.length ? ` ports: ${p.ports.join(', ')}` : ''}`)
          .join('\n')
      }
    },
    skills,
    memory: {
      read: (target) => memory.read(target),
      write: (target, content, mode) => memory.write(target, content, mode)
    },
    delegate: async (task, ctx: ToolContext) => {
      const pc: PromptContext = {
        workspace: ctx.workspace,
        platform: process.platform,
        memoryAgent: '',
        memoryUser: '',
        skillsIndex: '',
        projectContext: '',
        date: new Date().toISOString().slice(0, 10)
      }
      const res = await runAgentLoop({
        sessionId: ctx.sessionId,
        messages: [
          { role: 'system', content: subagentPrompt(pc) },
          { role: 'user', content: task }
        ],
        router,
        registry,
        ctx: { ...ctx, depth: ctx.depth + 1 },
        signal: ctx.signal,
        maxIterations: 15,
        quiet: true,
        subagent: true,
        emit: opts.onAgentEvent
      })
      return res.finalText || '(le sous-agent n’a pas produit de réponse)'
    },
    webSearch: async (query, limit) => {
      const s = settingsStore.get()
      return webSearch({ provider: s.searchProvider, endpoint: s.searchEndpoint, braveKey: settingsStore.getKey('brave'), query, limit })
    },
  }

  const runner = new AgentRunner({
    router,
    registry,
    policy,
    services,
    settings: () => settingsStore.get(),
    memory: () => memory.snapshot(),
    saveSession: (s) => sessions.save(s),
    emit: opts.onAgentEvent
  })

  return {
    settings: settingsStore,
    sessions,
    skills,
    processes,
    policy,
    runner,
    router,
    catalog,
    memory,
    defaultWorkspace: opts.defaultWorkspace,

    providers(): ProviderStatus[] {
      return router.status()
    },

    async listProviderModels(id: string): Promise<string[]> {
      const def = catalog.find((p) => p.id === id)
      if (!def) throw new Error('Fournisseur inconnu')
      const key = settingsStore.getKey(id) ?? def.anonymousKey
      const cfg = settingsStore.providerSettings(id)
      const baseUrl = def.requiresAccountId ? def.baseUrl.replace('{accountId}', encodeURIComponent(cfg?.accountId ?? '')) : def.baseUrl
      const all = await listModels(baseUrl, key)
      return def.modelFilter ? all.filter((m) => m.includes(def.modelFilter as string)) : all
    },

    async testProvider(id: string): Promise<string> {
      const def = catalog.find((p) => p.id === id)
      if (!def) throw new Error('Fournisseur inconnu')
      const cfg = settingsStore.providerSettings(id)
      if (!cfg?.model) throw new Error('Choisir un modèle avant de tester')
      const res = await router.chat({
        messages: [{ role: 'user', content: 'Réponds uniquement par le mot OK.' }],
        preferred: id
      })
      return `${res.provider.def.name} · ${res.provider.model} → « ${res.content.trim().slice(0, 60)} »`
    },

    /** Session : messages prêts pour l'affichage (tool messages inclus). */
    sessionFor(id: string): Session | undefined {
      return sessions.get(id)
    },

    listTree(dir: string): FsEntry[] {
      if (!dir || !existsSync(dir)) return []
      const skip = new Set(['node_modules', '.git', '__pycache__'])
      return readdirSync(dir, { withFileTypes: true })
        .filter((e) => !skip.has(e.name))
        .slice(0, 800)
        .map((e) => {
          const p = join(dir, e.name)
          let size = 0
          try {
            size = e.isDirectory() ? 0 : statSync(p).size
          } catch {
            /* ignore */
          }
          return { name: e.name, path: p, isDir: e.isDirectory(), size }
        })
        .sort((a, b) => Number(b.isDir) - Number(a.isDir) || a.name.localeCompare(b.name))
    },

    checkpoints(sessionId: string): Checkpoint[] {
      return listCheckpoints(sessionId)
    },

    restore(sessionId: string, id: string): Checkpoint | undefined {
      return restoreCheckpoint(sessionId, id)
    },

    settingsPatch(patch: Partial<AppSettings>): AppSettings {
      return settingsStore.patch(patch)
    }
  }
}

export type Container = ReturnType<typeof createContainer>
