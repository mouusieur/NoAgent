import { motion } from 'motion/react'
import { Brain, Cpu, FolderTree, KeyRound, MessageSquare, Minus, Plus, Puzzle, Settings, Square, Trash2, X, Activity } from 'lucide-react'
import type { SessionSummary } from '@shared/types'
import { timeAgo } from '../lib/format'

export type View = 'chat' | 'workspace' | 'processes' | 'skills' | 'providers' | 'memory' | 'settings'

export const VIEWS: Array<{ id: View; label: string; icon: typeof Cpu }> = [
  { id: 'chat', label: 'Conversations', icon: MessageSquare },
  { id: 'workspace', label: 'Workspace', icon: FolderTree },
  { id: 'processes', label: 'Processus', icon: Activity },
  { id: 'skills', label: 'Skills', icon: Puzzle },
  { id: 'providers', label: 'Fournisseurs', icon: KeyRound },
  { id: 'memory', label: 'Mémoire', icon: Brain },
  { id: 'settings', label: 'Réglages', icon: Settings }
]

export function Mark({ size = 22 }: { size?: number }) {
  // Logo : trois pierres empilées (un cairn), en couleurs de l'app.
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden>
      <rect x="7" y="20" width="18" height="7" rx="3.5" fill="#FF5B2E" stroke="#111" strokeWidth="2" />
      <rect x="9.5" y="12" width="13" height="6.5" rx="3.25" fill="#FFD94D" stroke="#111" strokeWidth="2" />
      <rect x="11.5" y="4.5" width="9" height="6" rx="3" fill="#B9E37A" stroke="#111" strokeWidth="2" />
    </svg>
  )
}

export function Titlebar({ version }: { version: string }) {
  return (
    <div className="titlebar">
      <div className="brand">
        <Mark />
        <span>Cairn</span>
        <small>v{version} · codename NoAgent</small>
      </div>
      <div className="win-controls">
        <button className="win-btn" aria-label="Réduire" onClick={() => window.cairn.window.minimize()}>
          <Minus size={15} />
        </button>
        <button className="win-btn" aria-label="Agrandir" onClick={() => window.cairn.window.toggleMaximize()}>
          <Square size={12} />
        </button>
        <button className="win-btn close" aria-label="Fermer" onClick={() => window.cairn.window.close()}>
          <X size={16} />
        </button>
      </div>
    </div>
  )
}

interface SidebarProps {
  view: View
  onView: (v: View) => void
  sessions: SessionSummary[]
  activeId: string | null
  onSelect: (id: string) => void
  onNew: () => void
  onDelete: (id: string) => void
  runningProcesses: number
  providerLabel: string
}

export function Sidebar(p: SidebarProps) {
  return (
    <aside className="sidebar" aria-label="Navigation">
      <nav className="nav" aria-label="Sections">
        {VIEWS.map(({ id, label, icon: Icon }) => (
          <button key={id} className={`nav-item ${p.view === id ? 'active' : ''}`} onClick={() => p.onView(id)} aria-current={p.view === id ? 'page' : undefined}>
            <Icon size={17} strokeWidth={2.2} />
            {label}
            {id === 'processes' && p.runningProcesses > 0 && <span className="badge sky badge-count">{p.runningProcesses}</span>}
          </button>
        ))}
      </nav>
      <div className="section-title">
        <span>Historique</span>
        <button className="btn sm" onClick={p.onNew} aria-label="Nouvelle conversation">
          <Plus size={14} /> Nouvelle
        </button>
      </div>
      <div className="session-list">
        {p.sessions.length === 0 && <div className="hint" style={{ padding: '6px 8px' }}>Aucune conversation pour l’instant.</div>}
        {p.sessions.map((s, i) => (
          <motion.div
            key={s.id}
            className={`session-item ${p.activeId === s.id ? 'active' : ''}`}
            onClick={() => p.onSelect(s.id)}
            initial={{ opacity: 0, x: -8 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: Math.min(i * 0.02, 0.2) }}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => e.key === 'Enter' && p.onSelect(s.id)}
          >
            <div style={{ minWidth: 0 }}>
              <div className="title">{s.title}</div>
              <div className="meta">
                {timeAgo(s.updatedAt)} · {s.messageCount} msg
              </div>
            </div>
            <button
              className="del"
              aria-label={`Supprimer ${s.title}`}
              onClick={(e) => {
                e.stopPropagation()
                p.onDelete(s.id)
              }}
            >
              <Trash2 size={14} />
            </button>
          </motion.div>
        ))}
      </div>
      <div className="sidebar-foot">
        <div className="row" style={{ fontSize: 12 }}>
          <span className={`dot ${p.providerLabel.startsWith('Aucun') ? 'err' : 'on'}`} />
          <span className="mono" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {p.providerLabel}
          </span>
        </div>
      </div>
    </aside>
  )
}
