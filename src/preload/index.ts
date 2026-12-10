// Pont sécurisé : expose uniquement l'API typée (contextIsolation activé, pas de Node dans le renderer).
import { contextBridge, ipcRenderer } from 'electron'
import type { CairnApi } from '@shared/api'
import type { AgentEvent, ProcessInfo } from '@shared/types'

const subscribe = <T>(channel: string, cb: (payload: T) => void) => {
  const listener = (_e: Electron.IpcRendererEvent, payload: T) => cb(payload)
  ipcRenderer.on(channel, listener)
  return () => ipcRenderer.removeListener(channel, listener)
}

const api: CairnApi = {
  app: { info: () => ipcRenderer.invoke('app:info') },
  window: {
    minimize: () => ipcRenderer.send('window:minimize'),
    toggleMaximize: () => ipcRenderer.send('window:toggle-maximize'),
    close: () => ipcRenderer.send('window:close')
  },
  settings: {
    get: () => ipcRenderer.invoke('settings:get'),
    update: (patch) => ipcRenderer.invoke('settings:update', patch),
    setBraveKey: (key) => ipcRenderer.invoke('settings:set-brave-key', key)
  },
  providers: {
    catalog: () => ipcRenderer.invoke('providers:catalog'),
    list: () => ipcRenderer.invoke('providers:list'),
    update: (id, patch) => ipcRenderer.invoke('providers:update', id, patch),
    setKey: (id, key) => ipcRenderer.invoke('providers:set-key', id, key),
    models: (id) => ipcRenderer.invoke('providers:models', id),
    test: (id) => ipcRenderer.invoke('providers:test', id)
  },
  sessions: {
    list: () => ipcRenderer.invoke('sessions:list'),
    get: (id) => ipcRenderer.invoke('sessions:get', id),
    create: (mode) => ipcRenderer.invoke('sessions:create', mode),
    rename: (id, title) => ipcRenderer.invoke('sessions:rename', id, title),
    delete: (id) => ipcRenderer.invoke('sessions:delete', id),
    setWorkspace: (id, workspace) => ipcRenderer.invoke('sessions:set-workspace', id, workspace)
  },
  agent: {
    send: (sessionId, text, mode) => ipcRenderer.invoke('agent:send', sessionId, text, mode),
    stop: (sessionId) => ipcRenderer.invoke('agent:stop', sessionId),
    isRunning: (sessionId) => ipcRenderer.invoke('agent:is-running', sessionId),
    onEvent: (cb) => subscribe<AgentEvent>('agent:event', cb)
  },
  approvals: {
    respond: (id, approved, remember, sessionId, kind) => ipcRenderer.invoke('approvals:respond', { id, approved, remember, sessionId, kind })
  },
  workspace: {
    choose: () => ipcRenderer.invoke('workspace:choose'),
    tree: (dir) => ipcRenderer.invoke('workspace:tree', dir),
    read: (path) => ipcRenderer.invoke('workspace:read', path),
    open: (path) => ipcRenderer.invoke('workspace:open', path)
  },
  processes: {
    list: () => ipcRenderer.invoke('processes:list'),
    logs: (id, tail) => ipcRenderer.invoke('processes:logs', id, tail),
    stop: (id) => ipcRenderer.invoke('processes:stop', id),
    onChange: (cb) => subscribe<ProcessInfo[]>('processes:changed', cb)
  },
  skills: {
    list: () => ipcRenderer.invoke('skills:list'),
    view: (name, file) => ipcRenderer.invoke('skills:view', name, file),
    install: (repo) => ipcRenderer.invoke('skills:install', repo),
    remove: (name) => ipcRenderer.invoke('skills:remove', name)
  },
  memory: {
    get: () => ipcRenderer.invoke('memory:get'),
    set: (target, content) => ipcRenderer.invoke('memory:set', target, content)
  },
  checkpoints: {
    list: (sessionId) => ipcRenderer.invoke('checkpoints:list', sessionId),
    restore: (sessionId, id) => ipcRenderer.invoke('checkpoints:restore', sessionId, id)
  }
}

contextBridge.exposeInMainWorld('cairn', api)
