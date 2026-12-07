import { expect } from 'claude-code/testing'
import type { Engine } from 'claude-code/testing'
import { PANE, R, dir, fakeRepo, ledger, runCommand, scopeLink, test } from './testkit'

const SURFACES = ['terminal', 'desktop', 'vscode', 'mobile'] as const
const A = `${R}/scopes/a`
const at = (hms: string, day = '11') => `2026-10-${day}T${hms}.000Z`
// Local wall-clock HH:MM of a trace time, as the log draws it.
const hm = (ts: string) => new Date(Date.parse(ts)).toTimeString().slice(0, 5)
// The kind of a trace line an earlier release wrote and this release no longer reads.
const OLD_KIND = ['fail', 'to', 'pass'].join('-')
// A run shaped like scope-cli-findings, cut after its review started.
const TRACE = [
  `${at('09:00:00')} scope main ledger init feat/x planned`,
  `${at('10:00:00')} scope main ledger stage set implementing`,
  `${at('10:00:30')} 01 main ledger slice 01 in-progress`,
  `${at('10:00:45')} 01 main run path pass 6e9 dirty a.js`,
  `${at('10:01:00')} 02 main dispatch superdev:implementer i1 Build s1`,
  `${at('10:03:00')} 02 main dispatch-end superdev:implementer i1 failed`,
  `${at('10:04:00')} 02 main dispatch-resume i1 ag1 s1 sm1`,
  `${at('10:05:00')} 02 main dispatch-end superdev:implementer i1 completed`,
  `${at('10:05:30')} 02 main dispatch superdev:slice-reviewer r1 Review s1`,
  `${at('10:05:40')} 02 main verdict r1 fail changes-needed 0 i1`,
  `${at('10:05:50')} 02 main dispatch-end superdev:slice-reviewer r1 completed`,
  `${at('10:05:51')} 01 main ${OLD_KIND} a..b ${OLD_KIND} control=0,put-back=1`,
  `${at('10:05:55')} 01 main ledger slice 01 merged a..b`,
  `${at('10:06:00')} scope main ledger stage set merged`,
  `${at('10:10:00')} scope main ledger step set review`,
  `${at('10:11:00')} scope main dispatch superdev:final-reviewer f1 Final s1`,
]
const repo = (trace: string[] = TRACE, stage = 'merged') => ({
  files: {
    [`${A}/ledger.md`]: ledger(stage, [['01', 'merged'], ['02', 'merged', '01']]),
    [`${A}/dod.md`]: '- [x] one — met: ok\n- [ ] two\n',
    ...(trace.length ? { [`${A}/trace.log`]: trace.join('\n') } : {}),
  } as Record<string, string>,
  lists: { [R]: [dir('scopes')], [`${R}/scopes`]: [dir('a')], [A]: [] } as Record<string, ReturnType<typeof dir>[]>,
})

// A run lock touched now: a live run, so a run with no recorded end reads `running`, not `lock stale`.
const held = () => ({ [`${A}/run.lock`]: Date.now() })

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

test('the scope page draws the run as one oldest-first log, with no wave, scope-level, cycle, or simplicity label, on every surface', async ($, on) => {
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
      `${hm(at('10:00:00'))} ■ plan · 1:00:00`,
      `${hm(at('10:00:00'))} ✓ implement`,
      ` ${hm(at('10:00:30'))} ✓ 01 Slice 01 · 05:25`,
      ` ${hm(at('10:01:00'))} 02 Slice 02 · review ×1`,
      `${hm(at('10:01:00'))} ■ implementer · failed · 02:00`,
      `${hm(at('10:04:00'))} ■ implementer · resumed · 01:00`,
      `${hm(at('10:05:30'))} ■ slice-reviewer · 00:20`,
      `${hm(at('10:06:00'))} ■ implement · 06:00`,
      '⋯ 04:00',
      expect.stringMatching(new RegExp(`^${hm(at('10:10:00'))} ● review \\d+:\\d\\d:\\d\\d$`)),
      // The fixture holds no run lock, so the never-ended final-reviewer reads `lock stale`.
      `${hm(at('10:11:00'))} ▶ final-reviewer scope · lock stale`,
      '○ document · submit · ship · wrap-up',
    ])
    await ui.press({ key: 'back' })
    await ui.unmount()
  }
})

