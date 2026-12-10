// Assemble le registre d'outils complet de NoAgent.
import { ToolRegistry } from './registry'
import { fsTools } from './fs-tools'
import { shellTools } from './shell-tools'
import { webTools } from './web-tools'
import { memoryTools } from './memory-tools'
import { skillTools } from './skill-tools'
import { delegateTool } from './delegate-tool'

export function createRegistry(): ToolRegistry {
  const registry = new ToolRegistry()
  registry.register(...fsTools, ...shellTools, ...webTools, ...memoryTools, ...skillTools, delegateTool)
  return registry
}
