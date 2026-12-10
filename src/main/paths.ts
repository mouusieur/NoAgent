// Emplacements des ressources (lecture seule) et des données utilisateur (lecture/écriture).
import { join } from 'node:path'

let resourceRoot = process.cwd()
let userRoot = join(process.cwd(), '.noagent-data')

export function initPaths(opts: { resources: string; userData: string }): void {
  resourceRoot = opts.resources
  userRoot = opts.userData
}

export const resourcePath = (...parts: string[]): string => join(resourceRoot, ...parts)
export const userPath = (...parts: string[]): string => join(userRoot, ...parts)
