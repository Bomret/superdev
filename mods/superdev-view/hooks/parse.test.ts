import { test, expect } from 'claude-code/testing'
import { closedAt, eventLog, frontmatter, header, intent, parseTrace, progress, queuedMinors, slices } from './parse'
import { DOD_LOOKALIKE_LINES, DOD_OPEN_LINES, DOD_SHORTEST_LINES, DOD_WRITTEN_LINES } from './dod-fixtures'
import { LEDGER_LINES, LEDGER_QUEUE_LINES, LEDGER_REVIEWED_LINES, LEDGER_STEP_LINES } from './ledger-fixtures'
import { TRACE_RECORDS } from './trace-fixtures'

test('a header the ledger lacks reads empty', () => {
  expect(header(LEDGER_LINES.join('\n'), 'PR')).toBe('')
})

test('reads the step of a ledger that carries one', () => {
  expect(header(LEDGER_STEP_LINES.join('\n'), 'Step')).toBe('review')
})

test('reads the Minor queue of a ledger that carries one, and an empty queue otherwise', () => {
  expect(queuedMinors(LEDGER_QUEUE_LINES.join('\n'))).toEqual(['01'])
  expect(queuedMinors(LEDGER_LINES.join('\n'))).toEqual([])
})

test('reads the ledger scope.js writes', () => {
  const written = LEDGER_LINES.join('\n')
  expect([header(written, 'Stage'), header(written, 'Branch'), header(written, 'Anchor')]).toEqual(['implementing', 'feat/view', '#9 — Show the pane'])
  expect(slices(written)).toEqual([
    { id: '01', title: 'Draw the tiles', status: 'merged' },
    { id: '02', title: 'Draw the scope map', status: 'in-progress' },
    { id: '03', title: 'Document the mod', status: 'todo' },
    { id: '04', title: 'Split | merge the panes', status: 'todo' },
  ])
})

test('a ledger carrying a reviewed-tip record reads the same headers and slices as without it (INV-0144)', () => {
  const step = LEDGER_STEP_LINES.join('\n')
  const reviewed = LEDGER_REVIEWED_LINES.join('\n')
  for (const name of ['Stage', 'Branch', 'Anchor', 'Step', 'PR']) expect(header(reviewed, name)).toBe(header(step, name))
  expect(slices(reviewed)).toEqual(slices(step))
  expect(queuedMinors(reviewed)).toEqual(queuedMinors(step))
})

test('frontmatter of a page with none gives an empty title and the upsert action, and CRLF line ends read like LF', () => {
  expect(frontmatter('# just a body\n')).toEqual({ title: '', action: 'upsert' })
  expect(frontmatter('---\r\ntitle: Page\r\naction: patch\r\n---\r\nbody')).toEqual({ title: 'Page', action: 'patch' })
})

test('parses dod progress, intents, and staged page frontmatter', () => {
  expect(progress('- [ ] a — met: x\n- [ ] b\n  - [X] c — accepted: y\n')).toEqual({ done: 2, total: 3 })
  expect(intent('x', '# Intent: Help\n\n**Status: ready to plan.** more')).toEqual({ name: 'x', title: 'Help', status: 'ready to plan', isDraft: false })
  expect(frontmatter('---\ntitle: "Page"\naction: patch\n---\nbody')).toEqual({ title: 'Page', action: 'patch' })
})

test('dod progress counts a line done by its verdict note, never by its checkbox (ADR 0247)', () => {
  expect(progress(DOD_WRITTEN_LINES.join('\n'))).toEqual({ done: 4, total: 8 })
  expect(DOD_WRITTEN_LINES.map(l => progress(l).done)).toEqual([1, 1, 0, 0, 0, 0, 1, 1])
  expect(progress(DOD_OPEN_LINES.join('\n'))).toEqual({ done: 0, total: 4 })
  expect(progress('- [x] a — ceiling: x\n')).toEqual({ done: 0, total: 1 })
})

test('dod progress counts a written line with a look-alike note by its leftmost verdict', () => {
  expect(DOD_LOOKALIKE_LINES.map(l => progress(l).done)).toEqual([0, 0, 1, 1])
})

test('dod progress reads the shortest criterion first and keeps a U+2028 line in the total', () => {
  expect(DOD_SHORTEST_LINES.map(l => progress(l).done)).toEqual([0, 0, 1])
  expect(progress(DOD_SHORTEST_LINES.join('\n')).total).toBe(3)
})

test('an empty dod.md reads no progress', () => {
  expect(progress('')).toEqual({ done: 0, total: 0 })
})

test('dod progress reads a note label whole, at the boundary the shipped line parser picks', () => {
  expect(progress('- [ ] c — not met: was — met: x')).toEqual({ done: 0, total: 1 })
  expect(progress('- [ ] c — not met: see — 01 — met: y')).toEqual({ done: 0, total: 1 })
  expect(progress('- [ ] c — unmet: x\n- [ ] c — met:x\n- [x] c - met: x')).toEqual({ done: 0, total: 3 })
})

