// Persistance des conversations : un fichier JSON par session dans userData/sessions.
import { existsSync, readdirSync, rmSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
import { join } from 'node:path'
import type { RunMode, Session, SessionSummary } from '@shared/types'
import { userPath } from '../paths'
import { readJson, writeJson } from './json'

const dir = () => userPath('sessions')
const fileFor = (id: string) => join(dir(), `${id.replace(/[^a-zA-Z0-9-]/g, '')}.json`)

export class SessionStore {
  list(): SessionSummary[] {
    if (!existsSync(dir())) return []
    return readdirSync(dir())
      .filter((f) => f.endsWith('.json'))
      .map((f) => readJson<Session | null>(join(dir(), f), null))
      .filter((s): s is Session => Boolean(s))
      .map((s) => ({ id: s.id, title: s.title, updatedAt: s.updatedAt, messageCount: s.messages.length }))
      .sort((a, b) => b.updatedAt - a.updatedAt)
  }

  get(id: string): Session | undefined {
    return readJson<Session | undefined>(fileFor(id), undefined)
  }

  create(workspace: string, mode: RunMode): Session {
    const now = Date.now()
    const session: Session = { id: randomUUID(), title: 'Nouvelle conversation', createdAt: now, updatedAt: now, messages: [], mode, workspace }
    writeJson(fileFor(session.id), session)
    return session
  }

  save(session: Session): void {
    writeJson(fileFor(session.id), session)
  }

  rename(id: string, title: string): void {
    const s = this.get(id)
    if (s) {
      s.title = title.slice(0, 120)
      this.save(s)
    }
  }

  delete(id: string): void {
    rmSync(fileFor(id), { force: true })
  }
}
