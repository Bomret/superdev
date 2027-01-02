export type Slice = { id: string; title: string; status: string }
// One `trace.jsonl` record the event log reads: a `step` record's `op` and `name`, a `run` record's `run` (the run
// kind) and `outcome`, each '' when the record lacks it. `at` is the record's `ts` as a time.
export type TraceRecord =
  | { kind: 'step'; at: number; slice: string; op: string; name: string }
  | { kind: 'run'; at: number; slice: string; run: string; outcome: string }
// One line of a scope's event log (ADR 0141), oldest first. `command` is a chain command the trace records as
// started: its duration runs to its end, or to now while it runs. `wait` is the time between one command's end and
// the next command's start, a minute or more. `date` opens a new day.
export type LogEntry =
  | { kind: 'date'; at: number }
  | { kind: 'command'; at: number; name: string; ms: number; isDone: boolean; isBlocked: boolean }
  | { kind: 'commandEnd'; at: number; name: string; ms: number; isBlocked: boolean }
  | { kind: 'wait'; at: number; ms: number }
  | ({ kind: 'slice'; at: number | null; id: string; title: string; status: string; ms?: number; isRunning: boolean } & SliceSummary)
// `slice` is one slice's group, drawn as its header alone. `at` is its first `run` record's time, null for a slice the
// ledger lists with no `run` record. `status` is its current ledger status ('' for a slice the ledger lacks), and
// `isRunning` is that status reading `in-progress` or `in-review`. `ms` runs from the first to the last `run` record,
// or from the first to now while the slice runs, and is absent with no `run` record. `path` and `suite` count its
// `path` runs and its `full` runs by outcome.
export type SliceSummary = { path: { fail: number; pass: number }; suite: { fail: number; pass: number } }
// `running`: the slices the ledger reads `in-progress` or `in-review`. `ahead`: the commands still ahead in chain
// order, 'closed' once the scope closed, or null when the log names none.
export type EventLog = { entries: LogEntry[]; running: number; ahead: string[] | 'closed' | null }
export type Progress = { done: number; total: number }
export type Scope = {
  name: string
  stage: string
  branch: string
  anchor: string
  lockMtime: number | null
  dod: Progress
  slices: Slice[]
  // The run's Minor queue: the slice ids under the ledger's `**Minors:**` line, empty with none.
  minors: string[]
  log: EventLog
  // A closed scope's last `step` record time; null for an open scope or a trace with no step record.
  closedAt: number | null
}
// `isDraft` from the frontmatter's `status: draft` alone (ADR 0112); `status` is the body's `**Status:**` line, if any.
export type Intent = { name: string; title: string; status: string; isDraft: boolean }
// `file`: the staged page's file name under `kb-pending/<scope>/`, unique within its scope; `title` may repeat.
export type KbPage = { scope: string; file: string; title: string; action: string }
export type Draft = { slug: string; dod: Progress }
// Only the items superdev's own docs define under `.superdev/`; anything else is ignored.
export type Snapshot = {
  root: string
  assignees: { role: string; who: string }[] | null
  intents: Intent[] | null
  scopes: Scope[] | null
  kbPending: KbPage[] | null
  designs: string[] | null
  // Each design sketch's page by name, as an absolute path. Absent in a snapshot an earlier version stored.
  designPages?: Record<string, string>
  drafts: Draft[]
  error?: string
}

declare module 'claude-code' {
  interface PluginState {
    'superdev-view': {
      snapshot: Snapshot | null
      selected: string | null
      sections: Record<string, boolean> // overview section id -> open, set by a press
    }
  }
}