// --- the event log (ADR 0141) ---

const at = (hms: string, day = '11') => `2026-10-${day}T${hms}.000Z`
const t = (hms: string, day = '11') => Date.parse(at(hms, day))
// A trace of the given records, each stamped with its time.
const trace = (...recs: [string, Record<string, unknown>][]) => recs.map(([hms, r]) => JSON.stringify({ ts: at(hms), ...r })).join('\n')
const step = (op: string, name?: string) => ({ slice: 'scope', kind: 'step', op, ...(name ? { name } : {}) })
const run = (slice: string, kind: string, outcome: string) => ({ slice, kind: 'run', id: `${slice}-${kind}`, run: kind, outcome })
// Each row is [id, status].
const ledger = (stage: string, rows: [string, string][] = []) =>
  `**Stage:** ${stage}\n\n| id | issue | title | type | depends-on | status | range |\n|---|---|---|---|---|---|---|\n` +
  rows.map(([id, status]) => `| ${id} | #${id} | Slice ${id} | behavior | — | ${status} | — |`).join('\n') + '\n'
const log = (l: string, text: string, now = t('12:00:00')) => eventLog(l, parseTrace(text), now)
const heads = (l: ReturnType<typeof eventLog>) => l.entries.filter(e => e.kind === 'command').map(e => e.kind === 'command' && [e.name, e.isDone, e.ms])
const kinds = (l: ReturnType<typeof eventLog>) => l.entries.map(e => (e.kind === 'command' ? e.name : e.kind === 'commandEnd' ? `end ${e.name}` : e.kind === 'slice' ? `slice ${e.id}` : e.kind))
const group = (l: ReturnType<typeof eventLog>, id: string) => l.entries.find(e => e.kind === 'slice' && e.id === id)

test('the shared trace fixture draws the plan and implement headers, slice 01 merged with its run time, slice 02 running, no line per run, the counts, and one running slice', () => {
  const times = ['09:00:00', '09:10:00', '09:20:00', '09:30:00', '09:40:00']
  const text = TRACE_RECORDS.map((r, i) => JSON.stringify({ ts: at(times[i]!), ...r })).join('\n')
  const l = log(ledger('implementing', [['01', 'merged'], ['02', 'in-progress']]), text)
  expect(kinds(l)).toEqual(['plan', 'end plan', 'implement', 'slice 01', 'slice 02', 'end implement'])
  expect(heads(l)).toEqual([['plan', true, 600e3], ['implement', true, 1800e3]])
  expect(group(l, '01')).toEqual({ kind: 'slice', at: t('09:20:00'), id: '01', title: 'Slice 01', status: 'merged', isRunning: false, ms: 0, path: { fail: 0, pass: 1 }, suite: { fail: 0, pass: 0 } })
  expect(group(l, '02')).toEqual({ kind: 'slice', at: t('09:30:00'), id: '02', title: 'Slice 02', status: 'in-progress', isRunning: true, ms: t('12:00:00') - t('09:30:00'), path: { fail: 0, pass: 0 }, suite: { fail: 1, pass: 0 } })
  expect(l.running).toBe(1)
  expect(l.ahead).toEqual(['review', 'document', 'submit', 'ship', 'wrap-up'])
})

test('a group runs from its first to its last run record, and an in-review slice reads running and counts', () => {
  const text = trace(['09:00:00', run('01', 'path', 'fail')], ['09:05:00', run('01', 'path', 'pass')], ['09:09:00', run('01', 'full', 'pass')])
  expect(group(log(ledger('implementing', [['01', 'merged']]), text), '01')).toMatchObject({ ms: 540e3, isRunning: false, path: { fail: 1, pass: 1 }, suite: { fail: 0, pass: 1 } })
  const reviewing = log(ledger('implementing', [['01', 'in-review']]), text, t('10:00:00'))
  expect(group(reviewing, '01')).toMatchObject({ ms: 3600e3, isRunning: true })
  expect(reviewing.running).toBe(1)
})

test('selector and timing runs, and runs with no pass or fail, count in neither path nor suite, though they place the group', () => {
  const text = trace(['09:00:00', run('01', 'selector', 'pass')], ['09:01:00', run('01', 'timing', 'pass')], ['09:02:00', run('01', 'path', 'unknown')], ['09:03:00', { slice: '01', kind: 'run', run: 'path' }])
  expect(group(log(ledger('implementing', [['01', 'merged']]), text), '01')).toMatchObject({ at: t('09:00:00'), ms: 180e3, path: { fail: 0, pass: 0 }, suite: { fail: 0, pass: 0 } })
})

test('a ledger slice with no run record draws its group after the placed groups, in ledger order, with no time', () => {
  const text = trace(['09:00:00', step('set', 'implement')], ['09:05:00', run('02', 'path', 'pass')], ['09:10:00', step('clear')])
  const l = log(ledger('merged', [['03', 'todo'], ['02', 'merged'], ['01', 'blocked']]), text)
  expect(kinds(l)).toEqual(['implement', 'slice 02', 'end implement', 'slice 03', 'slice 01'])
  expect(group(l, '03')).toEqual({ kind: 'slice', at: null, id: '03', title: 'Slice 03', status: 'todo', isRunning: false, path: { fail: 0, pass: 0 }, suite: { fail: 0, pass: 0 } })
  expect(l.running).toBe(0)
})

