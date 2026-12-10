// Gestionnaire de processus en arrière-plan : serveurs de dev, watchers, scripts longs.
import { spawn, type ChildProcess } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import type { ProcessInfo } from '@shared/types'

const MAX_LOG_LINES = 2000

interface Managed {
  info: ProcessInfo
  child: ChildProcess
  logs: string[]
}

export class ProcessManager {
  private procs = new Map<string, Managed>()

  constructor(private readonly onChange: (list: ProcessInfo[]) => void = () => {}) {}

  list(): ProcessInfo[] {
    return [...this.procs.values()].map((m) => ({ ...m.info }))
  }

  start(opts: { name: string; command: string; cwd: string; sessionId?: string }): ProcessInfo {
    const id = randomUUID().slice(0, 8)
    const child = spawnShell(opts.command, opts.cwd)
    const info: ProcessInfo = {
      id,
      name: opts.name || opts.command.slice(0, 40),
      command: opts.command,
      cwd: opts.cwd,
      pid: child.pid,
      startedAt: Date.now(),
      running: true,
      ports: []
    }
    const managed: Managed = { info, child, logs: [] }
    this.procs.set(id, managed)

    const onData = (chunk: Buffer) => {
      for (const line of chunk.toString('utf8').split(/\r?\n/)) {
        if (!line) continue
        managed.logs.push(line)
        const port = detectPort(line)
        if (port && !info.ports.includes(port)) info.ports.push(port)
      }
      if (managed.logs.length > MAX_LOG_LINES) managed.logs.splice(0, managed.logs.length - MAX_LOG_LINES)
      this.onChange(this.list())
    }
    child.stdout?.on('data', onData)
    child.stderr?.on('data', onData)
    child.on('exit', (code) => {
      info.running = false
      info.exitCode = code
      this.onChange(this.list())
    })
    child.on('error', (err) => {
      managed.logs.push(`[erreur] ${err.message}`)
      info.running = false
      this.onChange(this.list())
    })
    this.onChange(this.list())
    return { ...info }
  }

  logs(id: string, tail = 200): string {
    const m = this.procs.get(id)
    if (!m) throw new Error(`Processus inconnu : ${id}`)
    return m.logs.slice(-tail).join('\n') || '(aucune sortie pour l’instant)'
  }

  async stop(id: string): Promise<boolean> {
    const m = this.procs.get(id)
    if (!m) return false
    if (m.info.running && m.child.pid) await killTree(m.child.pid)
    m.info.running = false
    this.onChange(this.list())
    return true
  }

  async stopAll(): Promise<void> {
    await Promise.all([...this.procs.keys()].map((id) => this.stop(id)))
  }
}

export function spawnShell(command: string, cwd: string): ChildProcess {
  const isWin = process.platform === 'win32'
  return isWin
    ? spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', command], {
        cwd,
        windowsHide: true,
        env: { ...process.env, FORCE_COLOR: '0' }
      })
    : spawn('/bin/sh', ['-c', command], { cwd, detached: true, env: { ...process.env, FORCE_COLOR: '0' } })
}

async function killTree(pid: number): Promise<void> {
  if (process.platform === 'win32') {
    await new Promise<void>((resolve) => {
      const k = spawn('taskkill', ['/pid', String(pid), '/T', '/F'], { windowsHide: true })
      k.on('exit', () => resolve())
      k.on('error', () => resolve())
    })
  } else {
    try {
      process.kill(-pid, 'SIGTERM')
    } catch {
      /* déjà terminé */
    }
  }
}

const PORT_PATTERNS = [/localhost:(\d{2,5})/i, /127\.0\.0\.1:(\d{2,5})/, /0\.0\.0\.0:(\d{2,5})/, /https?:\/\/[^\s:]+:(\d{2,5})/, /port\s+(\d{2,5})/i]

export function detectPort(line: string): number | undefined {
  for (const re of PORT_PATTERNS) {
    const m = line.match(re)
    if (m) {
      const n = Number(m[1])
      if (n > 0 && n < 65536) return n
    }
  }
  return undefined
}
