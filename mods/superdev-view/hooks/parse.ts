import type { EventLog, LogEntry, Slice, TraceRecord } from '../types'

export const header = (ledger: string, name: string): string =>
  new RegExp(`^\\*\\*${name}:\\*\\*\\s*(.*)$`, 'm').exec(ledger)?.[1]?.trim() ?? ''

// The Minor queue (ADR 0174): the slice ids under `**Minors:**`, one bullet each; empty for a ledger with no such line.
export const queuedMinors = (ledger: string): string[] => {
  const lines = ledger.split('\n')
  const at = lines.findIndex(l => l.startsWith('**Minors:**'))
  if (at < 0) return []
  const out: string[] = []
  for (let i = at + 1; i < lines.length && lines[i]!.startsWith('- '); i++) out.push(lines[i]!.slice(2).trim())
  return out
}

// Slice table rows: | id | issue | title | type | depends-on | status | range |
// scope.js writes an in-cell `|` as `\|`, so a row splits only on an unescaped `|` and each cell
// unescapes, as scope.js's own splitRow does.
export const slices = (ledger: string): Slice[] =>
  ledger
    .split('\n')
    .filter(l => l.startsWith('|') && !/^\|\s*(id|-+)\s*\|/.test(l))
    .map(l => l.split(/(?<!\\)\|/).slice(1, -1).map(c => c.trim().replace(/\\\|/g, '|')))
    .filter(c => c.length >= 6)
    .map(c => ({ id: c[0] ?? '', title: c[2] ?? '', status: c[5] ?? '' }))

// The records of a `trace.jsonl` the event log reads, oldest first: each line that parses to an object with a `ts`
// that reads as a time, a string `slice`, and a `kind` of `step` or `run`. Every other line is skipped: a torn line,
// a line that is no object, a `start` or `docs-restart` record, and a kind this mod does not know.
export const parseTrace = (text: string): TraceRecord[] => {
  const out: TraceRecord[] = []
  for (const line of text.split('\n')) {
    let r: unknown
    try {
      r = JSON.parse(line)
    } catch {
      continue
    }
    if (r === null || typeof r !== 'object' || Array.isArray(r)) continue
    const o = r as Record<string, unknown>
    const at = typeof o.ts === 'string' ? Date.parse(o.ts) : NaN
    if (Number.isNaN(at) || typeof o.slice !== 'string') continue
    const str = (k: string) => (typeof o[k] === 'string' ? (o[k] as string) : '')
    if (o.kind === 'step') out.push({ kind: 'step', at, slice: o.slice, op: str('op'), name: str('name') })
    else if (o.kind === 'run') out.push({ kind: 'run', at, slice: o.slice, run: str('run'), outcome: str('outcome') })
  }
  return out
}

// A closed scope's close time: its last `step` record's time, the wrap-up step's clear; null with no step record.
export const closedAt = (records: TraceRecord[]): number | null => records.filter(r => r.kind === 'step').at(-1)?.at ?? null

// DoD progress by the note rule (plugin/references/dod-ticks.md, ADR 0247, INV-0190): every checklist line counts
// toward the total, and a line is done only when its verdict note is `met:` or `accepted:`, whatever its checkbox
// shows. The note label is read as plugin/lib/dod-line.js reads it: the tagged and the untagged form each at its
// leftmost boundary, the reading with the shorter criterion winning, the label matched whole, and `[^\n\r]` standing
// for every `.` so a U+2028 or U+2029 inside a line is text. The mod installs from its own folder and cannot require
// plugin/lib/, so it carries the reading itself; hooks/dod-fixtures.ts pins it to the lines scope.js writes, and
// tests/scope-dod-line.test.js asserts DOD_TAG and DOD_LABEL match dod-line.js's tag and verdict patterns.
const DOD_TAG = '(?:(?:scope|docs) \\([^,()\\n\\r]+\\)|scope|docs|(?:#?\\d+|[A-Z][A-Z0-9_]*-\\d+)(?:,\\s*(?:#?\\d+|[A-Z][A-Z0-9_]*-\\d+))*)'
const DOD_LABEL = '(met|not met|ceiling|accepted)'
const DOD_NOTE_TAGGED = new RegExp(`^([^\\n\\r]+?) — ${DOD_TAG} — ${DOD_LABEL}: ([^\\n\\r]*)$`)
const DOD_NOTE_UNTAGGED = new RegExp(`^([^\\n\\r]+?) — ${DOD_LABEL}: ([^\\n\\r]*)$`)
export const progress = (md: string) => {
  const labels = md.split(/\r?\n/).map(l => /^\s*- \[[ xX]\]\s*([^\n\r]*)$/.exec(l)?.[1]).filter((r): r is string => r !== undefined)
    .map(r => {
      const tagged = DOD_NOTE_TAGGED.exec(r)
      const untagged = DOD_NOTE_UNTAGGED.exec(r)
      const read = tagged && untagged && untagged[1]!.length < tagged[1]!.length ? untagged : (tagged ?? untagged)
      // A label with no text after it is no note.
      return read?.[3]?.trim() ? read[2] : undefined
    })
  return {
    done: labels.filter(l => l === 'met' || l === 'accepted').length,
    total: labels.length,
  }
}

