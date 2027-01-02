import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register, RenderChildren } from 'claude-code'

import type { Draft, Intent, KbPage, LogEntry, Scope, Snapshot, TraceRecord } from '../types'
import { closedAt, eventLog, frontmatter, header, intent, parseTrace, progress, queuedMinors, slices } from './parse'

const PANE = 'superdev-view'
const snapshot = atom({ plugin: 'superdev-view', key: 'snapshot' } as const, null)
const selected = atom({ plugin: 'superdev-view', key: 'selected' } as const, null)
// Which overview sections a press opened or closed, by section id; a section absent here takes its default.
const sections = atom({ plugin: 'superdev-view', key: 'sections' } as const, {})
const STAGE_COLOR: Record<string, string> = {
  planned: 'gray', implementing: 'yellow', merged: 'cyan', reviewed: 'cyan',
  'documented-unreviewed': 'cyan', documented: 'blue', submitted: 'magenta', shipped: 'green', closed: 'gray',
}
const SLICE_COLOR: Record<string, string> = { todo: 'gray', 'in-progress': 'yellow', 'in-review': 'blue', merged: 'green', blocked: 'red' }
// The legend's and the stacked bar's order: the ledger's own status values, then any other recorded value as first seen.
const STATUS_ORDER = ['merged', 'in-progress', 'in-review', 'blocked', 'todo']
// Each status with at least one slice and its count, in that order.
const tally = (all: { status: string }[]) => {
  const counts = new Map<string, number>(STATUS_ORDER.map(s => [s, 0]))
  for (const x of all) counts.set(x.status, (counts.get(x.status) ?? 0) + 1)
  return [...counts].filter(([, n]) => n > 0)
}
// The address a scope row's link carries, matched by the pane's own press handler. It leads nowhere: a plain click
// opens no URL, and a modified click in the fullscreen terminal opens this one. The slug charset needs no escaping in a
// Markdown link.
const scopeHref = (name: string) => `https://superdev.invalid/scope/${name}`
// A design sketch row's link address, which leads nowhere in the same way. A press runs `openDesign`.
const designHref = (name: string) => `https://superdev.invalid/design/${name}`
// A staged page row's link address, which leads nowhere in the same way. A press runs `openStaged`. A scope's name and
// a staged file's name can hold any character, so both are encoded, `(` and `)` too: one of them alone would end a
// Markdown link's address early.
const encodeName = (name: string) => encodeURIComponent(name).replaceAll('(', '%28').replaceAll(')', '%29')
const stagedHref = (p: KbPage) => `https://superdev.invalid/kb/${encodeName(p.scope)}/${encodeName(p.file)}`
// Free text as Markdown that draws as written: CommonMark reads each ASCII punctuation character after a backslash as
// that character alone, so no mark, entity, or web address in it takes effect.
const literal = (text: string) => text.replace(/[!-\/:-@[-`{-~]/g, '\\$&')
// How many closed scopes the Scopes card shows before its fold.
const CLOSED_SHOWN = 5
const share = (n: number, total: number) => (total === 0 ? 0 : Math.round((n / total) * 100))
// A status's fill where the surface draws an Svg; the terminal draws its named color from SLICE_COLOR instead.
const SLICE_HEX: Record<string, string> = { todo: '#6b6b6b', 'in-progress': '#d4a72c', 'in-review': '#4a7fd6', merged: '#4c9a6a', blocked: '#d0573f' }
const hex = (status: string) => SLICE_HEX[status] ?? '#6b6b6b'
// Splits `width` among the counts in proportion. Every count keeps at least `min`. The room the minimums take comes
// from the parts larger than `min`, widest first, and the room rounding leaves goes to the widest part, so the parts
// sum to `width`. When `width` is less than `min` per count, every part keeps `min` and the bar is wider than `width`.
// `whole` rounds every part down to whole cells first.
function split(counts: number[], width: number, min: number, whole: boolean): number[] {
  const total = counts.reduce((a, b) => a + b, 0)
  const parts = counts.map(n => Math.max(min, whole ? Math.floor((n / total) * width) : (n / total) * width))
  let over = parts.reduce((a, b) => a + b, 0) - width
  if (over < 0) {
    const widest = parts.indexOf(Math.max(...parts))
    parts[widest] = parts[widest]! - over
    return parts
  }
  for (const i of [...parts.keys()].sort((a, b) => parts[b]! - parts[a]!)) {
    const take = Math.min(over, parts[i]! - min)
    parts[i] = parts[i]! - take
    over -= take
  }
  return parts
}
// A bar as an Svg document holding no text: one rect per segment, left to right, over a dark track with round ends.
// Its own width is wider than any pane, so the surface draws it at the pane's width and the height it is given.
// Its clip id comes from `name` and the height, so bars a host inlines into one document each clip to their own track.
const barSvg = (segments: [string, number][], height: number, name: string) => {
  const id = `clip-${name}-${height}`.replace(/[^a-zA-Z0-9_-]/g, '_')
  let x = 0
  const rects = segments.map(([fill, w]) => {
    const r = `<rect x="${x}" y="0" width="${w}" height="${height}" fill="${fill}"/>`
    x += w
    return r
  })
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 ${height}" preserveAspectRatio="none" width="2000" height="${height}"><clipPath id="${id}"><rect width="100" height="${height}" rx="${height / 2}"/></clipPath><g clip-path="url(#${id})"><rect x="0" y="0" width="100" height="${height}" fill="#3a3a3a"/>${rects.join('')}</g></svg>`
}
// A duration as mm:ss under an hour, else h:mm:ss; a time of day as local HH:MM.
const clock = (ms: number) => {
  const sec = Math.max(0, Math.floor(ms / 1000))
  const h = Math.floor(sec / 3600)
  const mm = String(Math.floor((sec % 3600) / 60)).padStart(2, '0')
  const ss = String(sec % 60).padStart(2, '0')
  return h ? `${h}:${mm}:${ss}` : `${mm}:${ss}`
}
const hm = (ms: number) => new Date(ms).toTimeString().slice(0, 5)

function age(ms: number): string {
  if (ms < 60e3) return `${Math.round(ms / 1e3)}s`
  if (ms < 3600e3) return `${Math.round(ms / 60e3)}m`
  return `${Math.round(ms / 3600e3)}h`
}

// Each scope's parsed trace, by run root, with the `trace.jsonl` size and mtime it was read at: a scan parses a trace
// again only when either changed. A trace that no longer exists leaves its entry.
const traces = new Map<string, { size: number; mtimeMs: number; records: TraceRecord[] }>()

async function traceOf($: EngineInterface, dir: string): Promise<TraceRecord[]> {
  const file = `${dir}/trace.jsonl`
  const st = await $.fs.stat(file).catch(() => null)
  if (!st) {
    traces.delete(dir)
    return []
  }
  const kept = traces.get(dir)
  if (kept && kept.size === st.size && kept.mtimeMs === st.mtimeMs) return kept.records
  const records = parseTrace(await $.fs.read(file).catch(() => ''))
  traces.set(dir, { size: st.size, mtimeMs: st.mtimeMs, records })
  return records
}

// A directory whose ledger does not read is no scope (null). The ledger-derived parts are derived on every scan.
async function scanScope($: EngineInterface, dir: string, name: string): Promise<Scope | null> {
  const ledger = await $.fs.read(`${dir}/ledger.md`).catch(() => null)
  if (ledger === null) return null
  const stage = header(ledger, 'Stage') || '?'
  const lock = await $.fs.stat(`${dir}/run.lock`).catch(() => null)
  const dod = await $.fs.read(`${dir}/dod.md`).catch(() => '')
  const records = await traceOf($, dir)
  return {
    name,
    stage,
    branch: header(ledger, 'Branch'),
    anchor: header(ledger, 'Anchor'),
    lockMtime: lock ? lock.mtimeMs : null,
    dod: progress(dod),
    slices: slices(ledger),
    minors: queuedMinors(ledger),
    log: eventLog(ledger, records, Date.now()),
    closedAt: stage === 'closed' ? closedAt(records) : null,
  }
}

// The issue-tracker account's name for the assignee line, '' for none: its display name, else its identifier, each
// trimmed. An identifier of `none` names no account, whatever the display name holds. Every other role adds nothing.
function issueTrackerName(info: unknown): string {
  const role = info !== null && typeof info === 'object' && !Array.isArray(info) ? (info as Record<string, unknown>)['issue-tracker'] : undefined
  if (role === null || typeof role !== 'object' || Array.isArray(role)) return ''
  const { assignee, displayName } = role as { assignee?: unknown; displayName?: unknown }
  const id = typeof assignee === 'string' ? assignee.trim() : ''
  if (id === 'none') return ''
  if (typeof displayName === 'string' && displayName.trim() !== '') return displayName.trim()
  return id
}

// Writes the snapshot only when it changed: every snapshot write redraws the pane.
async function store($: EngineInterface, next: Snapshot): Promise<void> {
  if (JSON.stringify(await read($, snapshot)) !== JSON.stringify(next)) await update($, snapshot, () => next)
}

// The command that opens `page` in its default app, null on a system the pane opens nothing on. `xdg-open` can run as
// long as the browser it starts, so it goes to the background and only its absence reads as a failure. PowerShell reads
// the page from the environment, so no character of the path is parsed as code, and `-LiteralPath` reads none of them as
// a wildcard: `Start-Process` takes `[` and `]` as one and can open another file.
function opener(platform: string | undefined, page: string): { argv: string[]; env?: Record<string, string> } | null {
  switch (platform) {
    case 'macos': return { argv: ['open', page] }
    case 'linux': return { argv: ['sh', '-c', 'command -v xdg-open >/dev/null || exit 1; xdg-open "$1" >/dev/null 2>&1 &', 'sh', page] }
    case 'windows': return { argv: ['powershell.exe', '-NoProfile', '-Command', 'Invoke-Item -LiteralPath $env:SUPERDEV_PAGE'], env: { SUPERDEV_PAGE: page.replaceAll('/', '\\') } }
    default: return null
  }
}
// Opens a design sketch's page or a staged page on the operator's machine. Where the command would run on another
// machine, where there is none, and where it fails, a toast names `what` was pressed and shows the page's path instead.
async function openPage($: EngineInterface, page: string, surface: string, what: 'Design sketch' | 'Staged page'): Promise<void> {
  const info = await $.session.info()
  const isElsewhere = info.isHosted || info.isWorkspaceRemote || surface === 'mobile'
  const command = isElsewhere ? null : opener(info.platform, page)
  const r = command && (await $.process.run(command.argv, { env: command.env }).catch(() => null))
  if (r?.exitCode !== 0) $.ui.toast(`${what}: ${page}`)
}

// One git call in `cwd`, undefined when it cannot start.
const git = ($: EngineInterface, args: string[], cwd: string) => $.process.run(['git', ...args], { cwd }).catch(() => undefined)
// One git call's trimmed output in `cwd`, or null when it fails.
const gitOut = async ($: EngineInterface, args: string[], cwd: string) => {
  const r = await git($, args, cwd)
  return r?.exitCode === 0 ? r.stdout.trim() : null
}
// The main working tree and the session checkout's top level each cwd answered, so a rescan from an unchanged cwd
// spawns no git call. A failed call stores nothing and is asked again on the next scan.
const mainTrees = new Map<string, string>()
const topLevels = new Map<string, string>()
// `rel` resolved against the absolute directory `base`, its `.` and `..` segments folded. A path that opens with
// `/` or with a drive (`C:/`, as git on Windows prints it) is absolute, and a drive stays the path's first segment.
function resolvePath(base: string, rel: string): string {
  const path = /^(\/|[A-Za-z]:\/)/.test(rel) ? rel : `${base}/${rel}`
  const drive = /^[A-Za-z]:(?=\/)/.exec(path)?.[0] ?? ''
  const out: string[] = []
  for (const seg of path.slice(drive.length).split('/')) {
    if (seg === '..') out.pop()
    else if (seg !== '' && seg !== '.') out.push(seg)
  }
  return `${drive}/${out.join('/')}`
}
// The main working tree, by `plugin/lib/main-work-tree.js`'s rule: the checkout the shared git directory's own
// `core.worktree` names, resolved against that directory (a submodule's), else the directory's parent. Null outside
// a git repository.
async function mainWorkTree($: EngineInterface, cwd: string): Promise<string | null> {
  const known = mainTrees.get(cwd)
  if (known !== undefined) return known
  const gitDir = await gitOut($, ['rev-parse', '--path-format=absolute', '--git-common-dir'], cwd)
  if (gitDir === null) return null
  const dir = gitDir.replace(/\/$/, '')
  const r = await git($, ['config', '--file', `${dir}/config`, '--get', 'core.worktree'], cwd)
  const worktree = r?.exitCode === 0 ? r.stdout.trim() : ''
  const main = worktree ? resolvePath(dir, worktree) : resolvePath(dir, '..')
  // `git config --get` exits 1 for an unset key, which is an answer; any other failure is asked again.
  if (r?.exitCode === 0 || r?.exitCode === 1) mainTrees.set(cwd, main)
  return main
}

// The session checkout's `.superdev`, when the session's checkout is another tree than the main one; null when it is
// the main tree, when `--show-toplevel` fails, or when it has no `.superdev`. The trees compare as real paths.
async function sessionCheckout($: EngineInterface, cwd: string, main: string): Promise<string | null> {
  const answered = topLevels.get(cwd) ?? (await gitOut($, ['rev-parse', '--show-toplevel'], cwd))
  if (answered === null) return null
  topLevels.set(cwd, answered)
  const top = answered.replace(/(.)\/+$/, '$1')
  const real = (p: string) => $.fs.stat(p, { resolve: true }).then(s => s.realPath ?? p).catch(() => p)
  if ((await real(top)) === (await real(main))) return null
  const dir = `${top}/.superdev`
  return (await $.fs.exists(dir).catch(() => false)) ? dir : null
}

// One `.superdev` folder's Design sketches, each name with its page's path (null with no `design/` folder), and DoD
// drafts, from its top-level entries.
async function sketchesAndDrafts($: EngineInterface, root: string, top: Map<string, string>): Promise<{ designs: Record<string, string> | null; drafts: Draft[] }> {
  const designs = top.get('design') === 'dir'
    ? Object.fromEntries((await $.fs.list(`${root}/design`).catch(() => [])).filter(f => f.kind === 'file' && f.name.endsWith('.html')).map(f => [f.name.replace(/\.html$/, ''), `${root}/design/${f.name}`]))
    : null
  const drafts: Draft[] = await Promise.all(
    [...top].filter(([n, k]) => k === 'file' && /^dod-draft-.+\.md$/.test(n)).map(async ([n]) => ({
      slug: n.replace(/^dod-draft-|\.md$/g, ''),
      dod: progress(await $.fs.read(`${root}/${n}`).catch(() => '')),
    })),
  )
  return { designs, drafts }
}

// The main working tree holds `.superdev/`. A linked worktree adds only its own DoD drafts and design sketches.
// Only the items superdev's docs define are read: info.json, brainstorm/, scopes/, kb-pending/,
// design/, dod-draft-<slug>.md. Anything else in the folder is ignored.
async function scanOnce($: EngineInterface): Promise<void> {
  const cwd = await $.session.cwd()
  const main = (await mainWorkTree($, cwd)) ?? cwd
  const root = `${main}/.superdev`
  const empty = { root, assignees: null, intents: null, scopes: null, kbPending: null, designs: null, drafts: [] }
  if (!(await $.fs.exists(root))) {
    await store($, { ...empty, error: 'no .superdev folder' })
    return
  }
  const top = new Map((await $.fs.list(root)).map(t => [t.name, t.kind]))
  const files = async (sub: string, ext: string) =>
    (await $.fs.list(`${root}/${sub}`).catch(() => [])).filter(f => f.kind === 'file' && f.name.endsWith(ext))

  let assignees: Snapshot['assignees'] = null
  if (top.get('info.json') === 'file') {
    const who = await $.fs.read(`${root}/info.json`).then(t => issueTrackerName(JSON.parse(t) as unknown)).catch(() => '')
    if (who !== '') assignees = [{ role: 'issue-tracker', who }]
  }
  const intents: Intent[] | null = top.get('brainstorm') === 'dir'
    ? await Promise.all((await files('brainstorm', '.md')).map(async f => intent(f.name.replace(/\.md$/, ''), await $.fs.read(`${root}/brainstorm/${f.name}`).catch(() => ''))))
    : null
  // The scope directories this scan saw, or null when the `scopes/` read failed. A failed read keeps the
  // scopes the last scan stored, so the pane does not blank until the next good scan.
  const listed = top.get('scopes') === 'dir' ? await $.fs.list(`${root}/scopes`).then(l => l.filter(d => d.kind === 'dir')).catch(() => null) : []
  let scopes: Scope[] | null = null
  if (listed === null) scopes = (await read($, snapshot))?.scopes ?? []
  else if (top.get('scopes') === 'dir') {
    const scanned = await Promise.all(listed.map(d => scanScope($, `${root}/scopes/${d.name}`, d.name)))
    scopes = scanned.filter((s): s is Scope => s !== null)
  }
  let kbPending: KbPage[] | null = null
  if (top.get('kb-pending') === 'dir') {
    const dirs = (await $.fs.list(`${root}/kb-pending`).catch(() => [])).filter(d => d.kind === 'dir')
    kbPending = (await Promise.all(dirs.map(async d =>
      Promise.all((await files(`kb-pending/${d.name}`, '.md')).map(async f => {
        const fm = frontmatter(await $.fs.read(`${root}/kb-pending/${d.name}/${f.name}`).catch(() => ''))
        return { scope: d.name, file: f.name, title: fm.title || f.name, action: fm.action }
      })),
    ))).flat()
  }
  const own = await sketchesAndDrafts($, root, top)
  // A linked worktree's own drafts and sketches join the main tree's, its copy winning a slug both hold.
  const checkout = await sessionCheckout($, cwd, main)
  const theirs = checkout === null ? null : await $.fs.list(checkout).then(l => sketchesAndDrafts($, checkout, new Map(l.map(t => [t.name, t.kind])))).catch(() => null)
  const pages = theirs?.designs ? { ...own.designs, ...theirs.designs } : own.designs
  const drafts = theirs ? [...new Map([...own.drafts, ...theirs.drafts].map(x => [x.slug, x])).values()] : own.drafts
  await store($, { root, assignees, intents, scopes, kbPending, designs: pages && Object.keys(pages), designPages: pages ?? undefined, drafts })
}

// At most one scan runs at a time. A request while one runs queues one follow-up, which starts once the running scan
// ends, and every later request in that window shares it; each request so resolves after a scan that started after it.
// A scan that fails at any step stores nothing, so the pane keeps the last snapshot, and the flight is still released.
let running: Promise<void> | null = null
let queued: Promise<void> | null = null
function scan($: EngineInterface): Promise<void> {
  if (running === null) {
    running = scanOnce($).catch(() => undefined).finally(() => { running = null })
    return running
  }
  queued ??= running.then(() => {
    queued = null
    return scan($)
  })
  return queued
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await $.command.register({ name: 'superdev-view', description: 'Show the .superdev folder in a pane' })
    void scan($)
    // ponytail: 3 s full rescan of .superdev, a file watch if the folder grows large
    $.clock.every(3000, () => void scan($))
    void $.ui.open({ id: PANE, title: 'superdev' })
    return next(e)
  })

  on('command.run', { command: 'superdev-view' }, async $ => {
    await scan($)
    await $.ui.open({ id: PANE, title: 'superdev' })
    return { text: 'superdev pane opened.' }
  })

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const table = $.ui.resolve(e)
    const { Box, Text, Button, Markdown } = table
    // The terminal draws no Svg; every other surface draws the bars as one, and the legend squares in the bars' fills.
    const Svg = e.surface !== 'terminal' && 'Svg' in table ? table.Svg : undefined

    const snap: Snapshot | null = await read($, snapshot)
    if (!snap) return <Text dimColor>Scanning .superdev…</Text>
    // A path under the home folder shows with `~` in place of it.
    const home = await $.env.get('HOME')
    const tilde = (p: string) => (home && (p === home || p.startsWith(`${home}/`)) ? `~${p.slice(home.length)}` : p)
    if (snap.error) return <Text dimColor>{snap.error} ({tilde(snap.root)})</Text>
    const all = snap.scopes ?? []
    const active = all.filter(s => s.stage !== 'closed')
    // The most recently closed first; a scope whose trace records no close goes last.
    const closed = all.filter(s => s.stage === 'closed').sort((x, y) => (y.closedAt ?? -Infinity) - (x.closedAt ?? -Infinity))
    const now = Date.now()
    const pick = await read($, selected)
    const open = all.find(s => s.name === pick)
    const back = () => void update($, selected, () => null)
    // A closed scope's page needs its trace, which the scan reads only once the scope is picked.
    const choose = (name: string) => () => update($, selected, () => name).then(() => scan($))
    // One log line: a row of sibling Text parts, cut to one row. Desktop wraps a Text holding a nested Text at the
    // nested child, so no part nests another. Only the part marked `shrink` gives up room; a `grow` spacer
    // pushes the parts after it to the right edge.
    type Part = { text: string; color?: string; dim?: boolean; bold?: boolean; shrink?: boolean } | 'grow'
    const row = (key: string, parts: (Part | false | '')[]) => (
      <Box key={key} flexDirection="row">
        {parts.filter((p): p is Part => !!p).map((p, n) => p === 'grow' ? <Box key={`${key}-${n}`} flexGrow={1} /> : (
          <Box key={`${key}-${n}`} flexShrink={p.shrink ? 1 : 0} minWidth={p.shrink ? 0 : undefined}>
            <Text color={p.color} dimColor={p.dim} bold={p.bold} wrap="truncate-end">{p.text}</Text>
          </Box>
        ))}
      </Box>
    )
    const STATUS_MARK: Record<string, Part> = { merged: { text: ' ✓', color: 'green' }, blocked: { text: ' ✗', color: 'red' }, 'in-progress': { text: ' ▶', color: 'green' }, 'in-review': { text: ' ▶', color: 'green' } }
    const counts = (name: string, g: { fail: number; pass: number }) => g.fail + g.pass > 0 && { text: ` · ${name} ✗${g.fail} ✓${g.pass}` }
    const logLine = (e: LogEntry, key: string) => {
      switch (e.kind) {
        case 'command':
          return row(key, [
            { text: `${hm(e.at)} ` },
            e.isBlocked ? { text: '✗', color: 'red', bold: true } : e.isDone ? { text: '✓', bold: true } : { text: '●', color: 'green', bold: true },
            { text: ` ${e.name}`, bold: true, shrink: true },
            !e.isDone && 'grow',
            !e.isDone && { text: ` ${clock(e.ms)}`, dim: true },
          ])
        case 'commandEnd':
          return row(key, [
            { text: `${hm(e.at)} ■` },
            { text: ` ${e.name}`, bold: true, shrink: true },
            { text: ` · ${clock(e.ms)}` },
            e.isBlocked && { text: ' · blocked', color: 'red' },
          ])
        case 'wait':
          return row(key, [{ text: `⋯ ${clock(e.ms)}`, dim: true, shrink: true }])
        case 'slice':
          // A slice group is its header alone: its mark from the ledger status, its time from its run records, and its
          // path and suite runs counted by outcome.
          return row(key, [
            e.at !== null && { text: `${hm(e.at)}` },
            STATUS_MARK[e.status] ?? false,
            { text: ` ${e.id}` },
            e.title !== '' && { text: ` ${e.title}`, shrink: true },
            e.ms !== undefined && { text: e.isRunning ? ` · running ${clock(e.ms)}` : ` · ${clock(e.ms)}` },
            counts('path', e.path),
            counts('suite', e.suite),
          ])
        case 'date':
          return row(key, [{ text: new Date(e.at).toDateString(), bold: true, dim: true, shrink: true }])
      }
    }

    if (open) {
      const log = open.log
      return (
        <Box flexDirection="column" gap={1}>
          <Box flexDirection="row" flexWrap="wrap" columnGap={1}>
            <Button key="back" label="← back" onPress={back} />
            <Text bold>{open.name}</Text>
            <Text color={STAGE_COLOR[open.stage] ?? 'white'}>{open.stage}</Text>
          </Box>
          <Text dimColor wrap="truncate-end">{[open.branch, open.anchor].filter(Boolean).join(' · ')}</Text>
          <Text dimColor>
            DoD {open.dod.done}/{open.dod.total}{open.lockMtime !== null ? ` · lock ${age(now - open.lockMtime)}` : ''}
          </Text>
          {open.minors.length > 0 && <Text dimColor wrap="truncate-end">Minors queued: {open.minors.join(', ')}</Text>}
          {log.running > 0 && <Text color="green">● {log.running} running</Text>}
          <Box key="log" flexDirection="column">
            {log.entries.map((e, n) => logLine(e, e.kind === 'slice' ? `group-${e.id}` : `log-${n}`))}
            {log.ahead !== null && row('ahead', [{ text: log.ahead === 'closed' ? '■ closed' : `○ ${log.ahead.join(' · ')}`, dim: true, shrink: true }])}
          </Box>
        </Box>
      )
    }

    const opened = await read($, sections)
    const toggle = (id: string, isOpen: boolean) => () => void update($, sections, m => ({ ...m, [id]: !isOpen }))
    const isAllClosed = opened['closed-all'] ?? false
    // A section: a card with a rounded, dim border. Its header row holds the Button with the open mark and name, which gives
    // up width in a narrow pane, and the value on the right, which stays whole; then its body while open.
    const section = (id: string, name: string, value: string, isOpenByDefault: boolean, body: () => RenderChildren) => {
      const isOpen = opened[id] ?? isOpenByDefault
      return (
        <Box key={`card-${id}`} flexDirection="column" borderStyle="round" borderDimColor paddingX={1}>
          <Box flexDirection="row" columnGap={1}>
            <Box key={`name-${id}`} flexShrink={1} minWidth={0}>
              <Button key={`section-${id}`} label={`${isOpen ? '▾' : '▸'} ${name}`} onPress={toggle(id, isOpen)} />
            </Box>
            <Box flexGrow={1} />
            <Box key={`value-${id}`} flexShrink={0}><Text dimColor>{value}</Text></Box>
          </Box>
          {isOpen && <Box flexDirection="column" marginTop={1} gap={1}>{body()}</Box>}
        </Box>
      )
    }
    // A card's list row: the label, which gives up width, on the left, and its value, if any, whole on the right. With
    // a `link` the label is a Markdown link like a scope row's, which carries the row's key and which the pane answers.
    const item = (key: string, label: string, value?: string, link?: { href: string; onPress: () => Promise<void> }) => (
      <Box key={`${key}-row`} flexDirection="row" columnGap={1}>
        <Box key={link ? `${key}-name` : key} flexShrink={1} minWidth={0}>
          {link ? <Markdown key={key} text={`[${literal(label)}](${link.href})`} onLinkPress={link.onPress} /> : <Text>{label}</Text>}
        </Box>
        <Box flexGrow={1} />
        {value !== undefined && <Box key={`${key}-value`} flexShrink={0}><Text dimColor>{value}</Text></Box>}
      </Box>
    )
    const intents = snap.intents ?? []
    const kb = snap.kbPending ?? []
    const designs = snap.designs ?? []
    const openDesign = async (name: string) => {
      const page = snap.designPages?.[name]
      if (page !== undefined) await openPage($, page, e.surface, 'Design sketch')
    }
    const openStaged = (p: KbPage) => openPage($, `${snap.root}/kb-pending/${p.scope}/${p.file}`, e.surface, 'Staged page')

    return (
      <Box flexDirection="column" gap={1}>
        <Box flexDirection="column">
          {snap.assignees && <Text dimColor wrap="truncate-end">🪪 {snap.assignees.map(a => a.who).join(', ')}</Text>}
          <Text dimColor wrap="truncate-start">{tilde(snap.root.replace(/\/\.superdev$/, ''))}</Text>
        </Box>
        {intents.length > 0 && section('brainstorm', 'Brainstorm', String(intents.length), false, () => intents.map(i => (
          <Box key={`intent-row-${i.name}`} flexDirection="column">
            {item(`intent-${i.name}`, i.title, i.isDraft ? 'draft' : 'ready')}
            {i.status !== '' && <Text dimColor>{i.status}</Text>}
          </Box>
        )))}
        {section('scopes', 'Scopes', `${active.length} active · ${closed.length} closed`, true, () => {
          // A scope's head row: the name as a link, which gives up width, and the stage on the right. A Markdown link
          // presses without a Button's chrome: the pane answers it, and no surface opens the URL. A closed scope's row is
          // dim and stands alone.
          const head = (s: Scope, isClosed: boolean) => (
            <Box key={`head-${s.name}`} flexDirection="row" alignItems="center" columnGap={1}>
              <Box key={`scope-name-${s.name}`} flexShrink={1} minWidth={0}>
                <Markdown key={`scope-${s.name}`} text={`[${s.name}](${scopeHref(s.name)})`} dimColor={isClosed || undefined} onLinkPress={choose(s.name)} />
              </Box>
              <Box flexGrow={1} />
              <Box key={`stage-${s.name}`} flexShrink={0}><Text color={STAGE_COLOR[s.stage] ?? 'white'}>{s.stage}</Text></Box>
            </Box>
          )
          // The summary, the legend, and the stacked bar count the active scopes' slices only.
          const all = active.flatMap(s => s.slices)
          const counts = tally(all)
          const sizes = counts.map(c => c[1])
          const merged = all.filter(x => x.status === 'merged').length
          const summary = active.length > 0 && (
            <Box key="summary" flexDirection="column">
              <Box flexDirection="row" columnGap={1}>
                <Box key="merged-share" flexShrink={1} minWidth={0}><Text>{share(merged, all.length)}% merged</Text></Box>
                <Box flexGrow={1} />
                <Box key="slice-count" flexShrink={0}><Text dimColor>{merged} / {all.length} slices</Text></Box>
              </Box>
              {all.length > 0 && (Svg
                ? <Box key="total-bar"><Svg source={barSvg(split(sizes, 100, 1.5, false).map((w, n) => [hex(counts[n]![0]), w]), 6, 'total')} alt={`${merged} of ${all.length} slices merged`} height={6} /></Box>
                : (
                  // The card's border and padding take four of the pane's columns.
                  <Box key="total-bar" flexDirection="row">
                    {split(sizes, Math.max(counts.length, e.props.bodyColumns - 4), 1, true).map((w, n) => (
                      <Text key={`total-${n}`} color={SLICE_COLOR[counts[n]![0]] ?? 'gray'}>{'█'.repeat(w)}</Text>
                    ))}
                  </Box>
                ))}
              {counts.map(([status, n]) => {
                const label = status || '—'
                return (
                  <Box key={`legend-${label}`} flexDirection="row" columnGap={1}>
                    <Text color={Svg ? hex(status) : SLICE_COLOR[status] ?? 'gray'}>■</Text>
                    <Box flexShrink={1} minWidth={0}><Text>{label}</Text></Box>
                    <Box flexGrow={1} />
                    <Text dimColor>{n}</Text>
                    <Box width={4} justifyContent="flex-end"><Text dimColor>{share(n, all.length)}%</Text></Box>
                  </Box>
                )
              })}
            </Box>
          )
          return [
            ...(active.length === 0 ? [<Text key="no-active" dimColor>no active scope</Text>] : [summary]),
            ...active.map(s => {
              const merged = s.slices.filter(x => x.status === 'merged').length
              return (
                <Box key={`row-${s.name}`} flexDirection="column">
                  {head(s, false)}
                  <Box key={`facts-${s.name}`} flexDirection="column" paddingLeft={2}>
                    {s.slices.length > 0 && (Svg
                      ? <Box key={`bar-${s.name}`}><Svg source={barSvg(s.slices.map(x => [hex(x.status), 100 / s.slices.length]), 4, `scope-${s.name}`)} alt={`${merged} of ${s.slices.length} slices merged`} height={4} /></Box>
                      : (
                        <Box key={`bar-${s.name}`} flexDirection="row" flexWrap="wrap" columnGap={1}>
                          {s.slices.map(x => <Text key={`seg-${s.name}-${x.id}`} color={SLICE_COLOR[x.status] ?? 'gray'}>▬</Text>)}
                        </Box>
                      ))}
                    <Text dimColor>
                      {merged}/{s.slices.length} slices · DoD {s.dod.done}/{s.dod.total} · {s.log.running} running{s.lockMtime !== null ? ` · lock ${age(now - s.lockMtime)}` : ''}
                    </Text>
                  </Box>
                </Box>
              )
            }),
            // The five most recently closed scopes; a press on the fold shows the rest, kept in `sections` like a card.
            ...(closed.length > 0 ? [
              <Box key="closed" flexDirection="column">
                {(isAllClosed ? closed : closed.slice(0, CLOSED_SHOWN)).map(s => head(s, true))}
                {closed.length > CLOSED_SHOWN && (
                  <Button key="closed-more" plain dimColor label={isAllClosed ? '▾ show fewer' : `▸ ${closed.length - CLOSED_SHOWN} more closed`} onPress={toggle('closed-all', isAllClosed)} />
                )}
              </Box>,
            ] : []),
          ]
        })}
        {kb.length > 0 && section('kb', 'Pending KB pages', String(kb.length), false, () => [...new Set(kb.map(p => p.scope))].map(scope => (
          <Box key={`kb-scope-${scope}`} flexDirection="column">
            <Text dimColor wrap="truncate-end">{scope}</Text>
            <Box flexDirection="column" paddingLeft={2}>
              {kb.filter(p => p.scope === scope).map(p => item(`kb-${scope}/${p.file}`, p.title, p.action === 'upsert' ? undefined : p.action, { href: stagedHref(p), onPress: () => openStaged(p) }))}
            </Box>
          </Box>
        )))}
        {designs.length > 0 && section('design', 'Design sketches', String(designs.length), false, () => designs.map(d => (
          // The name is a link like a scope row's, and a press opens the page.
          <Box key={`design-${d}-row`} flexShrink={1} minWidth={0}>
            <Markdown key={`design-${d}`} text={`[${d}](${designHref(d)})`} onLinkPress={() => openDesign(d)} />
          </Box>
        )))}
        {snap.drafts.length > 0 && section('drafts', 'DoD drafts', String(snap.drafts.length), false, () => snap.drafts.map(d => item(`draft-${d.slug}`, d.slug, `${d.dod.total} criteria`)))}
      </Box>
    )
  })
}
