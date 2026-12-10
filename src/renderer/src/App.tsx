import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
const randomUUID = () => crypto.randomUUID()
import type { AgentEvent, AppSettings, ApprovalRequest, ChatMessage, ProcessInfo, ProviderDef, ProviderStatus, RunMode, Session, SessionSummary } from '@shared/types'
import type { AppInfo } from '@shared/api'
import { Titlebar, Sidebar, type View } from './components/Shell'
import { Splash } from './components/Splash'
import { ApprovalModal } from './components/ApprovalModal'
import { CommandPalette, type PaletteAction } from './components/CommandPalette'
import { Toast } from './components/ui'
import type { ToolState } from './components/Messages'
import { ChatView } from './views/ChatView'
import { WorkspaceView } from './views/WorkspaceView'
import { ProcessesView } from './views/ProcessesView'
import { SkillsView } from './views/SkillsView'
import { ProvidersView } from './views/ProvidersView'
import { MemoryView } from './views/MemoryView'
import { SettingsView } from './views/SettingsView'

interface Pending {
  sessionId: string
  request: ApprovalRequest
}

export function App() {
  const [splash, setSplash] = useState(true)
  const [view, setView] = useState<View>('chat')
  const [info, setInfo] = useState<AppInfo | null>(null)
  const [settings, setSettings] = useState<AppSettings | null>(null)
  const [catalog, setCatalog] = useState<ProviderDef[]>([])
  const [providers, setProviders] = useState<ProviderStatus[]>([])
  const [sessions, setSessions] = useState<SessionSummary[]>([])
  const [session, setSession] = useState<Session | null>(null)
  const [mode, setMode] = useState<RunMode>('mission')
  const [draft, setDraft] = useState('')
  const [streaming, setStreaming] = useState('')
  const [thinking, setThinking] = useState(false)
  const [running, setRunning] = useState(false)
  const [liveTools, setLiveTools] = useState<Map<string, ToolState>>(new Map())
  const [approvals, setApprovals] = useState<Pending[]>([])
  const [toast, setToast] = useState<string | null>(null)
  const [paletteOpen, setPaletteOpen] = useState(false)
  const [processes, setProcesses] = useState<ProcessInfo[]>([])
  const [lastProvider, setLastProvider] = useState<string | null>(null)
  const activeRef = useRef<string | null>(null)

  activeRef.current = session?.id ?? null

  const loadSessions = useCallback(async () => setSessions(await window.cairn.sessions.list()), [])
  const loadSettings = useCallback(async () => setSettings(await window.cairn.settings.get()), [])
  const loadProviders = useCallback(async () => setProviders(await window.cairn.providers.list()), [])

  // Démarrage : réglages, catalogue, historique, processus.
  useEffect(() => {
    void window.cairn.app.info().then(setInfo)
    void loadSettings()
    void window.cairn.providers.catalog().then(setCatalog)
    void loadProviders()
    void loadSessions()
    void window.cairn.processes.list().then(setProcesses)
    const timer = setTimeout(() => setSplash(false), 2600)
    return () => clearTimeout(timer)
  }, [loadSettings, loadProviders, loadSessions])

  useEffect(() => {
    if (settings) document.documentElement.dataset.theme = settings.theme
  }, [settings?.theme])

  // Flux d'événements de l'agent.
  useEffect(() => {
    const off = window.cairn.agent.onEvent((e: AgentEvent) => {
      if (e.type === 'approval') {
        setApprovals((q) => [...q, { sessionId: e.sessionId, request: e.request }])
        return
      }
      if (e.sessionId !== activeRef.current) {
        if (e.type === 'done') void loadSessions()
        return
      }
      switch (e.type) {
        case 'text':
          setStreaming((s) => s + e.delta)
          break
        case 'thinking':
          setThinking(e.active)
          break
        case 'tool_start':
          setLiveTools((m) => new Map(m).set(e.callId, { callId: e.callId, name: e.name, args: e.args, status: 'running' }))
          break
        case 'tool_end':
          setLiveTools((m) => {
            const n = new Map(m)
            const prev = n.get(e.callId)
            n.set(e.callId, { callId: e.callId, name: prev?.name ?? '', args: prev?.args ?? '', status: e.ok ? 'ok' : 'fail', output: e.output })
            return n
          })
          break
        case 'message':
          setSession((s) => (s ? upsertMessage(s, e.message) : s))
          if (e.message.role === 'assistant') setStreaming('')
          break
        case 'plan':
          setSession((s) => (s ? { ...s, plan: e.steps } : s))
          break
        case 'step':
          setSession((s) =>
            s?.plan
              ? { ...s, plan: s.plan.map((st, i) => (i === e.index ? { ...st, status: e.status, attempts: e.attempt } : st)) }
              : s
          )
          break
        case 'review':
          setSession((s) => (s?.plan ? { ...s, plan: s.plan.map((st, i) => (i === e.index ? { ...st, score: e.score } : st)) } : s))
          break
        case 'provider':
          setLastProvider(`${e.provider} · ${e.model}`)
          break
        case 'error':
          setToast(e.message)
          break
        case 'done':
          setRunning(false)
          setThinking(false)
          setStreaming('')
          setLiveTools(new Map())
          void reloadSession(e.sessionId)
          void loadSessions()
          void loadProviders()
          break
      }
    })
    const offProc = window.cairn.processes.onChange(setProcesses)
    return () => {
      off()
      offProc()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loadSessions, loadProviders])

  const reloadSession = async (id: string) => {
    const fresh = await window.cairn.sessions.get(id)
    if (fresh && activeRef.current === id) {
      setSession(fresh)
      setMode(fresh.mode)
    }
  }

  const openSession = async (id: string) => {
    const s = await window.cairn.sessions.get(id)
    if (!s) return
    setSession(s)
    setMode(s.mode)
    setStreaming('')
    setLiveTools(new Map())
    setRunning(await window.cairn.agent.isRunning(id))
    setView('chat')
  }

  const newSession = async () => {
    const s = await window.cairn.sessions.create(mode)
    setSession(s)
    setStreaming('')
    setLiveTools(new Map())
    setDraft('')
    setView('chat')
    void loadSessions()
  }

  const usable = useMemo(() => {
    return providers.filter((p) => {
      const def = catalog.find((c) => c.id === p.id)
      return p.enabled && p.model && (!def?.keyRequired || p.hasKey || def?.anonymousKey) && (!def?.requiresAccountId || p.accountId)
    })
  }, [providers, catalog])

  const providerLabel = lastProvider ?? (usable[0] ? `${usable[0].name} · ${usable[0].model}` : 'Aucun fournisseur configuré')

  const send = async (text?: string) => {
    const value = (text ?? draft).trim()
    if (!value || running) return
    if (usable.length === 0) {
      setToast('Activez au moins un fournisseur (ex. Groq ou Ollama) dans l’onglet Fournisseurs.')
      setView('providers')
      return
    }
    let s = session
    if (!s) {
      s = await window.cairn.sessions.create(mode)
      setSession(s)
    }
    const optimistic: ChatMessage = { id: randomUUID(), role: 'user', content: value, createdAt: Date.now() }
    setSession({ ...s, messages: [...s.messages, optimistic] })
    setDraft('')
    setRunning(true)
    setStreaming('')
    setLiveTools(new Map())
    setView('chat')
    try {
      await window.cairn.agent.send(s.id, value, mode)
    } catch (err) {
      setRunning(false)
      setToast((err as Error).message)
    }
  }

  const stop = () => {
    if (session) void window.cairn.agent.stop(session.id)
  }

  const answer = async (approved: boolean, remember: boolean) => {
    const current = approvals[0]
    if (!current) return
    setApprovals((q) => q.slice(1))
    await window.cairn.approvals.respond(current.request.id, approved, remember, current.sessionId, current.request.kind)
  }

  const chooseWorkspace = async () => {
    const dir = await window.cairn.workspace.choose()
    if (!dir) return
    await loadSettings()
    if (session) {
      const updated = await window.cairn.sessions.setWorkspace(session.id, dir)
      if (updated) setSession(updated)
    }
    setToast(`Dossier de travail : ${dir}`)
  }

  const removeSession = async (id: string) => {
    if (!window.confirm('Supprimer cette conversation ? Les points de contrôle restent sur le disque.')) return
    await window.cairn.sessions.delete(id)
    if (session?.id === id) {
      setSession(null)
      setStreaming('')
    }
    void loadSessions()
  }

  const toggleTheme = async () => {
    if (!settings) return
    const next = settings.theme === 'dark' ? 'light' : 'dark'
    setSettings(await window.cairn.settings.update({ theme: next }))
  }

  const actions: PaletteAction[] = [
    { id: 'new', label: 'Nouvelle conversation', hint: 'Ctrl+N', run: () => void newSession() },
    { id: 'chat', label: 'Aller aux conversations', run: () => setView('chat') },
    { id: 'ws', label: 'Ouvrir le workspace', run: () => setView('workspace') },
    { id: 'proc', label: 'Voir les processus', run: () => setView('processes') },
    { id: 'skills', label: 'Catalogue de skills', run: () => setView('skills') },
    { id: 'prov', label: 'Fournisseurs et clés', run: () => setView('providers') },
    { id: 'mem', label: 'Mémoire de l’agent', run: () => setView('memory') },
    { id: 'set', label: 'Réglages', hint: 'Ctrl+,', run: () => setView('settings') },
    { id: 'theme', label: settings?.theme === 'dark' ? 'Passer en thème clair' : 'Passer en thème sombre', run: () => void toggleTheme() },
    { id: 'folder', label: 'Changer de dossier de travail', run: () => void chooseWorkspace() },
    { id: 'stop', label: 'Arrêter l’agent', hint: 'Échap', run: () => stop() }
  ]

  // Raccourcis globaux.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey
      if (mod && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setPaletteOpen((o) => !o)
      } else if (mod && e.key.toLowerCase() === 'n') {
        e.preventDefault()
        void newSession()
      } else if (mod && e.key === ',') {
        e.preventDefault()
        setView('settings')
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, session])

  const workspace = settings?.workspace || info?.workspace || ''
  const runningProcesses = processes.filter((p) => p.running).length

  return (
    <>
      <AnimatePresence>{splash && <Splash key="splash" onDone={() => setSplash(false)} />}</AnimatePresence>

      <Titlebar version={info?.version ?? '0.1.0'} />
      <div className="shell">
        <Sidebar
          view={view}
          onView={setView}
          sessions={sessions}
          activeId={session?.id ?? null}
          onSelect={openSession}
          onNew={() => void newSession()}
          onDelete={(id) => void removeSession(id)}
          runningProcesses={runningProcesses}
          providerLabel={providerLabel}
        />
        <main className="main" id="main">
          <AnimatePresence mode="wait">
            <motion.div
              key={view}
              style={{ height: '100%', minHeight: 0 }}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.18, ease: [0.2, 0.8, 0.2, 1] }}
            >
              {view === 'chat' && (
                <ChatView
                  session={session}
                  streaming={streaming}
                  thinking={thinking}
                  running={running}
                  liveTools={liveTools}
                  draft={draft}
                  onDraft={setDraft}
                  mode={mode}
                  onMode={setMode}
                  onSend={() => void send()}
                  onSuggest={(t) => void send(t)}
                  onStop={stop}
                  workspaceLabel={workspace ? workspace.split(/[\\/]/).filter(Boolean).pop() ?? workspace : 'Choisir un dossier'}
                  onWorkspace={() => void chooseWorkspace()}
                  modelLabel={providerLabel}
                  onModel={() => setView('providers')}
                  onGoProviders={() => setView('providers')}
                />
              )}
              {view === 'workspace' && <WorkspaceView workspace={workspace} sessionId={session?.id ?? null} onChoose={() => void chooseWorkspace()} onRestored={() => session && void reloadSession(session.id)} />}
              {view === 'processes' && <ProcessesView processes={processes} />}
              {view === 'skills' && <SkillsView />}
              {view === 'providers' && (
                <ProvidersView catalog={catalog} providers={providers} onChange={setProviders} onToast={setToast} />
              )}
              {view === 'memory' && <MemoryView />}
              {view === 'settings' && settings && (
                <SettingsView settings={settings} info={info} onChange={setSettings} onToast={setToast} onToggleTheme={() => void toggleTheme()} />
              )}
            </motion.div>
          </AnimatePresence>
        </main>
      </div>

      <ApprovalModal request={approvals[0]?.request} remaining={approvals.length} onAnswer={(a, r) => void answer(a, r)} />
      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} actions={actions} />
      <Toast message={toast} onDone={() => setToast(null)} />
    </>
  )
}

function upsertMessage(s: Session, m: ChatMessage): Session {
  const idx = s.messages.findIndex((x) => x.id === m.id)
  if (idx >= 0) {
    const messages = s.messages.slice()
    messages[idx] = m
    return { ...s, messages }
  }
  return { ...s, messages: [...s.messages, m] }
}
