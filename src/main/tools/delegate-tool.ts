// Délégation à un sous-agent isolé : outil réservé à l'agent principal, exécutable en parallèle.
import { str, type Tool } from './registry'

export const delegateTool: Tool = {
  name: 'delegate_task',
  description:
    'Confie une sous-tâche isolée à un sous-agent (contexte propre, outils complets sauf délégation). Plusieurs appels dans le même tour s’exécutent en parallèle. Renvoie le résumé du sous-agent.',
  parameters: {
    type: 'object',
    properties: { task: { type: 'string', description: 'Tâche autonome, avec tout le contexte nécessaire' } },
    required: ['task']
  },
  concurrent: true,
  mainOnly: true,
  async run(args, ctx) {
    if (ctx.depth > 0) throw new Error('Un sous-agent ne peut pas en déléguer d’autres.')
    return ctx.services.delegate(str(args, 'task'), ctx)
  }
}
