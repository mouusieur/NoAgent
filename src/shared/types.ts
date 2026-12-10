// Types partagés entre le processus principal, le preload et le renderer.

export type ApprovalMode = 'ask' | 'auto'
export type RunMode = 'direct' | 'mission'
export type Role = 'system' | 'user' | 'assistant' | 'tool'

export interface ToolCall {
  id: string
  type: 'function'
  function: { name: string; arguments: string }
}

export interface ChatMessage {
  id: string
  role: Role
  content: string
  tool_calls?: ToolCall[]
  tool_call_id?: string
  name?: string
  createdAt: number
  /** Métadonnées d'affichage (non envoyées au modèle). */
  meta?: { kind?: 'step' | 'review' | 'info' | 'error'; score?: number; stepIndex?: number; ok?: boolean }
}

export interface Session {
  id: string
  title: string
  createdAt: number
  updatedAt: number
  messages: ChatMessage[]
  mode: RunMode
  workspace: string
  plan?: PlanStep[]
}

export interface SessionSummary {
  id: string
  title: string
  updatedAt: number
  messageCount: number
}

export interface ProviderDef {
  id: string
  name: string
  baseUrl: string
  local?: boolean
  keyRequired: boolean
  /** Clé anonyme publique documentée (ex. LLM7 « unused »). */
  anonymousKey?: string
  keyUrl?: string
  /** Champ supplémentaire requis (ex. accountId Cloudflare). */
  requiresAccountId?: boolean
  rpm?: number
  rpd?: number
  /** Filtre appliqué à la découverte de modèles (ex. ":free" pour OpenRouter). */
  modelFilter?: string
  suggestedModels: string[]
  note: string
  tier: 'free' | 'trial' | 'local' | 'anonymous' | 'paid'
  lastVerified: string
}

export interface ProviderCatalog {
  version: string
  generatedAt: string
  providers: ProviderDef[]
}

export interface ProviderSettings {
  enabled: boolean
  model: string
  accountId?: string
  hasKey: boolean
}

export interface ProviderStatus extends ProviderSettings {
  id: string
  name: string
  cooldownUntil?: number
  lastError?: string
  requestsToday: number
  rpm?: number
  rpd?: number
}

export interface AppSettings {
  workspace: string
  approvalMode: ApprovalMode
  qualityThreshold: number
  maxIterations: number
  theme: 'light' | 'dark'
  providers: Record<string, ProviderSettings>
  searchProvider: 'none' | 'brave' | 'searxng'
  searchEndpoint?: string
  hasBraveKey: boolean
}

export interface SkillMeta {
  name: string
  description: string
  path: string
  source: 'bundled' | 'user'
  files: string[]
}

export interface ProcessInfo {
  id: string
  name: string
  command: string
  cwd: string
  pid?: number
  startedAt: number
  running: boolean
  exitCode?: number | null
  ports: number[]
}

export interface FsEntry {
  name: string
  path: string
  isDir: boolean
  size: number
}

/** Événements émis par l'agent vers l'interface. */
export type AgentEvent =
  | { type: 'session'; sessionId: string }
  | { type: 'text'; sessionId: string; delta: string }
  | { type: 'thinking'; sessionId: string; active: boolean }
  | { type: 'tool_start'; sessionId: string; callId: string; name: string; args: string }
  | { type: 'tool_end'; sessionId: string; callId: string; ok: boolean; output: string }
  | { type: 'provider'; sessionId: string; provider: string; model: string }
  | { type: 'plan'; sessionId: string; steps: PlanStep[] }
  | { type: 'step'; sessionId: string; index: number; status: PlanStep['status']; attempt: number; title: string }
  | { type: 'review'; sessionId: string; index: number; score: number; passed: boolean; feedback: string }
  | { type: 'approval'; sessionId: string; request: ApprovalRequest }
  | { type: 'message'; sessionId: string; message: ChatMessage }
  | { type: 'error'; sessionId: string; message: string }
  | { type: 'done'; sessionId: string; stopped: boolean }

export interface PlanStep {
  title: string
  acceptance: string
  status: 'pending' | 'running' | 'passed' | 'failed'
  score?: number
  attempts: number
}

export interface ApprovalRequest {
  id: string
  kind: 'shell' | 'write' | 'delete' | 'outside_workspace' | 'process' | 'skill_install'
  summary: string
  detail: string
}

export type ApprovalKind = ApprovalRequest['kind']

export const DEFAULT_SETTINGS: AppSettings = {
  workspace: '',
  approvalMode: 'ask',
  qualityThreshold: 9,
  maxIterations: 3,
  theme: 'light',
  providers: {},
  searchProvider: 'none',
  hasBraveKey: false
}
