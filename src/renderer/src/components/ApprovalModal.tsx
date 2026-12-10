import { ShieldAlert } from 'lucide-react'
import type { ApprovalRequest } from '@shared/types'
import { Modal } from './ui'

const KIND_LABEL: Record<ApprovalRequest['kind'], string> = {
  shell: 'Commande shell',
  write: 'Écriture de fichier',
  delete: 'Suppression (corbeille)',
  outside_workspace: 'Accès hors du workspace',
  process: 'Lancement de processus',
  skill_install: 'Installation de skill'
}

interface Props {
  request: ApprovalRequest | undefined
  remaining: number
  onAnswer: (approved: boolean, remember: boolean) => void
}

export function ApprovalModal({ request, remaining, onAnswer }: Props) {
  return (
    <Modal open={Boolean(request)} label="Demande d'approbation">
      {request && (
        <div className="card modal stack enter" style={{ boxShadow: '8px 8px 0 var(--shadow)' }}>
          <div className="row">
            <span className="tool-ico" style={{ background: 'var(--sun)', width: 36, height: 36 }}>
              <ShieldAlert size={20} />
            </span>
            <div style={{ flex: 1 }}>
              <div className="label">{KIND_LABEL[request.kind]}</div>
              <div style={{ fontWeight: 700, fontSize: 17 }}>{request.summary}</div>
            </div>
            {remaining > 1 && <span className="badge">+{remaining - 1} en attente</span>}
          </div>
          <pre>{request.detail}</pre>
          <div className="row" style={{ justifyContent: 'flex-end' }}>
            <button className="btn danger" onClick={() => onAnswer(false, false)} autoFocus>
              Refuser
            </button>
            <button className="btn info" onClick={() => onAnswer(true, true)} title="Ne plus demander ce type d'action pendant cette conversation">
              Approuver pour la session
            </button>
            <button className="btn good" onClick={() => onAnswer(true, false)}>
              Approuver
            </button>
          </div>
        </div>
      )}
    </Modal>
  )
}
