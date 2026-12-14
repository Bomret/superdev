import { expect } from 'claude-code/testing'
import type { Engine } from 'claude-code/testing'
import { PANE, R, dir, fakeRepo, ledger, runCommand, scopeLink, test } from './testkit'

const SURFACES = ['terminal', 'desktop', 'vscode', 'mobile'] as const
const A = `${R}/scopes/a`
const at = (hms: string, day = '11') => `2026-10-${day}T${hms}.000Z`
// Local wall-clock HH:MM of a trace time, as the log draws it.
const hm = (ts: string) => new Date(Date.parse(ts)).toTimeString().slice(0, 5)
const step = (hms: string, op: string, name?: string) => JSON.stringify({ ts: at(hms), slice: 'scope', kind: 'step', op, ...(name ? { name } : {}) })
const run = (hms: string, slice: string, kind: string, outcome: string) =>
  JSON.stringify({ ts: at(hms), slice, kind: 'run', id: `${slice}-${hms}`, run: kind, outcome, sha: 'e4f5a6b', state: 'clean', files: [], ms: 100, command: 'x', dir: '.', hash: '-' })
// A run cut after its review started: plan, implement with two slices' runs, then review.
const TRACE = [
  step('09:00:00', 'set', 'plan'),
  step('09:30:00', 'clear'),
  step('10:00:00', 'set', 'implement'),
  run('10:00:45', '01', 'path', 'pass'),
  run('10:02:00', '02', 'path', 'fail'),
  run('10:05:00', '02', 'path', 'pass'),
  run('10:05:55', '01', 'full', 'pass'),
  step('10:06:00', 'clear'),
  step('10:10:00', 'set', 'review'),
]
const repo = (trace: string[] = TRACE, stage = 'merged') => ({
  files: {
    [`${A}/ledger.md`]: ledger(stage, [['01', 'merged'], ['02', 'merged', '01']]),
    [`${A}/dod.md`]: '- [x] one — met: ok\n- [ ] two\n',
    ...(trace.length ? { [`${A}/trace.jsonl`]: trace.join('\n') } : {}),
  } as Record<string, string>,
  lists: { [R]: [dir('scopes')], [`${R}/scopes`]: [dir('a')], [A]: [] } as Record<string, ReturnType<typeof dir>[]>,
})

const open = async ($: Engine, surface: (typeof SURFACES)[number]) => {
  const ui = await $.ui.mount({ plugin: 'superdev-view', surface, ...PANE })
  if (await ui.find({ key: 'scope-a' })) await ui.press(scopeLink('a'))
  return ui
}
type Node = { type?: string; props?: { key?: string; wrap?: string; flexDirection?: string; flexWrap?: string; flexShrink?: number }; children?: (Node | string)[] }
const text = (n: Node | string): string => (typeof n === 'string' ? n : (n.children ?? []).map(text).join(''))
// The rows of the Box keyed `log`, top to bottom: each row's whole text, its Text parts, and the row node itself.
const logRows = async (ui: Awaited<ReturnType<typeof open>>) => {
  const find = (n: Node | string): Node | undefined =>
    typeof n === 'string' ? undefined : n.props?.key === 'log' ? n : (n.children ?? []).map(find).find(Boolean)
  const texts = (n: Node | string): Node[] =>
    typeof n === 'string' ? [] : n.type === 'Text' ? [n] : (n.children ?? []).flatMap(texts)
  const log = find((await ui.drawn()) as Node)
  return (log?.children ?? []).filter((r): r is Node => typeof r !== 'string').map(r => {
    const parts = texts(r)
    return { text: parts.map(text).join(''), parts, node: r }
  })
}
const logLines = async (ui: Awaited<ReturnType<typeof open>>) => (await logRows(ui)).map(r => r.text)
const SLICE_01 = `${hm(at('10:00:45'))} ✓ 01 Slice 01 · 05:10 · path ✗0 ✓1 · suite ✗0 ✓1`
const SLICE_02 = `${hm(at('10:02:00'))} ✓ 02 Slice 02 · 03:00 · path ✗1 ✓1`

