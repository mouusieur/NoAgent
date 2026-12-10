// Processus principal Electron : fenêtre, IPC, et composition du backend.
import { app, BrowserWindow, dialog, ipcMain, shell } from 'electron'
import { existsSync, statSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { initPaths, resourcePath, userPath } from './paths'
import { createContainer, type Container } from './container'
import type { AgentEvent, RunMode } from '@shared/types'

const isDev = !app.isPackaged
let win: BrowserWindow | null = null
let container: Container | null = null

// Une seule instance : une deuxième lancera simplement la fenêtre existante.
if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  app.on('second-instance', () => {
    if (win) {
      if (win.isMinimized()) win.restore()
      win.focus()
    }
  })
}

function send(channel: string, payload: unknown): void {
  if (win && !win.isDestroyed()) win.webContents.send(channel, payload)
}

function createWindow(): void {
  win = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 980,
    minHeight: 640,
    show: false,
    frame: false,
    backgroundColor: '#F4EFE4',
    title: 'Cairn',
    icon: resourcePath('icon.png'),
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      sandbox: false,
      nodeIntegration: false
    }
  })
  win.once('ready-to-show', () => win?.show())
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//.test(url)) void shell.openExternal(url)
    return { action: 'deny' }
  })
  if (isDev && process.env.ELECTRON_RENDERER_URL) {
    void win.loadURL(process.env.ELECTRON_RENDERER_URL)
  } else {
    void win.loadFile(join(__dirname, '../renderer/index.html'))
  }
  win.on('closed', () => {
    win = null
  })
}

function registerIpc(c: Container): void {
  const handle = (channel: string, fn: (...args: any[]) => unknown) => ipcMain.handle(channel, (_e, ...args) => fn(...args))

  ipcMain.on('window:minimize', () => win?.minimize())
  ipcMain.on('window:toggle-maximize', () => (win?.isMaximized() ? win.unmaximize() : win?.maximize()))
  ipcMain.on('window:close', () => win?.close())

  handle('app:info', () => ({
    version: app.getVersion(),
    platform: process.platform,
    workspace: c.settings.get().workspace || c.defaultWorkspace,
    dataDir: userPath()
  }))

  handle('settings:get', () => c.settings.get())
  handle('settings:update', (patch: Record<string, unknown>) => c.settingsPatch(sanitizeSettings(patch)))
  handle('settings:set-brave-key', (key: string | null) => {
    c.settings.setKey('brave', key?.trim() || null)
    return c.settings.get()
  })

  handle('providers:catalog', () => c.catalog)
  handle('providers:list', () => c.providers())
  handle('providers:update', (id: string, patch: { enabled?: boolean; model?: string; accountId?: string }) => {
    if (!c.catalog.some((p) => p.id === id)) throw new Error('Fournisseur inconnu')
    c.settings.setProvider(id, patch)
    c.router.reset(id)
    return c.providers()
  })
  handle('providers:set-key', (id: string, key: string | null) => {
    if (!c.catalog.some((p) => p.id === id)) throw new Error('Fournisseur inconnu')
    c.settings.setKey(id, key?.trim() || null)
    c.router.reset(id)
    return c.providers()
  })
  handle('providers:models', (id: string) => c.listProviderModels(id))
  handle('providers:test', (id: string) => c.testProvider(id))

  handle('sessions:list', () => c.sessions.list())
  handle('sessions:get', (id: string) => c.sessions.get(id))
  handle('sessions:create', (mode: RunMode) => c.sessions.create(c.settings.get().workspace || c.defaultWorkspace, mode === 'direct' ? 'direct' : 'mission'))
  handle('sessions:rename', (id: string, title: string) => c.sessions.rename(id, title))
  handle('sessions:delete', (id: string) => c.sessions.delete(id))
  handle('sessions:set-workspace', (id: string, workspace: string) => {
    const s = c.sessions.get(id)
    if (!s) return undefined
    s.workspace = workspace
    c.sessions.save(s)
    return s
  })

  handle('agent:send', (sessionId: string, text: string, mode: RunMode) => {
    const session = c.sessions.get(sessionId)
    if (!session) throw new Error('Conversation introuvable')
    if (!text.trim()) throw new Error('Message vide')
    // Lancement non bloquant : la progression arrive par événements « agent:event ».
    void c.runner.send(session, text.trim(), mode)
    return undefined
  })
  handle('agent:stop', (sessionId: string) => c.runner.stop(sessionId))
  handle('agent:is-running', (sessionId: string) => c.runner.isRunning(sessionId))

  handle('approvals:respond', (p: { id: string; approved: boolean; remember?: boolean; sessionId?: string; kind?: any }) =>
    c.policy.respond(p.id, p.approved, Boolean(p.remember), p.sessionId, p.kind)
  )

  handle('workspace:choose', async () => {
    const r = await dialog.showOpenDialog(win ?? (undefined as unknown as BrowserWindow), {
      title: 'Choisir le dossier de travail',
      properties: ['openDirectory', 'createDirectory']
    })
    if (r.canceled || r.filePaths.length === 0) return null
    const dir = r.filePaths[0]
    c.settingsPatch({ workspace: dir })
    return dir
  })
  handle('workspace:tree', (dir: string) => c.listTree(dir || c.settings.get().workspace || c.defaultWorkspace))
  handle('workspace:read', (path: string) => {
    if (!existsSync(path) || statSync(path).isDirectory()) throw new Error('Fichier introuvable')
    if (statSync(path).size > 2_000_000) throw new Error('Fichier trop volumineux pour l’aperçu')
    return readFileSync(path, 'utf8')
  })
  handle('workspace:open', (path: string) => shell.openPath(path))

  handle('processes:list', () => c.processes.list())
  handle('processes:logs', (id: string, tail?: number) => c.processes.logs(id, tail ?? 300))
  handle('processes:stop', (id: string) => c.processes.stop(id))

  handle('skills:list', () => c.skills.all())
  handle('skills:view', (name: string, file?: string) => c.skills.view(name, file))
  handle('skills:install', (repo: string) => c.skills.install(repo))
  handle('skills:remove', (name: string) => c.skills.remove(name))

  handle('memory:get', () => c.memory.snapshot())
  handle('memory:set', (target: 'agent' | 'user', content: string) => c.memory.write(target, content, 'replace'))

  handle('checkpoints:list', (sessionId: string) => c.checkpoints(sessionId))
  handle('checkpoints:restore', (sessionId: string, id: string) => Boolean(c.restore(sessionId, id)))
}

