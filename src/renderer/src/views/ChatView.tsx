import { useEffect, useMemo, useRef } from 'react'
import { motion } from 'motion/react'
import { KeyRound, Sparkles } from 'lucide-react'
import type { ChatMessage, RunMode, Session } from '@shared/types'
import { MessageView, PlanBar, StreamingBubble, Thinking, type ToolState } from '../components/Messages'
import { Composer } from '../components/Composer'
import { Mark } from '../components/Shell'

const SUGGESTIONS = [
  { t: 'Analyser ce dossier', d: 'Explore le workspace, résume l’architecture et repère les risques.' },
  { t: 'Créer un site vitrine', d: 'Un site statique propre avec Vite, testé et prêt à déployer.' },
  { t: 'Lancer et vérifier le serveur', d: 'Démarre le projet en arrière-plan et contrôle qu’il répond.' },
  { t: 'Corriger les tests', d: 'Lit les échecs, corrige le code, relance jusqu’au vert.' }
]

interface Props {
  session: Session | null
  streaming: string
  thinking: boolean
  running: boolean
  liveTools: Map<string, ToolState>
  draft: string
  onDraft: (v: string) => void
  mode: RunMode
  onMode: (m: RunMode) => void
  onSend: () => void
  onSuggest: (t: string) => void
  onStop: () => void
  workspaceLabel: string
  onWorkspace: () => void
  modelLabel: string
  onModel: () => void
  onGoProviders: () => void
}

export function ChatView(p: Props) {
  const threadRef = useRef<HTMLDivElement>(null)
  const messages = useMemo(() => (p.session?.messages ?? []).filter((m) => m.role !== 'system'), [p.session])
  const toolMessages = useMemo(() => {
    const map = new Map<string, ChatMessage>()
    for (const m of messages) if (m.role === 'tool' && m.tool_call_id) map.set(m.tool_call_id, m)
    return map
  }, [messages])

  // Défilement automatique pendant le streaming, sauf si l'utilisateur a remonté.
  useEffect(() => {
    const el = threadRef.current
    if (!el) return
    const nearBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 160
    if (nearBottom) el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' })
  }, [messages.length, p.streaming, p.thinking, p.liveTools.size])

  const empty = messages.length === 0

  return (
    <div className="chat">
      <div className="chat-head">
        <span className="chat-title">{p.session?.title ?? 'Nouvelle conversation'}</span>
        {p.running && <span className="badge sun">agent actif</span>}
        <span className="spacer" />
        <span className="badge">{p.mode === 'mission' ? 'Mission · plan + revue /10' : 'Direct'}</span>
      </div>

      <div className="thread" ref={threadRef} aria-live="polite">
        <div className="thread-inner">
          {empty && !p.running && (
            <motion.div className="hero" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35 }}>
              <div className="card flat" style={{ padding: 12, borderRadius: 22, border: 'var(--bw) solid var(--line)', background: 'var(--surface)', boxShadow: 'var(--hard)' }}>
                <Mark size={44} />
              </div>
              <h2>Que construit-on aujourd’hui ?</h2>
              <p>
                NoAgent planifie, écrit du code dans n’importe quel langage, lance vos serveurs et vérifie chaque étape avant de la valider. Les modèles viennent des
                meilleurs fournisseurs gratuits ; les modèles locaux (Ollama) n’ont aucune limite.
              </p>
              <div className="row" style={{ justifyContent: 'center' }}>
                <span className={`badge ${p.modelLabel.startsWith('Aucun') ? 'ember' : 'moss'}`}>{p.modelLabel}</span>
                {p.modelLabel.startsWith('Aucun') && (
                  <button className="btn sm" onClick={p.onGoProviders}>
                    <KeyRound size={14} /> Configurer un fournisseur
                  </button>
                )}
              </div>
              <div className="suggestions">
                {SUGGESTIONS.map((s, i) => (
                  <motion.button
                    key={s.t}
                    className="card hover suggestion"
                    onClick={() => p.onSuggest(s.t)}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.1 + i * 0.06 }}
                  >
                    <b>
                      <Sparkles size={14} style={{ verticalAlign: '-2px', marginRight: 6 }} />
                      {s.t}
                    </b>
                    <span>{s.d}</span>
                  </motion.button>
                ))}
              </div>
            </motion.div>
          )}

          {p.session?.plan && p.session.plan.length > 0 && <PlanBar steps={p.session.plan} />}

          {messages.map((m) => (
            <MessageView key={m.id} message={m} toolMessages={toolMessages} liveTools={p.liveTools} />
          ))}

          {p.running && p.streaming && <StreamingBubble text={p.streaming} />}
          {p.running && p.thinking && !p.streaming && (
            <div className="msg assistant enter">
              <div className="bubble" style={{ width: 'fit-content', padding: '8px 14px' }}>
                <Thinking />
              </div>
            </div>
          )}
        </div>
      </div>

      <Composer
        value={p.draft}
        onChange={p.onDraft}
        onSend={p.onSend}
        onStop={p.onStop}
        running={p.running}
        mode={p.mode}
        onMode={p.onMode}
        modelLabel={p.modelLabel}
        onModelClick={p.onModel}
        workspaceLabel={p.workspaceLabel}
        onWorkspaceClick={p.onWorkspace}
        autofocusKey={p.session?.id ?? 'new'}
      />
    </div>
  )
}
