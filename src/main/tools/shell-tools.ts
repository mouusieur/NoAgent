// Exécution de commandes shell (tout langage via l'interpréteur système) et gestion des processus.
import { isReadOnlyCommand } from '../security/policy'
import { num, str, truncate, type Tool, type ToolContext } from './registry'
import { isAbsolute, resolve } from 'node:path'
import { spawnShell } from './process-manager'

const runCommand: Tool = {
  name: 'run_command',
  description:
    'Exécute une commande shell dans le workspace (PowerShell sous Windows, sh ailleurs) et renvoie stdout/stderr et le code de sortie. Tout langage est possible (node, python, go, cargo…). Pour les serveurs qui ne s’arrêtent pas, utiliser start_process.',
  parameters: {
    type: 'object',
    properties: {
      command: { type: 'string' },
      cwd: { type: 'string', description: 'Dossier d’exécution (relatif au workspace)' },
      timeout_seconds: { type: 'number', description: 'Défaut 120, max 1800' }
    },
    required: ['command']
  },
  async run(args, ctx) {
    const command = str(args, 'command')
    const cwd = resolveCwd(ctx, str(args, 'cwd', false))
    if (!isReadOnlyCommand(command)) {
      await ctx.policy.guard(ctx.sessionId, 'shell', `Commande : ${command.slice(0, 120)}`, `cwd: ${cwd}\n\n${command}`)
    }
    const timeoutMs = Math.min(num(args, 'timeout_seconds', 120), 1800) * 1000
    return execCapture(command, cwd, timeoutMs, ctx.signal)
  }
}

function resolveCwd(ctx: ToolContext, cwd: string): string {
  if (!cwd) return ctx.workspace
  return isAbsolute(cwd) ? resolve(cwd) : resolve(ctx.workspace, cwd)
}

export function execCapture(command: string, cwd: string, timeoutMs: number, signal?: AbortSignal): Promise<string> {
  return new Promise((resolveP, reject) => {
    const child = spawnShell(command, cwd)
    let out = ''
    let timedOut = false
    const timer = setTimeout(() => {
      timedOut = true
      child.kill('SIGKILL')
    }, timeoutMs)
    const onAbort = () => child.kill('SIGKILL')
    signal?.addEventListener('abort', onAbort)
    child.stdout?.on('data', (d: Buffer) => (out += d.toString('utf8')))
    child.stderr?.on('data', (d: Buffer) => (out += d.toString('utf8')))
    child.on('error', (err) => {
      clearTimeout(timer)
      reject(err)
    })
    child.on('close', (code) => {
      clearTimeout(timer)
      signal?.removeEventListener('abort', onAbort)
      if (signal?.aborted) return reject(new Error('Commande interrompue'))
      const status = timedOut ? `délai dépassé (${timeoutMs / 1000}s)` : `code de sortie ${code}`
      resolveP(truncate(`${out.trimEnd()}\n\n[${status}] cwd=${cwd}`))
    })
  })
}

const startProcess: Tool = {
  name: 'start_process',
  description:
    'Lance une commande de longue durée en arrière-plan (serveur de dev, watcher). Renvoie un identifiant. Utiliser process_logs pour voir la sortie et process_stop pour arrêter.',
  parameters: {
    type: 'object',
    properties: {
      name: { type: 'string', description: 'Nom lisible, ex. "Serveur Vite"' },
      command: { type: 'string' },
      cwd: { type: 'string' }
    },
    required: ['command']
  },
  async run(args, ctx) {
    const command = str(args, 'command')
    const cwd = resolveCwd(ctx, str(args, 'cwd', false))
    await ctx.policy.guard(ctx.sessionId, 'process', `Lancer un processus : ${command.slice(0, 120)}`, `cwd: ${cwd}\n\n${command}`)
    return ctx.services.processes.start(ctx.sessionId, str(args, 'name', false) || command.slice(0, 40), command, cwd)
  }
}

const processLogs: Tool = {
  name: 'process_logs',
  description: 'Affiche les dernières lignes de sortie d’un processus lancé avec start_process.',
  parameters: {
    type: 'object',
    properties: { id: { type: 'string' }, tail: { type: 'number' } },
    required: ['id']
  },
  concurrent: true,
  async run(args, ctx) {
    return ctx.services.processes.logs(str(args, 'id'), num(args, 'tail', 120))
  }
}

const processStop: Tool = {
  name: 'process_stop',
  description: 'Arrête un processus lancé avec start_process (arrêt de tout l’arbre de processus).',
  parameters: { type: 'object', properties: { id: { type: 'string' } }, required: ['id'] },
  async run(args, ctx) {
    const ok = await ctx.services.processes.stop(str(args, 'id'))
    return ok ? 'Processus arrêté.' : 'Processus introuvable.'
  }
}

const processList: Tool = {
  name: 'process_list',
  description: 'Liste les processus en arrière-plan lancés par NoAgent, avec leur état et les ports détectés.',
  parameters: { type: 'object', properties: {} },
  concurrent: true,
  async run(_args, ctx) {
    return ctx.services.processes.list()
  }
}

export const shellTools = [runCommand, startProcess, processLogs, processStop, processList]