/** Limite ce que le renderer peut modifier dans les réglages. */
function sanitizeSettings(patch: Record<string, unknown>): Record<string, unknown> {
  const allowed: Record<string, unknown> = {}
  if (typeof patch.workspace === 'string') allowed.workspace = patch.workspace
  if (patch.approvalMode === 'ask' || patch.approvalMode === 'auto') allowed.approvalMode = patch.approvalMode
  if (typeof patch.qualityThreshold === 'number') allowed.qualityThreshold = Math.min(10, Math.max(1, Math.round(patch.qualityThreshold)))
  if (typeof patch.maxIterations === 'number') allowed.maxIterations = Math.min(10, Math.max(1, Math.round(patch.maxIterations)))
  if (patch.theme === 'light' || patch.theme === 'dark') allowed.theme = patch.theme
  if (patch.searchProvider === 'none' || patch.searchProvider === 'brave' || patch.searchProvider === 'searxng') allowed.searchProvider = patch.searchProvider
  if (typeof patch.searchEndpoint === 'string') allowed.searchEndpoint = patch.searchEndpoint.slice(0, 300)
  return allowed
}

app.whenReady().then(() => {
  initPaths({
    resources: isDev ? join(app.getAppPath(), 'resources') : process.resourcesPath,
    userData: join(app.getPath('userData'), 'data')
  })
  const defaultWorkspace = join(app.getPath('documents'), 'Cairn')
  container = createContainer({
    defaultWorkspace,
    onAgentEvent: (event: AgentEvent) => send('agent:event', event),
    onProcesses: (list) => send('processes:changed', list)
  })
  registerIpc(container)
  createWindow()

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})

app.on('before-quit', () => {
  container?.policy.cancelAll()
  void container?.processes.stopAll()
})
