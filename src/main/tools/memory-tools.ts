// Mémoire persistante (MEMORY.md = notes de l'agent, USER.md = préférences de l'utilisateur).
import { str, type Tool } from './registry'

const memoryRead: Tool = {
  name: 'memory_read',
  description: 'Lit la mémoire persistante. target="agent" (notes de l’agent) ou "user" (profil de l’utilisateur).',
  parameters: {
    type: 'object',
    properties: { target: { type: 'string', enum: ['agent', 'user'] } },
    required: ['target']
  },
  concurrent: true,
  async run(args, ctx) {
    const target = str(args, 'target') === 'user' ? 'user' : 'agent'
    return ctx.services.memory.read(target) || '(vide)'
  }
}

const memoryWrite: Tool = {
  name: 'memory_write',
  description:
    'Écrit dans la mémoire persistante. Garder les entrées courtes et utiles (préférences, conventions du projet, faits stables). mode="append" ajoute, "replace" remplace tout.',
  parameters: {
    type: 'object',
    properties: {
      target: { type: 'string', enum: ['agent', 'user'] },
      content: { type: 'string' },
      mode: { type: 'string', enum: ['append', 'replace'] }
    },
    required: ['target', 'content']
  },
  async run(args, ctx) {
    const target = str(args, 'target') === 'user' ? 'user' : 'agent'
    const mode = str(args, 'mode', false) === 'replace' ? 'replace' : 'append'
    ctx.services.memory.write(target, str(args, 'content'), mode)
    return `Mémoire ${target} mise à jour (${mode}).`
  }
}

export const memoryTools = [memoryRead, memoryWrite]