test('the scope page draws the run as one oldest-first log, each slice group one header row, with no wave, scope-level, cycle, or simplicity label, on every surface', async ($, on) => {
  const { files, lists } = repo()
  fakeRepo(on, files, lists)
  await $.command.run(runCommand)
  for (const surface of SURFACES) {
    const ui = await open($, surface)
    expect(await ui.findAll({ type: 'Svg' })).toEqual([])
    expect(await ui.findAll({ type: 'Client' })).toEqual([])
    expect(await ui.find({ type: 'Text', text: /^feat\/x$/ })).toBeDefined()
    expect(await ui.find({ type: 'Text', text: /^DoD 1\/2$/ })).toBeDefined()
    const texts = (await ui.findAll({ type: 'Text' })).map(t => t.text)
    expect(texts.filter(t => /Wave|Scope-level|Cycle|Simplicity/.test(t))).toEqual([])
    expect(await logLines(ui)).toEqual([
      `${hm(at('09:00:00'))} ✓ plan`,
      `${hm(at('09:30:00'))} ■ plan · 30:00`,
      '⋯ 30:00',
      `${hm(at('10:00:00'))} ✓ implement`,
      SLICE_01,
      SLICE_02,
      `${hm(at('10:06:00'))} ■ implement · 06:00`,
      '⋯ 04:00',
      expect.stringMatching(new RegExp(`^${hm(at('10:10:00'))} ● review \\d+:\\d\\d:\\d\\d$`)),
      '○ document · submit · ship · wrap-up',
    ])
    expect(await ui.find({ type: 'Text', text: /running$/ })).toBeUndefined()
    await ui.press({ key: 'back' })
    await ui.unmount()
  }
})

test('a line above the log counts the slices the ledger reads in progress or in review, and a slice in review draws ▶ running', async ($, on) => {
  const { files, lists } = repo()
  files[`${A}/ledger.md`] = ledger('implementing', [['01', 'in-review'], ['02', 'in-progress', '01'], ['03', 'todo']])
  fakeRepo(on, files, lists)
  await $.command.run(runCommand)
  const ui = await open($, 'desktop')
  expect(await ui.find({ type: 'Text', text: /^● 2 running$/ })).toBeDefined()
  const rows = await logRows(ui)
  const first = rows.find(r => r.text.includes(' 01 Slice 01'))
  expect(first?.text).toMatch(new RegExp(`^${hm(at('10:00:45'))} ▶ 01 Slice 01 · running \\d+:\\d\\d:\\d\\d · path ✗0 ✓1 · suite ✗0 ✓1$`))
  expect(first?.parts.find(t => text(t) === ' ▶')?.props).toMatchObject({ color: 'green' })
  // A ledger slice with no run record sits after the placed groups, with no time.
  expect(rows.map(r => r.text).at(-2)).toBe(' 03 Slice 03')
})

test('a scope with no trace opens a page holding only its ledger slices; every log line is cut to one row', async ($, on) => {
  const { files, lists } = repo([])
  fakeRepo(on, files, lists)
  await $.command.run(runCommand)
  const ui = await open($, 'desktop')
  expect(await ui.find({ key: 'back' })).toBeDefined()
  expect(await logLines(ui)).toEqual([' ✓ 01 Slice 01', ' ✓ 02 Slice 02'])
  await ui.press({ key: 'back' })
  files[`${A}/trace.jsonl`] = TRACE.join('\n')
  await $.command.run(runCommand)
  await ui.press(scopeLink('a'))
  const rows = await logRows(ui)
  expect(rows.length).toBe(10)
  expect(rows.flatMap(r => r.parts).filter(t => t.props?.wrap !== 'truncate-end')).toEqual([])
  expect(rows.filter(r => r.node.type !== 'Box' || r.node.props?.flexDirection !== 'row' || r.node.props?.flexWrap === 'wrap')).toEqual([])
})

