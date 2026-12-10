// Réglages de l'application et secrets (clés API chiffrées via safeStorage quand disponible).
import { safeStorage } from 'electron'
import { DEFAULT_SETTINGS, type AppSettings, type ProviderSettings } from '@shared/types'
import { userPath } from '../paths'
import { readJson, writeJson } from './json'
import { resourcePath } from '../paths'
import type { ProviderDef } from '@shared/types'
import { readFileSync } from 'node:fs'

type SecretRecord = { encrypted: boolean; value: string }

export class SettingsStore {
  private settings: AppSettings
  private secrets: Record<string, SecretRecord>
  private usage: Record<string, { day: string; count: number }>

  constructor() {
    this.settings = { ...DEFAULT_SETTINGS, ...readJson<Partial<AppSettings>>(userPath('settings.json'), {}) }
    this.secrets = readJson<Record<string, SecretRecord>>(userPath('secrets.json'), {})
    this.usage = readJson(userPath('usage.json'), {})
  }

  get(): AppSettings {
    return structuredClone({ ...this.settings, hasBraveKey: Boolean(this.secrets.brave) })
  }

  patch(patch: Partial<AppSettings>): AppSettings {
    const { hasBraveKey: _ignored, ...rest } = patch
    this.settings = { ...this.settings, ...rest }
    writeJson(userPath('settings.json'), this.settings)
    return this.get()
  }

  providerSettings(id: string): ProviderSettings | undefined {
    const s = this.settings.providers[id]
    return s ? { ...s, hasKey: Boolean(this.secrets[id]) } : undefined
  }

  setProvider(id: string, patch: Partial<Omit<ProviderSettings, 'hasKey'>>): void {
    const current = this.settings.providers[id] ?? { enabled: false, model: '', hasKey: false }
    this.settings.providers[id] = { ...current, ...patch }
    writeJson(userPath('settings.json'), this.settings)
  }

  /** Enregistre (ou supprime si vide) une clé. Chiffrée si le système le permet. */
  setKey(id: string, key: string | null): void {
    if (!key) {
      delete this.secrets[id]
    } else if (safeStorage.isEncryptionAvailable()) {
      this.secrets[id] = { encrypted: true, value: safeStorage.encryptString(key).toString('base64') }
    } else {
      this.secrets[id] = { encrypted: false, value: key }
    }
    writeJson(userPath('secrets.json'), this.secrets)
  }

  getKey(id: string): string | undefined {
    const rec = this.secrets[id]
    if (!rec) return undefined
    if (!rec.encrypted) return rec.value
    try {
      return safeStorage.decryptString(Buffer.from(rec.value, 'base64'))
    } catch {
      return undefined
    }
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
