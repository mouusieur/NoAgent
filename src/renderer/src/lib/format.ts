const rtf = new Intl.RelativeTimeFormat('fr', { numeric: 'auto' })

export function timeAgo(ts: number): string {
  const diff = (ts - Date.now()) / 1000
  const abs = Math.abs(diff)
  if (abs < 60) return rtf.format(Math.round(diff), 'second')
  if (abs < 3600) return rtf.format(Math.round(diff / 60), 'minute')
  if (abs < 86400) return rtf.format(Math.round(diff / 3600), 'hour')
  return rtf.format(Math.round(diff / 86400), 'day')
}

export function bytes(n: number): string {
  if (n < 1024) return `${n} o`
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} Ko`
  return `${(n / 1024 / 1024).toFixed(1)} Mo`
}

/** Résumé court des arguments d'un outil pour l'affichage. */
export function argsSummary(name: string, rawArgs: string): string {
  try {
    const a = JSON.parse(rawArgs || '{}') as Record<string, unknown>
    const pick = a.path ?? a.command ?? a.pattern ?? a.url ?? a.query ?? a.name ?? a.repo ?? a.task ?? a.glob ?? a.target ?? a.id ?? a.from
    if (name === 'edit_file' && a.path) return `${String(a.path)}`
    return pick !== undefined ? String(pick).replace(/\s+/g, ' ').slice(0, 140) : ''
  } catch {
    return rawArgs.slice(0, 120)
  }
}

export const TOOL_LABEL: Record<string, string> = {
  read_file: 'Lecture',
  write_file: 'Écriture',
  edit_file: 'Modification',
  list_dir: 'Dossier',
  make_dir: 'Création de dossier',
  move_path: 'Déplacement',
  delete_path: 'Corbeille',
  search_files: 'Recherche',
  find_files: 'Recherche de fichiers',
  run_command: 'Commande',
  start_process: 'Processus',
  process_logs: 'Logs',
  process_stop: 'Arrêt',
  process_list: 'Processus',
  web_fetch: 'Page web',
  web_search: 'Recherche web',
  memory_read: 'Mémoire',
  memory_write: 'Mémoire',
  skills_list: 'Skills',
  skill_view: 'Skill',
  skill_install: 'Installation de skill',
  skill_create: 'Création de skill',
  delegate_task: 'Sous-agent'
}