test('a rescan with trace.jsonl unchanged reads it no more, and a ledger status change with the trace unchanged moves the slice mark', async ($, on) => {
  const { files, lists } = repo()
  const reads: string[] = []
  const counted = new Proxy(files, { get: (t, k: string) => (k.endsWith('/trace.jsonl') && reads.push(k), t[k]) })
  fakeRepo(on, counted, lists)
  await $.command.run(runCommand)
  const ui = await open($, 'desktop')
  const after = reads.length
  expect(after).toBeGreaterThan(0)
  files[`${A}/ledger.md`] = ledger('implementing', [['01', 'merged'], ['02', 'in-progress', '01']])
  await $.command.run(runCommand)
  await ui.redraw()
  expect(reads.length).toBe(after)
  expect((await logLines(ui)).find(l => l.includes(' 02 Slice 02'))).toMatch(/^\d\d:\d\d ▶ 02 Slice 02 · running /)
  expect(await ui.find({ type: 'Text', text: /^● 1 running$/ })).toBeDefined()
  files[`${A}/trace.jsonl`] = [...TRACE, run('10:11:00', '02', 'path', 'pass')].join('\n')
  await $.command.run(runCommand)
  await ui.redraw()
  expect(reads.length).toBeGreaterThan(after)
  expect((await logLines(ui)).find(l => l.includes(' 02 Slice 02'))).toMatch(/ · path ✗1 ✓2$/)
})

test('back returns to the overview, and a scope that closes while its page is open keeps its page, ending on closed', async ($, on) => {
  const { files, lists } = repo()
  fakeRepo(on, files, lists)
  await $.command.run(runCommand)
  const ui = await open($, 'terminal')
  await ui.press({ key: 'back' })
  expect(await ui.find({ key: 'scope-a' })).toBeDefined()
  await ui.press(scopeLink('a'))
  expect(await ui.find({ key: 'back' })).toBeDefined()
  files[`${A}/ledger.md`] = ledger('closed', [['01', 'merged']])
  await $.command.run(runCommand)
  await ui.redraw()
  expect(await ui.find({ key: 'back' })).toBeDefined()
  expect((await logLines(ui)).at(-1)).toBe('■ closed')
})

// Desktop wraps a Text that holds a nested Text at the nested child instead of cutting it (#1076), so no log
// line nests one: each is a row of sibling Text parts, every part keeping its color.
test('no log line nests a Text in a Text, and each colored part keeps its color, on every surface', async ($, on) => {
  const { files, lists } = repo()
  files[`${A}/ledger.md`] = ledger('merged', [['01', 'merged'], ['02', 'blocked', '01']])
  fakeRepo(on, files, lists)
  await $.command.run(runCommand)
  for (const surface of SURFACES) {
    const ui = await open($, surface)
    const rows = await logRows(ui)
    const nested = rows.flatMap(r => r.parts).filter(t => (t.children ?? []).some(c => typeof c !== 'string'))
    expect(nested.map(text)).toEqual([])
    const color = (line: string, part: string) =>
      rows.find(r => r.text === line)?.parts.find(t => text(t) === part)?.props as { color?: string } | undefined
    expect(color(SLICE_01, ' ✓')?.color).toBe('green')
    expect(color(SLICE_02.replace(' ✓ 02', ' ✗ 02'), ' ✗')?.color).toBe('red')
    expect(rows.find(r => /^\d\d:\d\d ● review /.test(r.text))?.parts.find(t => text(t) === '●')?.props).toMatchObject({ color: 'green' })
    await ui.press({ key: 'back' })
    await ui.unmount()
  }
})

