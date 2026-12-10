import { useEffect, useState } from 'react'
import { Brain, Save } from 'lucide-react'

export function MemoryView() {
  const [agent, setAgent] = useState('')
  const [user, setUser] = useState('')
  const [saved, setSaved] = useState<string | null>(null)

  useEffect(() => {
    void window.noagent.memory.get().then((m) => {
      setAgent(m.agent)
      setUser(m.user)
    })
  }, [])

  const save = async (target: 'agent' | 'user', text: string) => {
    await window.noagent.memory.set(target, text)
    setSaved(target)
    setTimeout(() => setSaved(null), 1800)
  }

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1>Mémoire</h1>
          <p>
            Ce que l’agent retient d’une conversation à l’autre. <span className="mono">MEMORY.md</span> : conventions, faits du projet. <span className="mono">USER.md</span> : vos
            préférences. Bornée pour rester efficace.
          </p>
        </div>
      </div>
      <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(380px, 1fr))' }}>
        {(
          [
            { id: 'agent', title: 'Notes de l’agent (MEMORY.md)', value: agent, set: setAgent },
            { id: 'user', title: 'Profil utilisateur (USER.md)', value: user, set: setUser }
          ] as const
        ).map((m) => (
          <div key={m.id} className="card stack">
            <div className="row" style={{ justifyContent: 'space-between' }}>
              <div className="row">
                <Brain size={18} />
                <strong>{m.title}</strong>
              </div>
              <button className={`btn sm ${saved === m.id ? 'good' : 'primary'}`} onClick={() => void save(m.id, m.value)}>
                <Save size={14} /> {saved === m.id ? 'Enregistré' : 'Enregistrer'}
              </button>
            </div>
            <textarea className="textarea" style={{ minHeight: 280 }} value={m.value} onChange={(e) => m.set(e.target.value)} aria-label={m.title} />
          </div>
        ))}
      </div>
    </div>
  )
}
