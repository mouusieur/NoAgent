import { useEffect, useMemo, useRef, useState } from 'react'
import { Modal } from './ui'

export interface PaletteAction {
  id: string
  label: string
  hint?: string
  run: () => void
}

export function CommandPalette({ open, onClose, actions }: { open: boolean; onClose: () => void; actions: PaletteAction[] }) {
  const [q, setQ] = useState('')
  const [idx, setIdx] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (open) {
      setQ('')
      setIdx(0)
      setTimeout(() => inputRef.current?.focus(), 30)
    }
  }, [open])

  const items = useMemo(() => {
    const needle = q.trim().toLowerCase()
    return actions.filter((a) => !needle || a.label.toLowerCase().includes(needle))
  }, [q, actions])

  const choose = (i: number) => {
    const item = items[i]
    if (!item) return
    onClose()
    item.run()
  }

  return (
    <Modal open={open} onClose={onClose} label="Palette de commandes">
      <div className="card palette enter" style={{ padding: 0, boxShadow: '8px 8px 0 var(--shadow)' }}>
        <input
          ref={inputRef}
          className="input"
          placeholder="Rechercher une action…"
          aria-label="Rechercher une action"
          value={q}
          onChange={(e) => {
            setQ(e.target.value)
            setIdx(0)
          }}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') {
              e.preventDefault()
              setIdx((i) => Math.min(i + 1, items.length - 1))
            } else if (e.key === 'ArrowUp') {
              e.preventDefault()
              setIdx((i) => Math.max(i - 1, 0))
            } else if (e.key === 'Enter') {
              e.preventDefault()
              choose(idx)
            }
          }}
        />
        <div role="listbox" style={{ maxHeight: 360, overflow: 'auto', padding: 6 }}>
          {items.length === 0 && <div className="hint" style={{ padding: 14 }}>Aucune action.</div>}
          {items.map((a, i) => (
            <div key={a.id} role="option" aria-selected={i === idx} className={`palette-item ${i === idx ? 'on' : ''}`} style={{ borderRadius: 12 }} onMouseEnter={() => setIdx(i)} onClick={() => choose(i)}>
              <span>{a.label}</span>
              {a.hint && <span className="kbd">{a.hint}</span>}
            </div>
          ))}
        </div>
      </div>
    </Modal>
  )
}
