import { useEffect, useRef } from 'react'
import { ArrowUp, FolderOpen, Square, Target, Zap } from 'lucide-react'
import type { RunMode } from '@shared/types'

interface Props {
  value: string
  onChange: (v: string) => void
  onSend: () => void
  onStop: () => void
  running: boolean
  mode: RunMode
  onMode: (m: RunMode) => void
  modelLabel: string
  onModelClick: () => void
  workspaceLabel: string
  onWorkspaceClick: () => void
  autofocusKey: string
}

export function Composer(p: Props) {
  const ref = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    const el = ref.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${Math.min(el.scrollHeight, 220)}px`
  }, [p.value])

  useEffect(() => {
    ref.current?.focus()
  }, [p.autofocusKey])

  const onKey = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault()
      if (!p.running && p.value.trim()) p.onSend()
    }
    if (e.key === 'Escape' && p.running) p.onStop()
  }

  return (
    <div className="composer">
      <div className="composer-box">
        <textarea
          ref={ref}
          className="composer-input"
          rows={1}
          aria-label="Message à l'agent"
          placeholder="Décrivez l'objectif : un site, une API, un script, une correction de bug…  (Entrée pour envoyer, Maj+Entrée pour une nouvelle ligne)"
          value={p.value}
          onChange={(e) => p.onChange(e.target.value)}
          onKeyDown={onKey}
        />
        <div className="composer-bar">
          <div className="seg" role="group" aria-label="Mode d'exécution">
            <button className={p.mode === 'mission' ? 'on' : ''} onClick={() => p.onMode('mission')} title="Planifie, exécute, puis fait relire chaque étape (boucle qualité)">
              <Target size={15} /> Mission
            </button>
            <button className={p.mode === 'direct' ? 'on' : ''} onClick={() => p.onMode('direct')} title="Une seule boucle agent, sans plan ni revue">
              <Zap size={15} /> Direct
            </button>
          </div>
          <button className="chip" onClick={p.onWorkspaceClick} title="Changer de dossier de travail">
            <FolderOpen size={14} /> {p.workspaceLabel}
          </button>
          <button className="chip" onClick={p.onModelClick} title="Choisir le fournisseur et le modèle">
            {p.modelLabel}
          </button>
          <span className="spacer" />
          {p.running ? (
            <button className="btn danger" onClick={p.onStop} aria-label="Arrêter l'agent (Échap)">
              <Square size={15} fill="currentColor" /> Arrêter
            </button>
          ) : (
            <button className="btn primary" onClick={p.onSend} disabled={!p.value.trim()} aria-label="Envoyer">
              Envoyer <ArrowUp size={16} />
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