test('a line above the log counts the running dispatches, and is absent when none runs', async ($, on) => {
  const { files, lists } = repo()
  fakeRepo(on, files, lists, '/r', undefined, held())
  await $.command.run(runCommand)
  const ui = await open($, 'desktop')
  expect(await ui.find({ type: 'Text', text: /^● 1 running$/ })).toBeDefined()
  await ui.press({ key: 'back' })
  files[`${A}/trace.log`] = [...TRACE, `${at('10:12:00')} scope main final-verdict f1 yes 0`, `${at('10:13:00')} scope main dispatch-end superdev:final-reviewer f1 completed`].join('\n')
  await $.command.run(runCommand)
  await ui.press(scopeLink('a'))
  expect(await ui.find({ type: 'Text', text: /running$/ })).toBeUndefined()
  expect((await logLines(ui)).at(-2)).toBe(`${hm(at('10:11:00'))} ■ final-reviewer scope · 02:00`)
})

test('a trace without step lines draws its stage writes after implement under no command, and no commands-ahead line', async ($, on) => {
  const trace = [...TRACE.slice(0, 14), `${at('10:20:00')} scope main ledger stage set reviewed`, `${at('10:30:00')} scope main ledger stage set documented`]
  const { files, lists } = repo(trace, 'documented')
  fakeRepo(on, files, lists)
  await $.command.run(runCommand)
  const ui = await open($, 'terminal')
  const lines = await logLines(ui)
  expect(lines.slice(-3)).toEqual([`${hm(at('10:06:00'))} stage merged`, `${hm(at('10:20:00'))} stage reviewed`, `${hm(at('10:30:00'))} stage documented`])
  expect(lines.filter(l => /^\d\d:\d\d [✓●] (plan|implement)/.test(l))).toEqual([`${hm(at('09:00:00'))} ✓ plan`, `${hm(at('10:00:00'))} ✓ implement`])
})

