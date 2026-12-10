// Orchestrateur multi-agents.
//  - Mode « direct » : une boucle exécutante, pour les demandes simples.
//  - Mode « mission » : Planner → (Executor → Reviewer /10 → correction)* pour chaque étape.
// La boucle qualité suit le cahier des charges : une étape n'est validée qu'à partir du seuil (9/10 par défaut).

import { randomUUID } from 'node:crypto'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { AgentEvent, AppSettings, ChatMessage, PlanStep, RunMode, Session } from '@shared/types'
import { toApiMessages, type ChatCompletionMessage } from '../providers/openai'
import type { ProviderRouter } from '../providers/router'
import type { Policy } from '../security/policy'
import type { Services, ToolContext, ToolRegistry } from '../tools/registry'
import { runAgentLoop, type LoopResult } from './loop'
import { executorPrompt, plannerPrompt, reviewerPrompt, type PromptContext } from './prompts'

export interface RunnerDeps {
  router: ProviderRouter
  registry: ToolRegistry
  policy: Policy
  services: Services
  settings(): AppSettings
  memory(): { agent: string; user: string }
  saveSession(session: Session): void
  emit(event: AgentEvent): void
}

const READ_ONLY_TOOLS = new Set(['read_file', 'list_dir', 'search_files', 'find_files', 'web_fetch', 'process_logs', 'process_list', 'skills_list', 'skill_view', 'run_command'])
const EXECUTOR_MAX_ITERATIONS = 40
const REVIEWER_MAX_ITERATIONS = 8
const MAX_PLAN_STEPS = 8

export interface Review {
  score: number
  passed: boolean
  issues: string[]
  feedback: string
}

export class AgentRunner {
  private running = new Map<string, AbortController>()

  constructor(private readonly deps: RunnerDeps) {}

  isRunning(sessionId: string): boolean {
    return this.running.has(sessionId)
  }

  stop(sessionId: string): void {
    this.running.get(sessionId)?.abort()
    this.deps.policy.cancelAll()
  }

  /** Lance un tour de conversation. Les événements sont diffusés via deps.emit. */
  async send(session: Session, text: string, mode: RunMode): Promise<void> {
    if (this.running.has(session.id)) throw new Error('Un agent travaille déjà dans cette conversation.')
    const controller = new AbortController()
    this.running.set(session.id, controller)
    session.mode = mode
    const userMsg: ChatMessage = { id: randomUUID(), role: 'user', content: text, createdAt: Date.now() }
    session.messages.push(userMsg)
    if (session.messages.length === 1) session.title = text.slice(0, 60).replace(/\s+/g, ' ').trim() || 'Nouvelle conversation'
    this.persist(session, userMsg)

    let stopped = false
    try {
      if (mode === 'direct') await this.runDirect(session, controller.signal)
      else await this.runMission(session, controller.signal)
      stopped = controller.signal.aborted
    } catch (err) {
      if (controller.signal.aborted) {
        stopped = true
      } else {
        const message = (err as Error).message
        this.info(session, `Erreur : ${message}`, 'error')
        this.deps.emit({ type: 'error', sessionId: session.id, message })
      }
    } finally {
      this.running.delete(session.id)
      this.deps.saveSession(session)
      this.deps.emit({ type: 'done', sessionId: session.id, stopped })
    }
  }

  private toolCtx(session: Session, signal: AbortSignal, depth = 0): ToolContext {
    return {
      sessionId: session.id,
      workspace: session.workspace,
      signal,
      policy: this.deps.policy,
      emit: this.deps.emit,
      services: this.deps.services,
      depth
    }
  }