test('a run record naming a slice the ledger lacks draws a group with no title and no status; a scope-level run draws none', () => {
  const l = log(ledger('implementing'), trace(['09:00:00', run('09', 'path', 'pass')], ['09:01:00', run('scope', 'full', 'pass')]))
  expect(kinds(l)).toEqual(['slice 09'])
  expect(group(l, '09')).toMatchObject({ title: '', status: '', isRunning: false })
})

test('the running count reads the ledger alone: a slice in progress with no run record counts', () => {
  expect(log(ledger('implementing', [['01', 'in-progress'], ['02', 'in-review'], ['03', 'merged']]), '').running).toBe(2)
})

test('each step set starts a command, a clear ends it, a block ends it stopped, waits of a minute or more sit between, and the ahead line skips verify-ship', () => {
  const text = trace(
    ['09:00:00', step('set', 'plan')], ['09:30:00', step('clear')],
    ['10:00:00', step('set', 'implement')], ['10:10:00', step('set', 'review')], ['10:20:00', step('block')],
    ['10:20:30', step('set', 'review')],
  )
  const l = log(ledger('merged'), text, t('10:25:00'))
  expect(heads(l)).toEqual([['plan', true, 1800e3], ['implement', true, 600e3], ['review', true, 600e3], ['review', false, 270e3]])
  expect(kinds(l)).toEqual(['plan', 'end plan', 'wait', 'implement', 'end implement', 'review', 'end review', 'review'])
  expect(l.entries.find(e => e.kind === 'commandEnd' && e.isBlocked)).toMatchObject({ name: 'review', ms: 600e3 })
  expect(l.ahead).toEqual(['document', 'submit', 'ship', 'wrap-up'])
  const verifying = log(ledger('shipped'), trace(['09:00:00', step('set', 'ship')], ['09:10:00', step('clear')], ['09:20:00', step('set', 'verify-ship')]), t('09:21:00'))
  expect(verifying.ahead).toEqual(['wrap-up'])
})

test('a clear or block with no open command draws nothing, and a closed scope reads closed ahead', () => {
  const l = log(ledger('closed'), trace(['09:00:00', step('clear')], ['09:01:00', step('block')], ['09:02:00', step('set', 'wrap-up')], ['09:03:00', step('clear')]))
  expect(kinds(l)).toEqual(['wrap-up', 'end wrap-up'])
  expect(l.ahead).toBe('closed')
  expect(log(ledger('implementing'), '').ahead).toBeNull()
})

// A day apart, so the local days differ in every time zone.
test('a run crossing a day gets a date line before the first entry of the new day', () => {
  const text = [JSON.stringify({ ts: at('10:00:00', '11'), ...step('set', 'implement') }), JSON.stringify({ ts: at('10:00:00', '12'), ...run('01', 'path', 'pass') })].join('\n')
  expect(kinds(log(ledger('implementing', [['01', 'merged']]), text, t('11:00:00', '12')))).toEqual(['implement', 'date', 'slice 01'])
})

test('a torn line, a line that is no object, a bad time, a start or docs-restart record, and an unknown kind are skipped, and none throws', () => {
  const lines = [
    '{"ts":"2026-10-11T09:00:00.000Z","slice":"scope","kind":"step","op":"set","name":"plan"}',
    '[]', '"x"', 'null', '{"ts":"2026-10-11T09:0', '2026-10-11T09:00:00Z scope main ledger step set review',
    '{"ts":"not a time","slice":"scope","kind":"step","op":"set","name":"review"}',
    '{"ts":"2026-10-11T09:01:00.000Z","slice":"01","kind":"start","id":"a","run":"path","pid":1,"boot":1}',
    '{"ts":"2026-10-11T09:02:00.000Z","slice":"scope","kind":"docs-restart"}',
    '{"ts":"2026-10-11T09:03:00.000Z","slice":"scope","kind":"edit","file":"x"}',
    '{"ts":"2026-10-11T09:04:00.000Z","kind":"run","run":"path","outcome":"pass"}',
  ].join('\n')
  expect(parseTrace(lines)).toEqual([{ kind: 'step', at: t('09:00:00'), slice: 'scope', op: 'set', name: 'plan' }])
  expect(parseTrace('')).toEqual([])
})

test('a closed scope closes at its last step record, and a trace with none gives no close time', () => {
  expect(closedAt(parseTrace(trace(['09:00:00', step('set', 'wrap-up')], ['09:05:00', step('clear')], ['09:06:00', run('01', 'path', 'pass')])))).toBe(t('09:05:00'))
  expect(closedAt(parseTrace(trace(['09:06:00', run('01', 'path', 'pass')])))).toBeNull()
  expect(closedAt([])).toBeNull()
})
