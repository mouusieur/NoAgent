// Réglages de l'application et compteurs d'usage. NoAgent n'utilise aucune clé API :
// le catalogue ne contient que des fournisseurs sans compte ni clé (voir resources/providers.json).
import { DEFAULT_SETTINGS, type AppSettings, type ProviderSettings, type ProviderDef } from '@shared/types'
import { readFileSync } from 'node:fs'
import { userPath, resourcePath } from '../paths'
import { readJson, writeJson } from './json'

export class SettingsStore {
  private settings: AppSettings
  private usage: Record<string, { day: string; count: number }>

  constructor() {
    this.settings = { ...DEFAULT_SETTINGS, ...readJson<Partial<AppSettings>>(userPath('settings.json'), {}) }
    this.usage = readJson(userPath('usage.json'), {})
  }

  get(): AppSettings {
    return structuredClone(this.settings)
  }

  patch(patch: Partial<AppSettings>): AppSettings {
    this.settings = { ...this.settings, ...patch }
    writeJson(userPath('settings.json'), this.settings)
    return this.get()
  }

  providerSettings(id: string): ProviderSettings | undefined {
    const s = this.settings.providers[id]
    return s ? { ...s } : undefined
  }

  setProvider(id: string, patch: Partial<ProviderSettings>): void {
    const current = this.settings.providers[id] ?? { enabled: false, model: '' }
    this.settings.providers[id] = { ...current, ...patch }
    writeJson(userPath('settings.json'), this.settings)
  }

  getUsage(): Record<string, { day: string; count: number }> {
    return this.usage
  }

  saveUsage(id: string, usage: { day: string; count: number }): void {
    this.usage[id] = usage
    writeJson(userPath('usage.json'), this.usage)
  }
}

/** Catalogue des fournisseurs embarqué (resources/providers.json). */
export function loadCatalog(): ProviderDef[] {
  const raw = JSON.parse(readFileSync(resourcePath('providers.json'), 'utf8')) as { providers: ProviderDef[] }
  return raw.providers
}
