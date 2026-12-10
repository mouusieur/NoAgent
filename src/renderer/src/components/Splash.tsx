import { motion } from 'motion/react'
import { Mark } from './Shell'

const STONES = [
  { w: 150, c: 'var(--moss)' },
  { w: 190, c: 'var(--sun)' },
  { w: 230, c: 'var(--signal)' }
]

/** Écran d'entrée : les pierres du noagent s'empilent une à une. */
export function Splash({ onDone }: { onDone: () => void }) {
  return (
    <motion.div className="splash" initial={{ opacity: 1 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.45 } }}>
      <div className="splash-inner">
        <div className="stones" aria-hidden>
          {/* DOM : du haut vers le bas (étroite -> large). Animation : la base tombe en premier. */}
          {STONES.map((s, i) => (
            <motion.div
              key={i}
              className="stone"
              style={{ width: s.w, background: s.c }}
              initial={{ y: -180, opacity: 0, rotate: -4 }}
              animate={{ y: 0, opacity: 1, rotate: 0 }}
              transition={{ type: 'spring', stiffness: 260, damping: 16, delay: 0.15 + (STONES.length - 1 - i) * 0.22 }}
            />
          ))}
        </div>
        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.9 }} style={{ display: 'grid', justifyItems: 'center', gap: 6 }}>
          <div className="splash-title">NoAgent</div>
          <div className="splash-sub">Agent de développement · multi-modèles</div>
        </motion.div>
        <motion.button
          className="btn ghost sm"
          initial={{ opacity: 0 }}
          animate={{ opacity: 0.6 }}
          transition={{ delay: 1.2 }}
          onClick={onDone}
          aria-label="Passer l'introduction"
        >
          <Mark size={14} /> Passer
        </motion.button>
      </div>
    </motion.div>
  )
}
