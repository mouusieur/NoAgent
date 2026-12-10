// Points de contrôle : copie du fichier avant chaque modification, pour pouvoir revenir en arrière.
import { copyFileSync, existsSync, mkdirSync, statSync } from 'node:fs'
import { basename, join } from 'node:path'
import { userPath } from '../paths'
import { readJson, writeJson } from '../store/json'

export interface Checkpoint {
  id: string
  originalPath: string
  createdAt: number
  backupPath: string
}

const dirFor = (sessionId: string) => userPath('checkpoints', sessionId.replace(/[^a-zA-Z0-9_-]/g, ''))
const indexFor = (sessionId: string) => join(dirFor(sessionId), 'index.json')

export function listCheckpoints(sessionId: string): Checkpoint[] {
  return readJson<Checkpoint[]>(indexFor(sessionId), [])
}

/** Sauvegarde le fichier avant modification. Renvoie undefined si le fichier n'existe pas encore. */
export function snapshotBeforeWrite(sessionId: string, absPath: string): Checkpoint | undefined {
  if (!existsSync(absPath) || !statSync(absPath).isFile()) return undefined
  const dir = dirFor(sessionId)
  mkdirSync(dir, { recursive: true })
  const createdAt = Date.now()
  const id = `${createdAt}-${basename(absPath)}`
  const backupPath = join(dir, id)
  copyFileSync(absPath, backupPath)
  const cp: Checkpoint = { id, originalPath: absPath, createdAt, backupPath }
  writeJson(indexFor(sessionId), [...listCheckpoints(sessionId), cp])
  return cp
}

export function restoreCheckpoint(sessionId: string, id: string): Checkpoint | undefined {
  const cp = listCheckpoints(sessionId).find((c) => c.id === id)
  if (!cp || !existsSync(cp.backupPath)) return undefined
  copyFileSync(cp.backupPath, cp.originalPath)
  return cp
}
