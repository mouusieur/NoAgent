import { useMemo, useState } from 'react'
import { ExternalLink, KeyRound, Play, RefreshCw, ShieldCheck } from 'lucide-react'
import type { ProviderDef, ProviderStatus } from '@shared/types'
import { Switch } from '../components/ui'

const TIER_LABEL: Record<ProviderDef['tier'], { label: string; cls: string }> = {
  free: { label: 'Gratuit', cls: 'moss' },
  trial: { label: 'Crédit d’essai', cls: 'sun' },
  local: { label: 'Local · illimité', cls: 'sky' },
  anonymous: { label: 'Sans clé', cls: 'lilac' },
  paid: { label: 'Payant', cls: 'ember' }
}

type Filter = 'all' | 'free' | 'local' | 'anonymous'

interface Props {
  catalog: ProviderDef[]
  providers: ProviderStatus[]
  onChange: (p: ProviderStatus[]) => void
  onToast: (m: string) => void
}

export function ProvidersView({ catalog, providers, onChange, onToast }: Props) {
  const [filter, setFilter] = useState<Filter>('all')
  const visible = useMemo(() => {
    return catalog.filter((d) => {
      if (filter === 'all') return true
      if (filter === 'free') return d.tier === 'free'
      if (filter === 'local') return Boolean(d.local)
      return d.tier === 'anonymous'
    })
  }, [catalog, filter])

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1>Fournisseurs</h1>
          <p>
            Cairn route chaque requête vers un fournisseur disponible, respecte ses quotas, et bascule automatiquement en cas de limite atteinte. Les modèles locaux passent
            en premier : ils n’ont aucune limite. Les clés sont chiffrées sur ce PC.
          </p>
        </div>
        <div className="seg" role="tablist" aria-label="Filtrer">
          {(
            [
              ['all', 'Tous'],
              ['free', 'Gratuits'],
              ['local', 'Locaux'],
              ['anonymous', 'Sans clé']
            ] as Array<[Filter, string]>
          ).map(([id, label]) => (
            <button key={id} role="tab" aria-selected={filter === id} className={filter === id ? 'on' : ''} onClick={() => setFilter(id)}>
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid">
        {visible.map((def) => {
          const st = providers.find((p) => p.id === def.id)
          return <ProviderCard key={def.id} def={def} status={st} onChange={onChange} onToast={onToast} />
        })}
      </div>
      <p className="hint" style={{ marginTop: 18 }}>
        Quotas indicatifs, vérifiés le 10 déc. 2026 à partir de sources publiques : ils changent souvent. Cairn lit les modèles réellement disponibles et ne dépend pas de ces
        chiffres pour fonctionner.
      </p>
    </div>
  )
}

function ProviderCard({ def, status, onChange, onToast }: { def: ProviderDef; status?: ProviderStatus; onChange: (p: ProviderStatus[]) => void; onToast: (m: string) => void }) {
  const [key, setKey] = useState('')
  const [account, setAccount] = useState(status?.accountId ?? '')
  const [models, setModels] = useState<string[]>(def.suggestedModels)
  const [busy, setBusy] = useState<string | null>(null)
  const tier = TIER_LABEL[def.tier]
  const enabled = status?.enabled ?? false

  const run = async (label: string, fn: () => Promise<ProviderStatus[] | string | string[]>) => {
    setBusy(label)
    try {
      const out = await fn()
      if (Array.isArray(out) && out.length && typeof out[0] === 'object') onChange(out as ProviderStatus[])
      else if (typeof out === 'string') onToast(out)
      else if (Array.isArray(out)) setModels(out as string[])
    } catch (e) {
      onToast(`${def.name} : ${(e as Error).message}`)
    } finally {
      setBusy(null)
    }
  }

  return (
    <article className="card hover" style={{ display: 'grid', gap: 12, alignContent: 'start' }} aria-label={def.name}>
      <div className="row" style={{ justifyContent: 'space-between', flexWrap: 'nowrap' }}>
        <div style={{ minWidth: 0 }}>
          <strong style={{ fontSize: 17, letterSpacing: '-0.01em' }}>{def.name}</strong>
          <div className="row" style={{ marginTop: 6, gap: 6 }}>
            <span className={`badge ${tier.cls}`}>{tier.label}</span>
            {def.rpm && <span className="badge">{def.rpm} req/min</span>}
            {def.rpd && <span className="badge">{def.rpd} req/jour</span>}
          </div>
        </div>
        <Switch checked={enabled} label={`Activer ${def.name}`} onChange={(v) => run('toggle', () => window.cairn.providers.update(def.id, { enabled: v }))} />
      </div>

      <p className="hint" style={{ color: 'var(--ink)', opacity: 0.85, margin: 0 }}>
        {def.note}
      </p>

      {def.keyRequired && (
        <div className="field">
          <label htmlFor={`k-${def.id}`}>
            <KeyRound size={12} style={{ verticalAlign: '-1px' }} /> Clé API {status?.hasKey && <span style={{ color: 'var(--ink)' }}>· enregistrée ✔</span>}
          </label>
          <div className="row" style={{ flexWrap: 'nowrap' }}>
            <input id={`k-${def.id}`} className="input" type="password" autoComplete="off" placeholder={status?.hasKey ? '•••••••• (remplacer)' : 'Coller la clé ici'} value={key} onChange={(e) => setKey(e.target.value)} />
            <button className="btn sm good" disabled={!key.trim() || busy !== null} onClick={() => run('key', async () => { const r = await window.cairn.providers.setKey(def.id, key); setKey(''); return r })}>
              OK
            </button>
            {status?.hasKey && (
              <button className="btn sm" disabled={busy !== null} onClick={() => run('clear', () => window.cairn.providers.setKey(def.id, null))}>
                Effacer
              </button>
            )}
          </div>
          {def.keyUrl && (
            <a className="hint" href={def.keyUrl} target="_blank" rel="noreferrer" style={{ color: 'var(--ink)', textDecoration: 'underline', textUnderlineOffset: 3 }}>
              Obtenir une clé <ExternalLink size={11} style={{ verticalAlign: '-1px' }} />
            </a>
          )}
        </div>
      )}

      {def.anonymousKey && (
        <div className="notice info" style={{ fontSize: 12 }}>
          <ShieldCheck size={14} style={{ verticalAlign: '-2px' }} /> Aucune clé requise : Cairn utilise la clé anonyme publique « {def.anonymousKey} ».
        </div>
      )}
      {def.local && <div className="notice info" style={{ fontSize: 12 }}>Aucune clé. Le serveur doit tourner sur ce PC : <span className="mono">{def.baseUrl}</span></div>}

      {def.requiresAccountId && (
        <div className="field">
          <label htmlFor={`a-${def.id}`}>ID de compte Cloudflare</label>
          <input id={`a-${def.id}`} className="input" value={account} onChange={(e) => setAccount(e.target.value)} onBlur={() => account !== (status?.accountId ?? '') && run('acc', () => window.cairn.providers.update(def.id, { accountId: account.trim() }))} />
        </div>
      )}

      <div className="field">
        <label htmlFor={`m-${def.id}`}>Modèle</label>
        <div className="row" style={{ flexWrap: 'nowrap' }}>
          <input
            id={`m-${def.id}`}
            className="input mono"
            list={`list-${def.id}`}
            style={{ fontSize: 12.5 }}
            defaultValue={status?.model ?? ''}
            placeholder={def.suggestedModels[0] ?? 'nom du modèle'}
            onBlur={(e) => e.target.value !== (status?.model ?? '') && run('model', () => window.cairn.providers.update(def.id, { model: e.target.value.trim() }))}
          />
          <datalist id={`list-${def.id}`}>
            {models.map((m) => (
              <option key={m} value={m} />
            ))}
          </datalist>
          <button className="btn sm icon" title="Actualiser la liste des modèles" aria-label="Actualiser la liste des modèles" disabled={busy !== null} onClick={() => run('models', () => window.cairn.providers.models(def.id))}>
            <RefreshCw size={14} className={busy === 'models' ? 'spin' : ''} />
          </button>
        </div>
      </div>

      <div className="row" style={{ justifyContent: 'space-between' }}>
        <span className="hint">
          {status?.requestsToday ?? 0} requête{(status?.requestsToday ?? 0) > 1 ? 's' : ''} aujourd’hui
          {status?.cooldownUntil && status.cooldownUntil > Date.now() && ` · pause jusqu’à ${new Date(status.cooldownUntil).toLocaleTimeString('fr-FR')}`}
        </span>
        <button className="btn sm" disabled={busy !== null || !status?.model} onClick={() => run('test', () => window.cairn.providers.test(def.id))}>
          <Play size={13} /> {busy === 'test' ? 'Test…' : 'Tester'}
        </button>
      </div>
      {status?.lastError && <div className="notice error" style={{ fontSize: 12, wordBreak: 'break-word' }}>{status.lastError}</div>}
    </article>
  )
}