// Only the part that names what the line is about gives up room when the pane is too narrow; the time, the
// marks, the counts, and the duration keep their width.
test('in every log line only the shrink part shrinks, and every other part keeps its width', async ($, on) => {
  const { files, lists } = repo()
  fakeRepo(on, files, lists)
  await $.command.run(runCommand)
  const ui = await open($, 'desktop')
  const rows = (await logRows(ui)).map(r => {
    const parts = (r.node.children ?? []).filter((b): b is Node => typeof b !== 'string' && text(b) !== '')
    return { shrink: parts.filter(b => b.props?.flexShrink === 1).map(text), loose: parts.filter(b => b.props?.flexShrink !== 0 && b.props?.flexShrink !== 1).map(text) }
  })
  expect(rows.flatMap(r => r.loose)).toEqual([])
  expect(rows.map(r => r.shrink)).toEqual([
    [' plan'], [' plan'], ['⋯ 30:00'], [' implement'],
    [' Slice 01'], [' Slice 02'],
    [' implement'], ['⋯ 04:00'], [' review'],
    ['○ document · submit · ship · wrap-up'],
  ])
})

test('a group header leaves no empty part and no stray separator: one with no counts and no time draws its id and title alone', async ($, on) => {
  const { files, lists } = repo([...TRACE.slice(0, 3), run('10:01:00', '02', 'selector', 'pass')])
  files[`${A}/ledger.md`] = ledger('implementing', [['01', 'todo'], ['02', 'in-progress', '01']])
  fakeRepo(on, files, lists)
  await $.command.run(runCommand)
  const ui = await open($, 'terminal')
  const rows = await logRows(ui)
  const parts = (id: string) => rows.find(r => r.text.includes(` ${id} Slice ${id}`))?.parts.map(text)
  expect(rows.flatMap(r => r.parts).map(text).filter(t => t.trim() === '' || t.trim() === '·')).toEqual([])
  expect(parts('01')).toEqual([' 01', ' Slice 01'])
  expect(parts('02')?.slice(0, 4)).toEqual([hm(at('10:01:00')), ' ▶', ' 02', ' Slice 02'])
  expect(parts('02')).toHaveLength(5)
})

test('a blocked command draws a stopped header with no elapsed time, and a blocked end line, each in one row with the command name shrinking', async ($, on) => {
  const { files, lists } = repo([step('10:00:00', 'set', 'review'), step('10:05:00', 'block')], 'merged')
  fakeRepo(on, files, lists)
  await $.command.run(runCommand)
  const ui = await open($, 'desktop')
  const rows = await logRows(ui)
  expect(rows.slice(0, 2).map(r => r.text)).toEqual([`${hm(at('10:00:00'))} ✗ review`, `${hm(at('10:05:00'))} ■ review · 05:00 · blocked`])
  expect(rows[0]?.parts.find(t => text(t) === '✗')?.props).toMatchObject({ color: 'red' })
  expect(rows.slice(0, 2).every(r => r.parts.every(t => t.props?.wrap === 'truncate-end'))).toBe(true)
})

for (const stage of ['merged', 'closed'])
  test(`a ${stage} scope's page draws its Minor queue as one dim line under the DoD line, on every surface`, async ($, on) => {
    const { files, lists } = repo(TRACE, stage)
    files[`${A}/ledger.md`] = `${ledger(stage, [['01', 'merged'], ['02', 'merged', '01'], ['03', 'merged']])}\n**Minors:**\n- 01\n- 03\n`
    fakeRepo(on, files, lists)
    await $.command.run(runCommand)
    for (const surface of SURFACES) {
      const ui = await open($, surface)
      const texts = (await ui.findAll({ type: 'Text' })).map(t => t.text)
      const line = await ui.find({ type: 'Text', text: /^Minors queued: / })
      expect([line?.text, line?.props.dimColor, line?.props.wrap]).toEqual(['Minors queued: 01, 03', true, 'truncate-end'])
      expect(texts.indexOf('Minors queued: 01, 03')).toBe(texts.findIndex(t => t.startsWith('DoD ')) + 1)
      await ui.unmount()
    }
  })

test('a ledger with no Minor queue draws no Minors line', async ($, on) => {
  const { files, lists } = repo()
  fakeRepo(on, files, lists)
  await $.command.run(runCommand)
  const ui = await open($, 'desktop')
  expect(await ui.find({ type: 'Text', text: /Minors/ })).toBeUndefined()
})