// One YAML frontmatter field's value, unquoted; '' when the file has no frontmatter or no such key.
const fmField = (md: string, k: string) => {
  const fm = /^---\r?\n([\s\S]*?)\r?\n---/.exec(md)?.[1] ?? ''
  return (new RegExp(`^${k}:\\s*(.*)$`, 'm').exec(fm)?.[1] ?? '').trim().replace(/^["']|["']$/g, '')
}

// A brainstorm intent: its `# ` heading (without the `Intent: ` prefix), its `**Status: …**` line, and
// whether it is a draft, which only its frontmatter's `status: draft` makes it (ADR 0112, INV-0110).
export const intent = (name: string, md: string) => ({
  name,
  title: (/^#\s+(.*)$/m.exec(md)?.[1] ?? name).replace(/^Intent:\s*/i, '').trim(),
  status: (/^\*\*Status:\s*([^*]*?)\.?\*\*/m.exec(md)?.[1] ?? '').trim(),
  isDraft: fmField(md, 'status') === 'draft',
})

// A staged KB page's frontmatter `title` and `action`.
export const frontmatter = (md: string) => ({ title: fmField(md, 'title'), action: fmField(md, 'action') || 'upsert' })

// --- the event log (ADR 0141): what happened in a scope run, read from its ledger and run trace alone ---

const CHAIN = ['plan', 'implement', 'review', 'document', 'submit', 'ship', 'verify-ship', 'wrap-up']
const WAIT_MS = 60e3
// The slice statuses of a slice whose work runs.
const ACTIVE = new Set(['in-progress', 'in-review'])

type Command = Extract<LogEntry, { kind: 'command' }>
type Group = Extract<LogEntry, { kind: 'slice' }>

// Commands: each `step` record with `op` `set` starts its named command, and the open command ends at its `step`
// clear, its `step` block (a stopped command), or the next `step` set; each end draws a `commandEnd` entry, and a clear
// or block with no open command draws nothing. Slices: a slice's group sits where its first `run` record falls, and a
// slice the ledger lists with no `run` record sits after every placed group, in ledger order. A group is its header
// alone: its mark and its running state come from the ledger's current slice status, its time runs from its first to
// its last `run` record, or to now while the slice runs, and it counts its `path` runs and its `full` runs (the suite)
// by outcome. `running` counts the slices the ledger reads `in-progress` or `in-review`.
export const eventLog = (ledger: string, records: TraceRecord[], now: number): EventLog => {
  const entries: LogEntry[] = []
  const commands: Command[] = []
  let open: Command | null = null
  let lastEnd: number | null = null
  const close = (at: number, isBlocked = false) => {
    if (!open) return
    open.ms = at - open.at
    open.isDone = true
    open.isBlocked = isBlocked
    entries.push({ kind: 'commandEnd', at, name: open.name, ms: open.ms, isBlocked })
    lastEnd = at
    open = null
  }
  const begin = (at: number, name: string) => {
    close(at)
    if (lastEnd !== null && at - lastEnd >= WAIT_MS) entries.push({ kind: 'wait', at, ms: at - lastEnd })
    const entry: Command = { kind: 'command', at, name, ms: 0, isDone: false, isBlocked: false }
    entries.push(entry)
    commands.push(entry)
    open = entry
  }
  const rows = slices(ledger)
  const byId = new Map(rows.map(s => [s.id, s]))
  const groups = new Map<string, { group: Group; first?: number; last?: number }>()
  const groupOf = (id: string, at: number | null) => {
    let g = groups.get(id)
    if (!g) {
      const status = byId.get(id)?.status ?? ''
      g = { group: { kind: 'slice', at, id, title: byId.get(id)?.title ?? '', status, isRunning: ACTIVE.has(status), path: { fail: 0, pass: 0 }, suite: { fail: 0, pass: 0 } } }
      groups.set(id, g)
      entries.push(g.group)
    }
    return g
  }

  for (const r of records) {
    if (r.kind === 'step') {
      if (r.op === 'set' && r.name) begin(r.at, r.name)
      else if (r.op === 'clear') close(r.at)
      else if (r.op === 'block') close(r.at, true)
    } else if (r.slice !== '' && r.slice !== 'scope') {
      const g = groupOf(r.slice, r.at)
      g.first ??= r.at
      g.last = r.at
      const counts = r.run === 'path' ? g.group.path : r.run === 'full' ? g.group.suite : undefined
      if (counts && (r.outcome === 'pass' || r.outcome === 'fail')) counts[r.outcome]++
    }
  }
  for (const c of commands) if (!c.isDone) c.ms = now - c.at
  for (const s of rows) groupOf(s.id, null)
  for (const { group, first, last } of groups.values()) {
    if (first !== undefined) group.ms = group.isRunning ? now - first : (last ?? first) - first
  }

  const isClosed = header(ledger, 'Stage') === 'closed'
  const reached = Math.max(-1, ...commands.map(c => CHAIN.indexOf(c.name)))
  const rest = CHAIN.slice(reached + 1).filter(c => c !== 'verify-ship')
  const ahead = isClosed ? 'closed' : !commands.length || !rest.length ? null : rest
  const running = rows.filter(s => ACTIVE.has(s.status)).length

  // A day change opens a date line before the first entry of the new day; a group with no `run` record has no day.
  const dated: LogEntry[] = []
  let prev = ''
  for (const e of entries) {
    if (e.at !== null) {
      const day = new Date(e.at).toDateString()
      if (prev && prev !== day) dated.push({ kind: 'date', at: e.at })
      prev = day
    }
    dated.push(e)
  }
  return { entries: dated, running, ahead }
}