  private promptContext(session: Session): PromptContext {
    const mem = this.deps.memory()
    const skills = this.deps.services.skills.list()
    return {
      workspace: session.workspace,
      platform: process.platform === 'win32' ? 'Windows' : process.platform,
      memoryAgent: mem.agent,
      memoryUser: mem.user,
      skillsIndex: skills.map((s) => `- ${s.name} : ${s.description}`).join('\n'),
      projectContext: readProjectContext(session.workspace),
      date: new Date().toLocaleDateString('fr-FR', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })
    }
  }

  private async runDirect(session: Session, signal: AbortSignal): Promise<void> {
    const messages: ChatCompletionMessage[] = [
      { role: 'system', content: executorPrompt(this.promptContext(session)) },
      ...toApiMessages(session.messages.filter((m) => m.role !== 'system'))
    ]
    await runAgentLoop({
      sessionId: session.id,
      messages,
      router: this.deps.router,
      registry: this.deps.registry,
      ctx: this.toolCtx(session, signal),
      signal,
      maxIterations: EXECUTOR_MAX_ITERATIONS,
      emit: this.deps.emit,
      onMessage: (m) => this.persist(session, m)
    })
  }

  private async runMission(session: Session, signal: AbortSignal): Promise<void> {
    const settings = this.deps.settings()
    const threshold = settings.qualityThreshold
    const goal = lastUserText(session)
    const pc = this.promptContext(session)

    // 1. Planification
    this.info(session, 'Planification de la mission…', 'info')
    const planText = await this.deps.router.chat({
      messages: [
        { role: 'system', content: plannerPrompt(MAX_PLAN_STEPS) },
        { role: 'user', content: `Objectif : ${goal}\n\nWorkspace : ${session.workspace}\nContenu du workspace :\n${listTop(session.workspace)}` }
      ],
      signal
    })
    const steps = parsePlan(planText.content, goal)
    session.plan = steps
    this.deps.emit({ type: 'plan', sessionId: session.id, steps })
    this.info(session, `Plan : ${steps.length} étape${steps.length > 1 ? 's' : ''}`, 'info')

    // 2. Exécution + revue par étape
    const validated: string[] = []
    for (let i = 0; i < steps.length; i++) {
      if (signal.aborted) return
      const step = steps[i]
      let feedback = ''
      let passed = false
      for (let attempt = 1; attempt <= settings.maxIterations; attempt++) {
        if (signal.aborted) return
        step.status = 'running'
        step.attempts = attempt
        this.deps.emit({ type: 'step', sessionId: session.id, index: i, status: 'running', attempt, title: step.title })

        const stepPrompt = [
          `Objectif global : ${goal}`,
          validated.length ? `Étapes déjà validées :\n${validated.join('\n')}` : '',
          `Étape ${i + 1}/${steps.length} : ${step.title}`,
          `Critère d'acceptation : ${step.acceptance}`,
          feedback ? `Retour du reviewer à corriger impérativement :\n${feedback}` : ''
        ]
          .filter(Boolean)
          .join('\n\n')
        const stepMsg: ChatMessage = {
          id: randomUUID(),
          role: 'user',
          content: stepPrompt,
          createdAt: Date.now(),
          meta: { kind: 'step', stepIndex: i }
        }
        session.messages.push(stepMsg)
        this.persist(session, stepMsg)
        this.deps.emit({ type: 'message', sessionId: session.id, message: stepMsg })

        const exec = await runAgentLoop({
          sessionId: session.id,
          messages: [
            { role: 'system', content: executorPrompt(pc) },
            { role: 'user', content: stepPrompt }
          ],
          router: this.deps.router,
          registry: this.deps.registry,
          ctx: this.toolCtx(session, signal),
          signal,
          maxIterations: EXECUTOR_MAX_ITERATIONS,
          emit: this.deps.emit,
          onMessage: (m) => this.persist(session, m)
        })
        if (signal.aborted) return

        const review = await this.review(session, signal, step, i, exec, threshold)
        step.score = review.score
        this.recordReview(session, i, review)
        this.deps.emit({ type: 'review', sessionId: session.id, index: i, score: review.score, passed: review.passed, feedback: review.feedback })

        if (review.score >= threshold) {
          passed = true
          step.status = 'passed'
          validated.push(`- ${step.title} (${review.score}/10) : ${summarize(exec.finalText)}`)
          this.deps.emit({ type: 'step', sessionId: session.id, index: i, status: 'passed', attempt, title: step.title })
          break
        }
        feedback = [review.feedback, ...review.issues.map((x) => `- ${x}`)].filter(Boolean).join('\n')
        this.info(session, `Étape ${i + 1} : ${review.score}/10, nouvelle tentative (${attempt}/${settings.maxIterations})`, 'info')
      }
      if (!passed) {
        step.status = 'failed'
        validated.push(`- ${step.title} : NON VALIDÉE après ${step.attempts} tentatives`)
        this.deps.emit({ type: 'step', sessionId: session.id, index: i, status: 'failed', attempt: step.attempts, title: step.title })
      }
      session.plan = steps
      this.deps.saveSession(session)
    }

    // 3. Bilan
    const lines = steps.map((s, i) => `${i + 1}. ${s.title} — ${s.status === 'passed' ? `validée ${s.score}/10` : `non validée (${s.score ?? 0}/10)`}`)
    const allOk = steps.every((s) => s.status === 'passed')
    const report = `**Bilan de la mission** ${allOk ? '— toutes les étapes sont validées.' : '— certaines étapes restent à reprendre.'}\n\n${lines.join('\n')}`
    const reportMsg: ChatMessage = { id: randomUUID(), role: 'assistant', content: report, createdAt: Date.now(), meta: { kind: 'info' } }
    session.messages.push(reportMsg)
    this.persist(session, reportMsg)
    this.deps.emit({ type: 'message', sessionId: session.id, message: reportMsg })
  }

  /** Reviewer : relecture en lecture seule, renvoie une note /10 justifiée. */
  private async review(session: Session, signal: AbortSignal, step: PlanStep, index: number, exec: LoopResult, threshold: number): Promise<Review> {
    const transcript = exec.toolLog
      .map((t) => `[${t.ok ? 'ok' : 'ECHEC'}] ${t.name}(${t.args.slice(0, 300)})\n${t.output.slice(0, 1200)}`)
      .join('\n---\n')
      .slice(-10_000)
    const result = await runAgentLoop({
      sessionId: session.id,
      messages: [
        { role: 'system', content: reviewerPrompt(threshold) },
        {
          role: 'user',
          content: `Étape ${index + 1} : ${step.title}\nCritère : ${step.acceptance}\n\nRéponse finale de l'agent :\n${exec.finalText.slice(0, 4000)}\n\nJournal des outils :\n${transcript || '(aucun outil appelé)'}\n\nVérifie l'état réel si nécessaire, puis réponds en JSON.`
        }
      ],
      router: this.deps.router,
      registry: this.deps.registry,
      ctx: this.toolCtx(session, signal, 1),
      signal,
      maxIterations: REVIEWER_MAX_ITERATIONS,
      quiet: true,
      toolFilter: (name) => READ_ONLY_TOOLS.has(name),
      emit: this.deps.emit
    })
    return parseReview(result.finalText, threshold)
  }

  private recordReview(session: Session, index: number, review: Review): void {
    const m: ChatMessage = {
      id: randomUUID(),
      role: 'assistant',
      content: `Reviewer — étape ${index + 1} : **${review.score}/10** ${review.passed ? '✔' : '✖'}\n\n${review.feedback}${review.issues.length ? `\n\nPoints relevés :\n${review.issues.map((x) => `- ${x}`).join('\n')}` : ''}`,
      createdAt: Date.now(),
      meta: { kind: 'review', score: review.score, stepIndex: index }
    }
    session.messages.push(m)
    this.persist(session, m)
    this.deps.emit({ type: 'message', sessionId: session.id, message: m })
  }

  private info(session: Session, content: string, kind: 'info' | 'error'): void {
    const m: ChatMessage = { id: randomUUID(), role: 'assistant', content, createdAt: Date.now(), meta: { kind } }
    session.messages.push(m)
    this.persist(session, m)
    this.deps.emit({ type: 'message', sessionId: session.id, message: m })
  }

  private persist(session: Session, m: ChatMessage): void {
    if (!session.messages.some((x) => x.id === m.id)) session.messages.push(m)
    session.updatedAt = Date.now()
    this.deps.saveSession(session)
  }
}

