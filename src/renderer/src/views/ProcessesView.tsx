import { useEffect, useState } from 'react'
import { Activity, Square } from 'lucide-react'
import type { ProcessInfo } from '@shared/types'
import { Empty } from '../components/ui'
import { timeAgo } from '../lib/format'

export function ProcessesView({ processes }: { processes: ProcessInfo[] }) {
  const [selected, setSelected] = useState<string | null>(null)
  const [logs, setLogs] = useState('')
  const current = processes.find((p) => p.id === selected) ?? processes[0]

  useEffect(() => {
    if (!current) return
    let alive = true
    const load = async () => {
      const text = await window.noagent.processes.logs(current.id, 400).catch((e: Error) => `(${e.message})`)
      if (alive) setLogs(text)
    }
    void load()
    const t = setInterval(load, 1500)
    return () => {
      alive = false
      clearInterval(t)
    }
  }, [current?.id])

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1>Processus</h1>
          <p>Serveurs de développement, watchers et scripts longs lancés par l’agent. Les ports détectés sont cliquables.</p>
        </div>
      </div>

      {processes.length === 0 ? (
        <Empty icon={<Activity size={40} />} title="Aucun processus en arrière-plan">
          <span className="hint">Demandez à l’agent de lancer un serveur : il l’ajoutera ici.</span>
        </Empty>
      ) : (
        <div className="split">
          <div className="stack">
            {processes.map((p) => (
              <div
                key={p.id}
                className="card hover"
                role="button"
                tabIndex={0}
                aria-pressed={current?.id === p.id}
                style={{ textAlign: 'left', cursor: 'pointer', background: current?.id === p.id ? 'var(--sun)' : undefined, color: current?.id === p.id ? '#111' : undefined }}
                onClick={() => setSelected(p.id)}
                onKeyDown={(e) => e.key === 'Enter' && setSelected(p.id)}
              >
                <div className="row" style={{ justifyContent: 'space-between' }}>
                  <strong>{p.name}</strong>
                  <span className={`dot ${p.running ? 'busy' : p.exitCode === 0 ? 'on' : 'err'}`} aria-label={p.running ? 'en cours' : 'arrêté'} />
                </div>
                <div className="mono hint" style={{ color: 'inherit', opacity: 0.8, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {p.command}
                </div>
                <div className="row" style={{ marginTop: 8, gap: 6 }}>
                  <span className="badge">{p.running ? 'en cours' : `arrêté · ${p.exitCode ?? '?'}`}</span>
                  <span className="badge">{timeAgo(p.startedAt)}</span>
                  {p.ports.map((port) => (
                    <a key={port} className="badge sky" href={`http://localhost:${port}`} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()}>
                      :{port}
                    </a>
                  ))}
                </div>
                {p.running && (
                  <div style={{ marginTop: 10 }}>
                    <span
                      className="btn sm danger"
                      role="button"
                      tabIndex={0}
                      onClick={(e) => {
                        e.stopPropagation()
                        void window.noagent.processes.stop(p.id)
                      }}
                    >
                      <Square size={12} fill="currentColor" /> Arrêter
                    </span>
                  </div>
                )}
              </div>
            ))}
          </div>
          <div>
            <div className="logs" aria-label="Sortie du processus">
              {logs || '(en attente de sortie)'}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
