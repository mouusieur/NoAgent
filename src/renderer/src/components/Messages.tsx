import { useState } from 'react'
import { motion, AnimatePresence } from 'motion/react'
import { ChevronDown, FilePlus2, FileText, FolderSearch, Globe, Loader2, Plug, Puzzle, Search, Terminal, Brain, Bot, CheckCircle2, XCircle, Pencil, Trash2, FolderPlus, Play } from 'lucide-react'
import type { ChatMessage, PlanStep } from '@shared/types'
import { Md } from './Markdown'
import { argsSummary, TOOL_LABEL } from '../lib/format'

export interface ToolState {
  callId: string
  name: string
  args: string
  status: 'running' | 'ok' | 'fail'
  output?: string
}

const ICONS: Record<string, React.ComponentType<{ size?: number; strokeWidth?: number }>> = {
  read_file: FileText,
  write_file: FilePlus2,
  edit_file: Pencil,
  list_dir: FolderSearch,
  make_dir: FolderPlus,
  move_path: FileText,
  delete_path: Trash2,
  search_files: Search,
  find_files: Search,
  run_command: Terminal,
  start_process: Play,
  process_logs: Terminal,
  process_stop: XCircle,
  process_list: Plug,
  web_fetch: Globe,
  web_search: Globe,
  memory_read: Brain,
  memory_write: Brain,
  skills_list: Puzzle,
  skill_view: Puzzle,
  skill_install: Puzzle,
  skill_create: Puzzle,
  delegate_task: Bot
}

export function ToolCard({ name, args, status, output }: { name: string; args: string; status: ToolState['status']; output?: string }) {
  const [open, setOpen] = useState(false)
  const Icon = ICONS[name] ?? Terminal
  const cls = status === 'running' ? 'running' : status === 'ok' ? 'ok' : 'fail'
  const summary = argsSummary(name, args)
  return (
    <div className={`tool ${cls}`}>
      <button className="tool-head" onClick={() => output && setOpen((o) => !o)} aria-expanded={open} disabled={!output}>
        <span className="tool-ico" aria-hidden>
          {status === 'running' ? <Loader2 size={15} className="spin" /> : <Icon size={15} strokeWidth={2.2} />}
        </span>
        <span style={{ display: 'grid', minWidth: 0, flex: 1 }}>
          <span style={{ fontSize: 12, color: 'var(--muted)', fontWeight: 600 }}>{TOOL_LABEL[name] ?? name}</span>
          <span className="tool-name">{name}</span>
        </span>
        <span className="tool-args">{summary}</span>
        {status === 'running' && <span className="badge sun">en cours</span>}
        {status === 'ok' && <CheckCircle2 size={18} color="var(--ink)" aria-label="réussi" />}
        {status === 'fail' && <span className="badge ember">erreur</span>}
        {output && <ChevronDown size={16} style={{ transform: open ? 'rotate(180deg)' : 'none', transition: 'transform 200ms' }} />}
      </button>
      <AnimatePresence initial={false}>
        {open && output && (
          <motion.pre
            className="tool-body"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.22 }}
          >
            {output}
          </motion.pre>
        )}
      </AnimatePresence>
    </div>
  )
}

export function ReviewCard({ content, score }: { content: string; score?: number }) {
  const passed = (score ?? 0) >= 9
  return (
    <div className={`review ${passed ? 'passed' : 'failed'}`}>
      <div className="row" style={{ alignItems: 'center', marginBottom: 6 }}>
        <span className="badge">Reviewer</span>
        <span className="spacer" />
        <span className="score">
          {score ?? 0}
          <small>/10</small>
        </span>
      </div>
      <Md>{content.replace(/^Reviewer[^\n]*\n\n?/, '')}</Md>
    </div>
  )
}

export function Thinking() {
  return (
    <div className="typing" aria-label="L'agent réfléchit">
      <i />
      <i />
      <i />
    </div>
  )
}

export function PlanBar({ steps, currentIndex }: { steps: PlanStep[]; currentIndex?: number }) {
  const done = steps.filter((s) => s.status === 'passed').length
  const current = steps[currentIndex ?? steps.findIndex((s) => s.status === 'running')]
  return (
    <div className="plan enter">
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <strong>
          Plan · {done}/{steps.length} validées
        </strong>
        {current && <span className="badge sun">{current.title.slice(0, 60)}</span>}
      </div>
      <div className="plan-steps" role="img" aria-label={`Progression : ${done} sur ${steps.length}`}>
        {steps.map((s, i) => (
          <motion.div
            key={i}
            className={`plan-seg ${s.status}`}
            title={`${i + 1}. ${s.title}${s.score !== undefined ? ` — ${s.score}/10` : ''}`}
            initial={{ scaleX: 0.6, opacity: 0.4 }}
            animate={{ scaleX: 1, opacity: 1 }}
            transition={{ type: 'spring', stiffness: 300, damping: 22, delay: i * 0.04 }}
          />
        ))}
      </div>
      <div style={{ display: 'grid', gap: 4 }}>
        {steps.map((s, i) => (
          <div key={i} className="plan-item">
            <span aria-hidden style={{ width: 18, textAlign: 'center' }}>
              {s.status === 'passed' ? '✔' : s.status === 'failed' ? '✖' : s.status === 'running' ? '…' : '○'}
            </span>
            <span style={{ flex: 1, opacity: s.status === 'pending' ? 0.55 : 1 }}>
              {i + 1}. {s.title}
            </span>
            {s.score !== undefined && <span className="mono" style={{ fontSize: 12 }}>{s.score}/10</span>}
          </div>
        ))}
      </div>
    </div>
  )
}

interface Props {
  message: ChatMessage
  toolMessages: Map<string, ChatMessage>
  liveTools: Map<string, ToolState>
}

export function MessageView({ message, toolMessages, liveTools }: Props) {
  const kind = message.meta?.kind
  if (message.role === 'user' && kind === 'step') {
    return (
      <div className="step-divider enter">
        <span>Étape {(message.meta?.stepIndex ?? 0) + 1}</span>
      </div>
    )
  }
  if (message.role === 'user') {
    return (
      <div className="msg user enter">
        <div className="bubble" style={{ whiteSpace: 'pre-wrap' }}>
          {message.content}
        </div>
      </div>
    )
  }
  if (message.role === 'assistant' && kind === 'review') {
    return (
      <div className="enter">
        <ReviewCard content={message.content} score={message.meta?.score} />
      </div>
    )
  }
  if (message.role === 'assistant' && (kind === 'error' || kind === 'info')) {
    return (
      <div className={`notice ${kind === 'error' ? 'error' : 'info'} enter`}>
        <Md>{message.content}</Md>
      </div>
    )
  }
  if (message.role === 'assistant') {
    return (
      <div className="msg assistant enter">
        {message.content && (
          <div className="bubble">
            <Md>{message.content}</Md>
          </div>
        )}
        {message.tool_calls?.map((call) => {
          const result = toolMessages.get(call.id)
          const live = liveTools.get(call.id)
          const status: ToolState['status'] = result ? (result.meta?.ok === false ? 'fail' : 'ok') : live?.status ?? 'running'
          return <ToolCard key={call.id} name={call.function.name} args={call.function.arguments} status={status} output={result?.content ?? live?.output} />
        })}
      </div>
    )
  }
  return null
}

export function StreamingBubble({ text }: { text: string }) {
  return (
    <div className="msg assistant enter">
      <div className="bubble">
        <div className="caret">
          <Md>{text}</Md>
        </div>
      </div>
    </div>
  )
}
