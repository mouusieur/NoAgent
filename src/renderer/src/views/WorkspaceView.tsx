import { useEffect, useState } from 'react'
import { ChevronRight, File, FolderOpen, FolderClosed, History, RotateCcw, ExternalLink } from 'lucide-react'
import type { FsEntry } from '@shared/types'
import type { CheckpointInfo } from '@shared/api'
import { bytes, timeAgo } from '../lib/format'
import { Empty } from '../components/ui'

interface Props {
  workspace: string
  sessionId: string | null
  onChoose: () => void
  onRestored: () => void
}

export function WorkspaceView({ workspace, sessionId, onChoose, onRestored }: Props) {
  const [entries, setEntries] = useState<FsEntry[]>([])
  const [expanded, setExpanded] = useState<Record<string, FsEntry[]>>({})
  const [openDirs, setOpenDirs] = useState<Set<string>>(new Set())
  const [selected, setSelected] = useState<string | null>(null)
  const [content, setContent] = useState<string>('')
  const [error, setError] = useState<string | null>(null)
  const [checkpoints, setCheckpoints] = useState<CheckpointInfo[]>([])

  useEffect(() => {
    setOpenDirs(new Set())
    setExpanded({})
    setSelected(null)
    setContent('')
    if (workspace) void window.noagent.workspace.tree(workspace).then(setEntries)
  }, [workspace])

  useEffect(() => {
    if (sessionId) void window.noagent.checkpoints.list(sessionId).then(setCheckpoints)
    else setCheckpoints([])
  }, [sessionId])

  const toggleDir = async (e: FsEntry) => {
    const next = new Set(openDirs)
    if (next.has(e.path)) {
      next.delete(e.path)
    } else {
      next.add(e.path)
      if (!expanded[e.path]) {
        const children = await window.noagent.workspace.tree(e.path)
        setExpanded((m) => ({ ...m, [e.path]: children }))
      }
    }
    setOpenDirs(next)
  }

  const open = async (e: FsEntry) => {
    if (e.isDir) return toggleDir(e)
    setSelected(e.path)
    setError(null)
    try {
      setContent(await window.noagent.workspace.read(e.path))
    } catch (err) {
      setContent('')
      setError((err as Error).message)
    }
  }

  const renderTree = (list: FsEntry[], depth: number): React.ReactNode =>
    list.map((e) => (
      <div key={e.path}>
        <div
          className={`tree-row ${selected === e.path ? 'on' : ''}`}
          style={{ paddingLeft: 8 + depth * 14 }}
          role="treeitem"
          aria-expanded={e.isDir ? openDirs.has(e.path) : undefined}
          tabIndex={0}
          onClick={() => void open(e)}
          onKeyDown={(ev) => ev.key === 'Enter' && void open(e)}
        >
          {e.isDir ? (
            <>
              <ChevronRight size={14} style={{ transform: openDirs.has(e.path) ? 'rotate(90deg)' : 'none', transition: 'transform 150ms' }} />
              <FolderClosed size={15} />
            </>
          ) : (
            <>
              <span style={{ width: 14 }} />
              <File size={15} />
            </>
          )}
          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{e.name}</span>
          {!e.isDir && <span className="size">{bytes(e.size)}</span>}
        </div>
        {e.isDir && openDirs.has(e.path) && expanded[e.path] && renderTree(expanded[e.path], depth + 1)}
      </div>
    ))

  if (!workspace) {
    return (
      <div className="page">
        <Empty icon={<FolderOpen size={40} />} title="Aucun dossier de travail">
          <button className="btn primary" onClick={onChoose}>
            Choisir un dossier
          </button>
        </Empty>
      </div>
    )
  }

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1>Workspace</h1>
          <p className="mono" style={{ fontSize: 12, wordBreak: 'break-all' }}>
            {workspace}
          </p>
        </div>
        <div className="row">
          <button className="btn" onClick={() => void window.noagent.workspace.open(workspace)}>
            <ExternalLink size={16} /> Ouvrir dans l’explorateur
          </button>
          <button className="btn info" onClick={onChoose}>
            <FolderOpen size={16} /> Changer de dossier
          </button>
        </div>
      </div>

      <div className="split">
        <div className="stack">
          <div className="card flat" style={{ padding: 0, boxShadow: 'var(--hard)', maxHeight: 'calc(100vh - 260px)', overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
            <div className="label" style={{ padding: '12px 14px 6px' }}>
              Fichiers
            </div>
            <div className="tree" role="tree" style={{ maxHeight: 'calc(100vh - 320px)' }}>
              {entries.length === 0 ? <div className="hint" style={{ padding: 10 }}>Dossier vide.</div> : renderTree(entries, 0)}
            </div>
          </div>

          <div className="card" style={{ padding: 14 }}>
            <div className="row" style={{ marginBottom: 8 }}>
              <History size={16} />
              <strong>Points de contrôle</strong>
            </div>
            {checkpoints.length === 0 && <div className="hint">Une copie est faite automatiquement avant chaque modification de fichier.</div>}
            <div className="stack" style={{ gap: 8 }}>
              {checkpoints
                .slice()
                .reverse()
                .slice(0, 12)
                .map((c) => (
                  <div key={c.id} className="row" style={{ justifyContent: 'space-between', flexWrap: 'nowrap' }}>
                    <div style={{ minWidth: 0 }}>
                      <div className="mono" style={{ fontSize: 12, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {c.originalPath.split(/[\\/]/).pop()}
                      </div>
                      <div className="hint">{timeAgo(c.createdAt)}</div>
                    </div>
                    <button
                      className="btn sm"
                      onClick={async () => {
                        if (!sessionId) return
                        if (!window.confirm(`Restaurer ${c.originalPath} dans l’état précédent ?`)) return
                        await window.noagent.checkpoints.restore(sessionId, c.id)
                        onRestored()
                      }}
                    >
                      <RotateCcw size={13} /> Restaurer
                    </button>
                  </div>
                ))}
            </div>
          </div>
        </div>

        <div>
          {error && <div className="notice error">{error}</div>}
          {selected ? (
            <pre className="preview" aria-label="Aperçu du fichier">
              {content || '(fichier vide)'}
            </pre>
          ) : (
            <Empty icon={<File size={36} />} title="Sélectionnez un fichier pour l’aperçu" />
          )}
        </div>
      </div>
    </div>
  )
}
