// Contrat IPC typé entre le renderer (window.cairn) et le processus principal.
import type {
  AgentEvent, AppSettings, ApprovalKind, FsEntry, ProcessInfo, ProviderDef, ProviderStatus,
  RunMode, SessionSummary, Session, SkillMeta
} from './types'

export interface AppInfo {
  version: string
  platform: string
  workspace: string
  dataDir: string
}

export interface CheckpointInfo {
  id: string
  originalPath: string
  createdAt: number
}

export interface CairnApi {
  app: { info(): Promise<AppInfo> }
  window: { minimize(): void; toggleMaximize(): void; close(): void }
  settings: {
    get(): Promise<AppSettings>
    update(patch: Partial<AppSettings>): Promise<AppSettings>
    setBraveKey(key: string | null): Promise<AppSettings>
  }
  providers: {
    catalog(): Promise<ProviderDef[]>
    list(): Promise<ProviderStatus[]>
    update(id: string, patch: { enabled?: boolean; model?: string; accountId?: string }): Promise<ProviderStatus[]>
    setKey(id: string, key: string | null): Promise<ProviderStatus[]>
    models(id: string): Promise<string[]>
    test(id: string): Promise<string>
  }
  sessions: {
    list(): Promise<SessionSummary[]>
    get(id: string): Promise<Session | undefined>
    create(mode: RunMode): Promise<Session>
    rename(id: string, title: string): Promise<void>
    delete(id: string): Promise<void>
    setWorkspace(id: string, workspace: string): Promise<Session | undefined>
  }
  agent: {
    send(sessionId: string, text: string, mode: RunMode): Promise<void>
    stop(sessionId: string): Promise<void>
    isRunning(sessionId: string): Promise<boolean>
    onEvent(cb: (event: AgentEvent) => void): () => void
  }
  approvals: {
    respond(id: string, approved: boolean, remember?: boolean, sessionId?: string, kind?: ApprovalKind): Promise<boolean>
  }
  workspace: {
    choose(): Promise<string | null>
    tree(dir: string): Promise<FsEntry[]>
    read(path: string): Promise<string>
    open(path: string): Promise<void>
  }
  processes: {
    list(): Promise<ProcessInfo[]>
    logs(id: string, tail?: number): Promise<string>
    stop(id: string): Promise<boolean>
    onChange(cb: (list: ProcessInfo[]) => void): () => void
  }
  skills: {
    list(): Promise<SkillMeta[]>
    view(name: string, file?: string): Promise<string>
    install(repo: string): Promise<string>
    remove(name: string): Promise<boolean>
  }
  memory: {
    get(): Promise<{ agent: string; user: string }>
    set(target: 'agent' | 'user', content: string): Promise<void>
  }
  checkpoints: {
    list(sessionId: string): Promise<CheckpointInfo[]>
    restore(sessionId: string, id: string): Promise<boolean>
  }
}

declare global {
  interface Window {
    cairn: CairnApi
  }
}