function lastUserText(session: Session): string {
  for (let i = session.messages.length - 1; i >= 0; i--) {
    const m = session.messages[i]
    if (m.role === 'user' && !m.meta) return m.content
  }
  return ''
}

function summarize(text: string): string {
  const one = text.replace(/\s+/g, ' ').trim()
  return one.length > 400 ? `${one.slice(0, 400)}…` : one
}

function listTop(workspace: string): string {
  if (!workspace || !existsSync(workspace)) return '(workspace non défini)'
  try {
    return readdirSync(workspace, { withFileTypes: true })
      .slice(0, 60)
      .map((e) => `${e.isDirectory() ? '[dir] ' : ''}${e.name}`)
      .join('\n')
  } catch {
    return '(illisible)'
  }
}

function readProjectContext(workspace: string): string {
  for (const name of ['AGENTS.md', 'CLAUDE.md', 'README.md']) {
    const p = join(workspace, name)
    if (workspace && existsSync(p)) {
      try {
        return readFileSync(p, 'utf8').slice(0, 4000)
      } catch {
        /* ignore */
      }
    }
  }
  return ''
}

/** Extrait le premier objet JSON d'un texte (les modèles ajoutent parfois du texte autour). */
export function extractJson<T>(text: string): T | undefined {
  const start = text.indexOf('{')
  const end = text.lastIndexOf('}')
  if (start < 0 || end <= start) return undefined
  try {
    return JSON.parse(text.slice(start, end + 1)) as T
  } catch {
    return undefined
  }
}

export function parsePlan(text: string, goal: string): PlanStep[] {
  const data = extractJson<{ steps?: Array<{ title?: string; acceptance?: string }> }>(text)
  const steps = (data?.steps ?? [])
    .filter((s) => s && s.title)
    .slice(0, MAX_PLAN_STEPS)
    .map((s) => ({
      title: String(s.title).slice(0, 200),
      acceptance: String(s.acceptance ?? 'La tâche est accomplie et vérifiée.').slice(0, 400),
      status: 'pending' as const,
      attempts: 0
    }))
  if (steps.length > 0) return steps
  // Repli : une seule étape couvrant l'objectif entier.
  return [{ title: goal.slice(0, 200) || 'Objectif', acceptance: 'L’objectif est atteint et vérifié.', status: 'pending', attempts: 0 }]
}

export function parseReview(text: string, threshold: number): Review {
  const data = extractJson<Partial<Review>>(text)
  if (!data || typeof data.score !== 'number') {
    return { score: 0, passed: false, issues: ['Relecture illisible'], feedback: 'Le reviewer n’a pas pu noter l’étape. Refaire l’étape en vérifiant explicitement le critère d’acceptation.' }
  }
  const score = Math.max(0, Math.min(10, Math.round(data.score)))
  return {
    score,
    passed: score >= threshold,
    issues: Array.isArray(data.issues) ? data.issues.map(String).slice(0, 10) : [],
    feedback: String(data.feedback ?? '')
  }
}
