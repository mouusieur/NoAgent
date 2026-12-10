import { useEffect, useState } from 'react'
import { Download, Puzzle, Trash2, X } from 'lucide-react'
import type { SkillMeta } from '@shared/types'
import { Md } from '../components/Markdown'
import { Empty } from '../components/ui'

const SUGGESTED_REPOS = ['anthropics/skills', 'NousResearch/hermes-agent/skills', 'obra/superpowers']

export function SkillsView() {
  const [skills, setSkills] = useState<SkillMeta[]>([])
  const [repo, setRepo] = useState('')
  const [busy, setBusy] = useState(false)
  const [log, setLog] = useState<string | null>(null)
  const [viewing, setViewing] = useState<{ name: string; text: string } | null>(null)

  const load = () => void window.noagent.skills.list().then(setSkills)
  useEffect(load, [])

  const install = async (ref: string) => {
    if (!ref.trim()) return
    setBusy(true)
    setLog('Téléchargement depuis GitHub…')
    try {
      setLog(await window.noagent.skills.install(ref.trim()))
      load()
    } catch (e) {
      setLog(`Échec : ${(e as Error).message}`)
    } finally {
      setBusy(false)
    }
  }

  const view = async (s: SkillMeta) => setViewing({ name: s.name, text: await window.noagent.skills.view(s.name) })

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1>Skills</h1>
          <p>
            Des procédures réutilisables au format ouvert <span className="mono">SKILL.md</span>. L’agent ne charge le détail d’un skill que lorsqu’il en a besoin : beaucoup de
            skills, peu de contexte consommé.
          </p>
        </div>
      </div>

      <div className="card stack" style={{ marginBottom: 20 }}>
        <div className="label">Installer depuis GitHub</div>
        <div className="row">
          <input className="input" style={{ flex: 1, minWidth: 260 }} placeholder="owner/repo ou owner/repo/dossier — ex. anthropics/skills" value={repo} onChange={(e) => setRepo(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && void install(repo)} aria-label="Dépôt GitHub" />
          <button className="btn primary" disabled={busy || !repo.trim()} onClick={() => void install(repo)}>
            <Download size={16} /> Installer
          </button>
        </div>
        <div className="row" style={{ gap: 6 }}>
          <span className="hint">Suggestions :</span>
          {SUGGESTED_REPOS.map((r) => (
            <button key={r} className="chip" onClick={() => setRepo(r)}>
              {r}
            </button>
          ))}
        </div>
        {log && (
          <div className="notice info mono" style={{ whiteSpace: 'pre-wrap', fontSize: 12 }}>
            {log}
          </div>
        )}
      </div>

      {skills.length === 0 ? (
        <Empty icon={<Puzzle size={40} />} title="Aucun skill installé" />
      ) : (
        <div className="grid">
          {skills.map((s) => (
            <div key={s.name} className="card hover" style={{ display: 'grid', gap: 10, alignContent: 'start' }}>
              <div className="row" style={{ justifyContent: 'space-between' }}>
                <strong className="mono" style={{ fontSize: 14 }}>
                  {s.name}
                </strong>
                <span className={`badge ${s.source === 'bundled' ? 'lilac' : 'moss'}`}>{s.source === 'bundled' ? 'intégré' : 'utilisateur'}</span>
              </div>
              <div className="hint" style={{ color: 'var(--ink)', opacity: 0.85 }}>
                {s.description}
              </div>
              <div className="row" style={{ justifyContent: 'space-between' }}>
                <span className="hint">{s.files.length} fichier{s.files.length > 1 ? 's' : ''}</span>
                <div className="row" style={{ gap: 6 }}>
                  <button className="btn sm" onClick={() => void view(s)}>
                    Lire
                  </button>
                  {s.source === 'user' && (
                    <button
                      className="btn sm danger"
                      aria-label={`Supprimer ${s.name}`}
                      onClick={async () => {
                        if (!window.confirm(`Supprimer le skill « ${s.name} » ?`)) return
                        await window.noagent.skills.remove(s.name)
                        load()
                      }}
                    >
                      <Trash2 size={14} />
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {viewing && (
        <div className="overlay" role="dialog" aria-label={`Skill ${viewing.name}`} onMouseDown={(e) => e.target === e.currentTarget && setViewing(null)}>
          <div className="card modal stack enter" style={{ width: 'min(820px, 100%)', maxHeight: '86vh', overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
            <div className="row" style={{ justifyContent: 'space-between' }}>
              <strong className="mono">{viewing.name} / SKILL.md</strong>
              <button className="btn ghost icon" aria-label="Fermer" onClick={() => setViewing(null)}>
                <X size={18} />
              </button>
            </div>
            <div style={{ overflow: 'auto' }}>
              <Md>{viewing.text}</Md>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
