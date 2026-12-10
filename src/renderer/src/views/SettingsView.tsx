import { useState } from 'react'
import { FolderOpen, Moon, Search, ShieldAlert, Sun } from 'lucide-react'
import type { AppSettings } from '@shared/types'
import type { AppInfo } from '@shared/api'

interface Props {
  settings: AppSettings
  info: AppInfo | null
  onChange: (s: AppSettings) => void
  onToast: (m: string) => void
  onToggleTheme: () => void
}

export function SettingsView({ settings, info, onChange, onToast, onToggleTheme }: Props) {
  const [endpoint, setEndpoint] = useState(settings.searchEndpoint ?? '')

  const update = async (patch: Partial<AppSettings>) => onChange(await window.noagent.settings.update(patch))

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1>Réglages</h1>
          <p>Sécurité, boucle qualité, recherche web et apparence.</p>
        </div>
      </div>

      <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))' }}>
        <section className="card stack" aria-labelledby="s-ws">
          <div className="row">
            <FolderOpen size={18} />
            <strong id="s-ws">Dossier de travail</strong>
          </div>
          <p className="hint mono" style={{ wordBreak: 'break-all', color: 'var(--ink)' }}>
            {settings.workspace || info?.workspace || '(par défaut : Documents/NoAgent)'}
          </p>
          <div className="row">
            <button
              className="btn info"
              onClick={async () => {
                const dir = await window.noagent.workspace.choose()
                if (dir) onChange(await window.noagent.settings.get())
              }}
            >
              Choisir un dossier
            </button>
          </div>
        </section>

        <section className="card stack" aria-labelledby="s-appr">
          <div className="row">
            <ShieldAlert size={18} />
            <strong id="s-appr">Approbations</strong>
          </div>
          <div className="seg" role="radiogroup" aria-label="Mode d'approbation">
            <button role="radio" aria-checked={settings.approvalMode === 'ask'} className={settings.approvalMode === 'ask' ? 'on' : ''} onClick={() => update({ approvalMode: 'ask' })}>
              Demander (recommandé)
            </button>
            <button role="radio" aria-checked={settings.approvalMode === 'auto'} className={settings.approvalMode === 'auto' ? 'on' : ''} onClick={() => update({ approvalMode: 'auto' })}>
              Autonome
            </button>
          </div>
          <p className="hint">
            En mode « Demander », NoAgent confirme les commandes non lecture seule, les suppressions, les écritures hors du workspace et les processus. En mode « Autonome »,
            l’agent agit sans demander : à utiliser en connaissance de cause.
          </p>
          {settings.approvalMode === 'auto' && <div className="notice error">Mode autonome actif : l’agent exécute toutes ses actions sans confirmation.</div>}
        </section>

        <section className="card stack" aria-labelledby="s-q">
          <div className="row">
            <strong id="s-q">Boucle qualité</strong>
          </div>
          <div className="field">
            <label htmlFor="thr">Seuil de validation : {settings.qualityThreshold}/10</label>
            <input id="thr" type="range" min={1} max={10} value={settings.qualityThreshold} onChange={(e) => onChange({ ...settings, qualityThreshold: Number(e.target.value) })} onMouseUp={(e) => update({ qualityThreshold: Number((e.target as HTMLInputElement).value) })} onKeyUp={(e) => update({ qualityThreshold: Number((e.target as HTMLInputElement).value) })} />
          </div>
          <div className="field">
            <label htmlFor="iter">Tentatives maximum par étape : {settings.maxIterations}</label>
            <input id="iter" type="range" min={1} max={10} value={settings.maxIterations} onChange={(e) => onChange({ ...settings, maxIterations: Number(e.target.value) })} onMouseUp={(e) => update({ maxIterations: Number((e.target as HTMLInputElement).value) })} onKeyUp={(e) => update({ maxIterations: Number((e.target as HTMLInputElement).value) })} />
          </div>
          <p className="hint">Une étape n’est validée qu’à partir du seuil. Le reviewer note sur 10 et renvoie les corrections à faire.</p>
        </section>

        <section className="card stack" aria-labelledby="s-web">
          <div className="row">
            <Search size={18} />
            <strong id="s-web">Recherche web</strong>
          </div>
          <div className="seg" role="radiogroup" aria-label="Moteur de recherche">
            {(['none', 'searxng'] as const).map((p) => (
              <button key={p} role="radio" aria-checked={settings.searchProvider === p} className={settings.searchProvider === p ? 'on' : ''} onClick={() => update({ searchProvider: p })}>
                {p === 'none' ? 'Désactivée' : 'SearXNG (sans clé)'}
              </button>
            ))}
          </div>
          {settings.searchProvider === 'searxng' && (
            <div className="field">
              <label htmlFor="sx">URL de votre instance SearXNG</label>
              <div className="row" style={{ flexWrap: 'nowrap' }}>
                <input id="sx" className="input" placeholder="http://localhost:8080" value={endpoint} onChange={(e) => setEndpoint(e.target.value)} />
                <button className="btn sm good" onClick={() => void update({ searchEndpoint: endpoint.trim() }).then(() => onToast('URL enregistrée'))}>
                  OK
                </button>
              </div>
            </div>
          )}
          <p className="hint">Sans moteur configuré, l’agent utilise les pages que vous lui donnez (web_fetch) et ses connaissances.</p>
        </section>

        <section className="card stack" aria-labelledby="s-ap">
          <div className="row">
            {settings.theme === 'dark' ? <Moon size={18} /> : <Sun size={18} />}
            <strong id="s-ap">Apparence</strong>
          </div>
          <div className="row">
            <button className="btn" onClick={onToggleTheme}>
              {settings.theme === 'dark' ? 'Passer en thème clair' : 'Passer en thème sombre'}
            </button>
          </div>
        </section>

        <section className="card stack" aria-labelledby="s-about">
          <strong id="s-about">À propos</strong>
          <div className="hint">
            NoAgent {info?.version ?? ''} · {info?.platform ?? ''}
          </div>
          <div className="hint mono" style={{ wordBreak: 'break-all' }}>
            Données : {info?.dataDir ?? ''}
          </div>
          <div className="hint">NoAgent n’utilise aucune clé API et n’envoie aucune télémétrie.</div>
        </section>
      </div>
    </div>
  )
}
