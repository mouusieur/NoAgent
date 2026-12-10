// Mémoire persistante bornée : MEMORY.md (agent) et USER.md (utilisateur), comme dans Hermes Agent.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { userPath } from '../paths'

const LIMITS = { agent: 6000, user: 3000 } as const

export class MemoryStore {
  private file(target: 'agent' | 'user'): string {
    return userPath('memory', target === 'agent' ? 'MEMORY.md' : 'USER.md')
  }

  read(target: 'agent' | 'user'): string {
    const f = this.file(target)
    return existsSync(f) ? readFileSync(f, 'utf8') : ''
  }

  write(target: 'agent' | 'user', content: string, mode: 'append' | 'replace'): void {
    const f = this.file(target)
    mkdirSync(dirname(f), { recursive: true })
    const stamp = new Date().toISOString().slice(0, 10)
    let next: string
    if (mode === 'replace') {
      next = content.trim()
    } else {
      const current = this.read(target).trimEnd()
      next = `${current}${current ? '\n' : ''}- (${stamp}) ${content.trim()}`
    }
    // Borne : on garde les entrées les plus récentes.
    const limit = LIMITS[target]
    if (next.length > limit) next = next.slice(next.length - limit)
    writeFileSync(f, next + '\n', 'utf8')
  }

  /** Pour le prompt système : contenu borné. */
  snapshot(): { agent: string; user: string } {
    return { agent: this.read('agent').slice(-LIMITS.agent), user: this.read('user').slice(-LIMITS.user) }
  }
}