test('a scope with no trace opens a page with no log lines; every log line is cut to one row', async ($, on) => {
  const { files, lists } = repo([])
  fakeRepo(on, files, lists)
  await $.command.run(runCommand)
  const ui = await open($, 'desktop')
  expect(await ui.find({ key: 'back' })).toBeDefined()
  expect(await logLines(ui)).toEqual([])
  await ui.press({ key: 'back' })
  files[`${A}/trace.log`] = TRACE.join('\n')
  await $.command.run(runCommand)
  await ui.press(scopeLink('a'))
  const rows = await logRows(ui)
  expect(rows.length).toBeGreaterThan(0)
  expect(rows.flatMap(r => r.parts).filter(t => t.props?.wrap !== 'truncate-end')).toEqual([])
  expect(rows.filter(r => r.node.type !== 'Box' || r.node.props?.flexDirection !== 'row' || r.node.props?.flexWrap === 'wrap')).toEqual([])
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

test("the log draws agents from the run trace alone: another session's dispatch shows like this session's, and a spawn the trace lacks shows nowhere", async ($, on) => {
  const { files, lists } = repo([
    `${at('10:00:00')} 02 main dispatch superdev:implementer i1 Build s1`,
    `${at('10:01:00')} 02 main dispatch superdev:implementer i2 Build s9`,
  ])
  const clock = fakeRepo(on, files, lists, '/r', undefined, held())
  on('agent.spawn', async () => ({ model: 'sonnet', agentId: 'ag7' }))
  await $.command.run(runCommand)
  await $.agent.spawn({ tool_use_id: 'tu7', prompt: `${A}/slicetrees/02`, description: 'Live', subagentType: 'superdev:implementer', provider: { plugin: 'engine', tier: 'core' }, parentModel: 'opus', background: false, fork: false })
  await clock.settle()
  await $.command.run(runCommand)
  const ui = await open($, 'desktop')
  expect((await logLines(ui)).map(l => l.replace(/ · running .*$/, ''))).toEqual([` ${hm(at('10:00:00'))} 02 Slice 02`, `${hm(at('10:00:00'))} ▶ implementer`, `${hm(at('10:01:00'))} ▶ implementer`])
  expect(await ui.find({ type: 'Text', text: /^● 2 running$/ })).toBeDefined()
})

// Desktop wraps a Text that holds a nested Text at the nested child instead of cutting it (#1076), so no log
// line nests one: each is a row of sibling Text parts, every part keeping its color.
test('no log line nests a Text in a Text, and each colored part keeps its color, on every surface', async ($, on) => {
  const { files, lists } = repo([
    ...TRACE.slice(0, 15),
    `${at('10:11:00')} scope main dispatch superdev:final-reviewer f1 Final s1`,
    `${at('10:12:00')} scope main final-verdict f1 no 0`,
    `${at('10:13:00')} scope main dispatch-end superdev:final-reviewer f1 denied`,
    `${at('10:14:00')} 02 main ledger slice 02 blocked`,
    `${at('10:15:00')} scope main dispatch superdev:implementer i9 Fix s1`,
  ])
  fakeRepo(on, files, lists, '/r', undefined, held())
  await $.command.run(runCommand)
  for (const surface of SURFACES) {
    const ui = await open($, surface)
    const rows = await logRows(ui)
    const nested = rows.flatMap(r => r.parts).filter(t => (t.children ?? []).some(c => typeof c !== 'string'))
    expect(nested.map(text)).toEqual([])
    const color = (line: string, part: string) =>
      rows.find(r => r.text === line)?.parts.find(t => text(t) === part)?.props as { color?: string } | undefined
    expect(color(`${hm(at('10:11:00'))} ■ final-reviewer scope · denied · 02:00`, ' · denied')?.color).toBe('red')
    expect(color(`${hm(at('10:01:00'))} ■ implementer · failed · 02:00`, ' · failed')?.color).toBe('red')
    expect(color(` ${hm(at('10:01:00'))} ✗ 02 Slice 02 · review ×1`, ' ✗')?.color).toBe('red')
    expect(color(` ${hm(at('10:00:30'))} ✓ 01 Slice 01 · 05:25`, ' ✓')?.color).toBe('green')
    expect(rows.find(r => r.text.startsWith(`${hm(at('10:15:00'))} ▶ implementer scope · running `))?.parts.find(t => text(t) === '▶')?.props).toMatchObject({ color: 'green' })
    expect(rows.find(r => /^\d\d:\d\d ● review /.test(r.text))?.parts.find(t => text(t) === '●')?.props).toMatchObject({ color: 'green' })
    await ui.press({ key: 'back' })
    await ui.unmount()
  }
})

// Only the part that names what the line is about gives up room when the pane is too narrow; the time, the
// marks, the outcome, and the duration keep their width.
test('in every log line only the shrink part shrinks, and every other part keeps its width', async ($, on) => {
  const dated = [...TRACE.slice(0, 14), `${at('10:20:00', '12')} scope main ledger stage set reviewed`]
  const { files, lists } = repo()
  fakeRepo(on, files, lists)
  const shrinks = async (trace: string[]) => {
    files[`${A}/trace.log`] = trace.join('\n')
    await $.command.run(runCommand)
    const ui = await open($, 'desktop')
    const rows = (await logRows(ui)).map(r => {
      const parts = (r.node.children ?? []).filter((b): b is Node => typeof b !== 'string' && text(b) !== '')
      return { line: r.text, shrink: parts.filter(b => b.props?.flexShrink === 1).map(text), loose: parts.filter(b => b.props?.flexShrink !== 0 && b.props?.flexShrink !== 1).map(text) }
    })
    await ui.unmount()
    return rows
  }
  const stepped = await shrinks(TRACE)
  expect(stepped.flatMap(r => r.loose)).toEqual([])
  expect(stepped.map(r => r.shrink)).toEqual([
    [' plan'], [' plan'], [' implement'],
    [' Slice 01'],
    [' Slice 02'],
    [' implementer'], [' implementer'],
    [' slice-reviewer'],
    [' implement'],
    ['⋯ 04:00'],
    [' review'],
    [' final-reviewer scope'],
    ['○ document · submit · ship · wrap-up'],
  ])
  const stageless = await shrinks(dated)
  expect(stageless.flatMap(r => r.loose)).toEqual([])
  expect(stageless.slice(-3).map(r => r.shrink)).toEqual([['stage merged'], [new Date(Date.parse(at('10:20:00', '12'))).toDateString()], ['stage reviewed']])
})

test('an absent outcome or resume leaves no empty part and no stray separator', async ($, on) => {
  const { files, lists } = repo()
  fakeRepo(on, files, lists, '/r', undefined, held())
  await $.command.run(runCommand)
  const ui = await open($, 'terminal')
  const rows = await logRows(ui)
  const parts = (line: string) => rows.find(r => r.text === line)?.parts.map(text)
  expect(rows.flatMap(r => r.parts).map(text).filter(t => t.trim() === '' || t.trim() === '·')).toEqual([])
  expect(parts(`${hm(at('10:04:00'))} ■ implementer · resumed · 01:00`)).toEqual([`${hm(at('10:04:00'))} ■`, ' implementer', ' · resumed', ' · 01:00'])
  expect(parts(`${hm(at('10:01:00'))} ■ implementer · failed · 02:00`)).toEqual([`${hm(at('10:01:00'))} ■`, ' implementer', ' · failed', ' · 02:00'])
  expect(parts(` ${hm(at('10:01:00'))} 02 Slice 02 · review ×1`)).toEqual([` ${hm(at('10:01:00'))}`, ' 02', ' Slice 02', ' · review ×1'])
  expect(rows.find(r => r.text.startsWith(`${hm(at('10:11:00'))} ▶ final-reviewer scope · running `))?.parts.map(text).slice(0, 3)).toEqual([`${hm(at('10:11:00'))} `, '▶', ' final-reviewer scope'])
})

test('a blocked command draws a stopped header with no elapsed time, and a blocked end line, each in one row with the command name shrinking', async ($, on) => {
  const trace = [`${at('10:00:00')} scope main ledger step set review`, `${at('10:05:00')} scope main ledger step block review`]
  const { files, lists } = repo(trace, 'merged')
  fakeRepo(on, files, lists)
  await $.command.run(runCommand)
  const ui = await open($, 'desktop')
  const rows = await logRows(ui)
  expect(rows.slice(0, 2).map(r => r.text)).toEqual([`${hm(at('10:00:00'))} ✗ review`, `${hm(at('10:05:00'))} ■ review · 05:00 · blocked`])
  expect(rows[0]?.parts.find(t => text(t) === '✗')?.props).toMatchObject({ color: 'red' })
  expect(rows.slice(0, 2).every(r => r.parts.every(t => t.props?.wrap === 'truncate-end'))).toBe(true)
})

test('a running slice absent from the ledger draws one header row with no empty title part and its elapsed time', async ($, on) => {
  const { files, lists } = repo([`${at('10:00:00')} 09 main ledger slice 09 in-progress`])
  fakeRepo(on, files, lists)
  await $.command.run(runCommand)
  const ui = await open($, 'desktop')
  const rows = await logRows(ui)
  expect(rows.length).toBe(1)
  expect(rows[0]?.text).toMatch(new RegExp(`^ ${hm(at('10:00:00'))} ▶ 09 · running \\d+:\\d\\d:\\d\\d$`))
  expect(rows[0]?.parts.map(text).slice(0, 3)).toEqual([` ${hm(at('10:00:00'))}`, ' ▶', ' 09'])
  expect(rows[0]?.parts.find(t => text(t) === ' ▶')?.props).toMatchObject({ color: 'green' })
  expect(rows[0]?.node.props).toMatchObject({ flexDirection: 'row' })
  expect(await ui.find({ key: 'toggle-09' })).toBeDefined()
})

test('a review run shows its outcome and duration and no verdict, also from an older trace that carries verdict lines', async ($, on) => {
  const review = (n: number, verdict: string) => [
    `${at(`10:0${n}:00`)} 02 main dispatch superdev:slice-reviewer r${n} Review s1`,
    `${at(`10:0${n}:10`)} 02 main verdict r${n} ${verdict} 0 i1`,
    `${at(`10:0${n}:20`)} 02 main dispatch-end superdev:slice-reviewer r${n} completed`,
  ]
  const { files, lists } = repo([
    ...review(1, 'pass approved'), ...review(2, 'fail changes-needed'),
    `${at('10:03:00')} scope main dispatch superdev:final-reviewer f1 Final s1`,
    `${at('10:03:10')} scope main final-verdict f1 no 0`,
    `${at('10:03:20')} scope main dispatch-end superdev:final-reviewer f1 denied`,
  ])
  fakeRepo(on, files, lists)
  await $.command.run(runCommand)
  const ui = await open($, 'desktop')
  const rows = (await logRows(ui)).slice(1)
  expect(rows.map(r => r.text)).toEqual([
    `${hm(at('10:01:00'))} ■ slice-reviewer · 00:20`,
    `${hm(at('10:02:00'))} ■ slice-reviewer · 00:20`,
    `${hm(at('10:03:00'))} ■ final-reviewer scope · denied · 00:20`,
  ])
})

test('a merged slice draws one closed group; pressing its open mark shows its lines indented without the slice id, and the choice holds across a rescan', async ($, on) => {
  const round = (n: number, m: number, verdict: string) => [
    `${at(`10:${m}:00`)} 01 main dispatch superdev:slice-reviewer r${n} Review s1`,
    `${at(`10:${m}:10`)} 01 main verdict r${n} ${verdict} 0 i1`,
    `${at(`10:${m}:20`)} 01 main dispatch-end superdev:slice-reviewer r${n} completed`,
  ]
  const { files, lists } = repo([
    `${at('10:00:00')} 01 main ledger slice 01 in-progress`,
    `${at('10:01:00')} 01 main ledger slice 01 blocked`,
    `${at('10:02:00')} 01 main ledger slice 01 in-progress`,
    ...round(1, 10, 'fail changes-needed'), ...round(2, 11, 'pass changes-needed'), ...round(3, 12, 'pass changes-needed'), ...round(4, 13, 'pass approved'),
    `${at('10:30:00')} 01 main ledger slice 01 merged a..b`,
    `${at('10:31:00')} 02 main ledger slice 02 in-progress`,
    `${at('10:32:00')} 02 main ledger slice 02 blocked`,
  ])
  fakeRepo(on, files, lists)
  await $.command.run(runCommand)
  const ui = await open($, 'desktop')
  expect(await logLines(ui)).toEqual([` ${hm(at('10:00:00'))} ✓ 01 Slice 01 · review ×4 · 30:00`, ` ${hm(at('10:31:00'))} ✗ 02 Slice 02 · 01:00`])
  expect((await ui.find({ key: 'toggle-01' }))?.props).toMatchObject({ label: '▸' })
  expect((await ui.find({ key: 'toggle-02' }))?.props).toMatchObject({ label: '▾' })
  await ui.press({ key: 'toggle-01' })
  const rows = await logRows(ui)
  expect(rows.map(r => r.text)).toEqual([
    ` ${hm(at('10:00:00'))} ✓ 01 Slice 01 · review ×4 · 30:00`,
    `${hm(at('10:01:00'))} ■ blocked · 01:00`,
    `${hm(at('10:10:00'))} ■ slice-reviewer · 00:20`,
    `${hm(at('10:11:00'))} ■ slice-reviewer · 00:20`,
    `${hm(at('10:12:00'))} ■ slice-reviewer · 00:20`,
    `${hm(at('10:13:00'))} ■ slice-reviewer · 00:20`,
    '      review ×4',
    ` ${hm(at('10:31:00'))} ✗ 02 Slice 02 · 01:00`,
  ])
  expect(rows.slice(1, 7).every(r => (r.node.props as { paddingLeft?: number }).paddingLeft === 2)).toBe(true)
  // The earlier run's end line inside the group gives up width only at its status part.
  const endParts = (rows[1]?.node.children ?? []).filter((b): b is Node => typeof b !== 'string' && text(b) !== '')
  expect(endParts.filter(b => b.props?.flexShrink === 1).map(text)).toEqual([' blocked'])
  expect(endParts.filter(b => b.props?.flexShrink !== 1).every(b => b.props?.flexShrink === 0)).toBe(true)
  expect(rows[0]?.parts.find(t => text(t) === ' ✓')?.props).toMatchObject({ color: 'green' })
  await $.command.run(runCommand)
  await ui.press({ key: 'toggle-02' })
  expect(await logLines(ui)).toHaveLength(8)
  expect((await ui.find({ key: 'toggle-01' }))?.props).toMatchObject({ label: '▾' })
  expect((await ui.find({ key: 'toggle-02' }))?.props).toMatchObject({ label: '▸' })
})

// TRACE ends on a never-ended scope-level final-reviewer; NEVER_IN_SLICE has one inside slice 02's in-progress group.
const NEVER_IN_SLICE = [...TRACE.slice(0, 2), `${at('10:00:30')} 02 main ledger slice 02 in-progress`, `${at('10:01:00')} 02 main dispatch superdev:implementer i1 Build s1`]
const LOCKS = [
  ['two hours old', () => ({ [`${A}/run.lock`]: Date.now() - 2 * 3600e3 }), true],
  ['absent', () => ({}), true],
  ['five minutes old', () => ({ [`${A}/run.lock`]: Date.now() - 5 * 60e3 }), false],
] as const
for (const [what, lock, isStale] of LOCKS) {
  test(`a never-ended scope-level dispatch under a run lock ${what} draws ${isStale ? 'lock stale with no time and no running line' : 'running and its elapsed time'}, on every surface`, async ($, on) => {
    const { files, lists } = repo(TRACE, 'merged')
    fakeRepo(on, files, lists, '/r', undefined, lock())
    await $.command.run(runCommand)
    for (const surface of SURFACES) {
      const ui = await open($, surface)
      const row = (await logRows(ui)).find(r => r.text.includes('▶ final-reviewer scope'))
      expect(row?.text).toMatch(isStale ? / · lock stale$/ : / · running \d+:\d\d:\d\d$/)
      expect(!!(await ui.find({ type: 'Text', text: /^● 1 running$/ }))).toBe(!isStale)
      await ui.unmount()
    }
  })
  test(`a never-ended dispatch in an in-progress slice's group under a run lock ${what} draws ${isStale ? 'lock stale' : 'running'} on its run line, and the group header keeps running`, async ($, on) => {
    const { files, lists } = repo(NEVER_IN_SLICE, 'implementing')
    files[`${A}/ledger.md`] = ledger('implementing', [['01', 'merged'], ['02', 'in-progress', '01']])
    fakeRepo(on, files, lists, '/r', undefined, lock())
    await $.command.run(runCommand)
    for (const surface of SURFACES) {
      const ui = await open($, surface)
      const rows = (await logRows(ui)).map(r => r.text)
      expect(rows.find(r => r.includes('▶ implementer'))).toMatch(isStale ? / · lock stale$/ : / · running \d+:\d\d:\d\d$/)
      expect(rows.find(r => / 02 Slice 02/.test(r))).toMatch(/ · running \d+:\d\d:\d\d$/)
      await ui.unmount()
    }
  })
}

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
