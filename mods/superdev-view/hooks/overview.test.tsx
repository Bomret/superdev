import { expect } from 'claude-code/testing'
import { PANE, R, dir, fakeRepo, file, ledger, runCommand, scopeLink, test } from './testkit'
import type { Entry } from './testkit'
// --- the overview: collapsible cards on every surface ---

const SURFACES = ['terminal', 'desktop', 'vscode', 'mobile'] as const
const overviewRepo = () => {
  const A = `${R}/scopes/a`
  const files: Record<string, string> = {
    [`${R}/info.json`]: '{"issue-tracker":{"assignee":"stefan"}}',
    [`${A}/ledger.md`]: ledger('implementing', [['01', 'merged'], ['02', 'in-progress'], ['03', 'todo']]),
    [`${A}/dod.md`]: '- [x] one — met: ok\n- [ ] two\n',
    [`${R}/scopes/c/ledger.md`]: ledger('closed', [['01', 'merged']]),
    [`${R}/brainstorm/i.md`]: '---\nstatus: draft\n---\n# Intent: Idea\n',
    [`${R}/kb-pending/a/p.md`]: '---\ntitle: Page\naction: patch\n---\nbody',
    [`${R}/dod-draft-x.md`]: '- [ ] a\n- [ ] b\n',
  }
  const lists: Record<string, Entry[]> = {
    [R]: [file('info.json'), dir('scopes'), dir('brainstorm'), dir('kb-pending'), dir('design'), file('dod-draft-x.md')],
    [`${R}/scopes`]: [dir('a'), dir('c')], [A]: [], [`${R}/scopes/c`]: [],
    [`${R}/brainstorm`]: [file('i.md')], [`${R}/kb-pending`]: [dir('a')], [`${R}/kb-pending/a`]: [file('p.md')],
    [`${R}/design`]: [file('sk.html')],
  }
  return { files, lists }
}
const buttons = async (ui: { findAll: (q: { type: string }) => Promise<{ key: string | undefined }[]> }) => (await ui.findAll({ type: 'Button' })).map(b => b.key)

test('the overview draws framed cards in order, Scopes open, the others closed, each with its value on the right, on every surface', async ($, on) => {
  const { files, lists } = overviewRepo()
  fakeRepo(on, files, lists)
  await $.command.run(runCommand)
  for (const surface of SURFACES) {
    const ui = await $.ui.mount({ plugin: 'superdev-view', surface, ...PANE })
    expect((await ui.findAll({ type: 'Svg' })).length > 0).toBe(surface !== 'terminal')
    expect(await buttons(ui)).toEqual(['section-brainstorm', 'section-scopes', 'section-kb', 'section-design', 'section-drafts'])
    expect((await ui.findAll({ type: 'Markdown' })).map(m => [m.key, m.props.text])).toEqual([['scope-a', '[a](https://superdev.invalid/scope/a)'], ['scope-c', '[c](https://superdev.invalid/scope/c)']])
    expect((await ui.find({ key: 'section-kb' }))?.text).toMatch(/Pending KB pages$/)
    for (const [id, value] of [['brainstorm', '1'], ['scopes', '1 active · 1 closed'], ['kb', '1'], ['design', '1'], ['drafts', '1']]) {
      const card = await ui.find({ key: `card-${id}` })
      expect([card?.props.borderStyle, card?.props.borderDimColor]).toEqual(['round', true])
      expect((await ui.find({ key: `value-${id}` }))?.text).toBe(value)
    }
    for (const hidden of [/Idea/, /^sk$/, /2 criteria/]) expect(await ui.find({ type: 'Text', text: hidden })).toBeUndefined()
    expect(await ui.find({ key: 'kb-a/p.md' })).toBeUndefined()
    await ui.unmount()
  }
})

test('pressing a section header opens or closes it, and the state survives a scope page', async ($, on) => {
  const { files, lists } = overviewRepo()
  fakeRepo(on, files, lists)
  await $.command.run(runCommand)
  for (const surface of SURFACES) {
    const ui = await $.ui.mount({ plugin: 'superdev-view', surface, ...PANE })
    await ui.press({ key: 'section-kb' })
    const row = async () => [(await ui.find({ key: 'kb-a/p.md' }))?.text, (await ui.find({ key: 'kb-a/p.md-value' }))?.text]
    expect(await row()).toEqual(['[Page](https://superdev.invalid/kb/a/p.md)', 'patch'])
    await ui.press({ key: 'section-scopes' })
    expect(await ui.find({ key: 'scope-a' })).toBeUndefined()
    await ui.press({ key: 'section-scopes' })
    await ui.press(scopeLink('a'))
    await ui.press({ key: 'back' })
    expect(await row()).toEqual(['[Page](https://superdev.invalid/kb/a/p.md)', 'patch'])
    expect(await ui.find({ key: 'scope-a' })).toBeDefined()
    await ui.press({ key: 'section-kb' })
    expect(await ui.find({ key: 'kb-a/p.md' })).toBeUndefined()
    await ui.unmount()
  }
})

test('the pending KB pages card names each scope once above its pages, and a page shows its action only when that is not upsert', async ($, on) => {
  const K = `${R}/kb-pending`
  const page = (title: string, action: string) => `---\ntitle: ${title}\naction: ${action}\n---\nbody`
  fakeRepo(on, {
    [`${K}/a/one.md`]: page('One', 'upsert'), [`${K}/a/two.md`]: page('Two', 'delete'), [`${K}/b/one.md`]: page('One', 'patch'),
  }, {
    [R]: [dir('kb-pending')], [K]: [dir('a'), dir('b')], [`${K}/a`]: [file('one.md'), file('two.md')], [`${K}/b`]: [file('one.md')],
  })
  await $.command.run(runCommand)
  for (const surface of SURFACES) {
    const ui = await $.ui.mount({ plugin: 'superdev-view', surface, ...PANE })
    await ui.press({ key: 'section-kb' })
    expect((await ui.find({ key: 'value-kb' }))?.text).toBe('3')
    // The titles and their links are dropped, so what is left shows where each scope line and action sits.
    const card = (await ui.find({ key: 'card-kb' }))?.text ?? ''
    expect(card.replace(/\s+|\[|\]\([^)]*\)|One|Two/g, '')).toMatch(/adeletebpatch$/)
    expect((await ui.findAll({ type: 'Markdown' })).map(m => m.key)).toEqual(['kb-a/one.md', 'kb-a/two.md', 'kb-b/one.md'])
    for (const scope of ['a', 'b']) {
      const heading = await ui.find({ type: 'Text', text: new RegExp(`^${scope}$`) })
      expect([heading?.props.dimColor, heading?.props.wrap]).toEqual([true, 'truncate-end'])
    }
    expect(await ui.find({ key: 'kb-a/one.md-value' })).toBeUndefined()
    await ui.press({ key: 'section-kb' })
    await ui.unmount()
  }
})

test('a design sketch row has nothing on its right, and a DoD draft row has its criteria count there', async ($, on) => {
  const { files, lists } = overviewRepo()
  fakeRepo(on, files, lists)
  await $.command.run(runCommand)
  const first = await $.ui.mount({ plugin: 'superdev-view', surface: 'terminal', ...PANE })
  await first.press({ key: 'section-design' })
  await first.press({ key: 'section-drafts' })
  await first.unmount()
  for (const surface of SURFACES) {
    const ui = await $.ui.mount({ plugin: 'superdev-view', surface, ...PANE })
    expect((await ui.find({ key: 'design-sk' }))?.text).toBe('[sk](https://superdev.invalid/design/sk)')
    expect(await ui.find({ key: 'design-sk-value' })).toBeUndefined()
    expect([(await ui.find({ key: 'draft-x' }))?.text, (await ui.find({ key: 'draft-x-value' }))?.text]).toEqual(['x', '2 criteria'])
    await ui.unmount()
  }
})

const HEX = { merged: '#4c9a6a', 'in-progress': '#d4a72c', 'in-review': '#4a7fd6', blocked: '#d0573f', todo: '#6b6b6b', other: '#6b6b6b' }
// The Svg a keyed Box holds: the harness keeps no key on a leaf, so the pane keys the Box around it.
const svgIn = (box: { children?: unknown } | undefined) => ((box?.children as { props: { source: string; height?: number; width?: number } }[] | undefined) ?? [])[0]?.props
const fills = (svg: string) => [...svg.matchAll(/<rect [^>]*fill="(#[0-9a-f]+)"/g)].map(m => m[1]).filter(f => f !== '#3a3a3a')
const widths = (svg: string) => [...svg.matchAll(/<rect [^>]*width="([\d.]+)"[^>]*fill="(#[0-9a-f]+)"/g)].filter(m => m[2] !== '#3a3a3a').map(m => Number(m[1]))

test('off the terminal each bar is an Svg with no text, the stacked bar 6 px and a scope bar 4 px high, and a status has one color on its square and both bars', async ($, on) => {
  const { files, lists } = statusRepo([['01', 'todo'], ['02', 'merged'], ['03', 'blocked']])
  fakeRepo(on, files, lists)
  await $.command.run(runCommand)
  for (const surface of ['desktop', 'vscode', 'mobile'] as const) {
    const ui = await $.ui.mount({ plugin: 'superdev-view', surface, ...PANE })
    const total = svgIn(await ui.find({ key: 'total-bar' }))
    const scope = svgIn(await ui.find({ key: 'bar-a' }))
    for (const svg of [total, scope]) expect(String(svg?.source)).not.toMatch(/<text/)
    expect([total?.height, scope?.height]).toEqual([6, 4])
    expect(total?.width).toBeUndefined()
    expect(fills(String(total?.source))).toEqual([HEX.merged, HEX.blocked, HEX.todo])
    expect(fills(String(scope?.source))).toEqual([HEX.todo, HEX.merged, HEX.blocked])
    // A legend square is Text in its status's fill: an Svg that small draws nothing on the desktop.
    const squares = (await ui.findAll({ type: 'Text', text: '■' })).map(s => s.props.color)
    expect(squares).toEqual([HEX.merged, HEX.blocked, HEX.todo])
    await ui.unmount()
  }
})

test('on the terminal no Svg draws, the stacked bar is colored glyphs as wide as the card, and one slice among many keeps a glyph', async ($, on) => {
  const rows: [string, string][] = Array.from({ length: 60 }, (_, n) => [String(n + 1).padStart(2, '0'), 'merged'])
  rows.push(['99', 'blocked'])
  const { files, lists } = statusRepo(rows)
  fakeRepo(on, files, lists)
  await $.command.run(runCommand)
  const ui = await $.ui.mount({ plugin: 'superdev-view', surface: 'terminal', ...PANE, props: { ...PANE.props, bodyColumns: 20 } })
  expect(await ui.findAll({ type: 'Svg' })).toEqual([])
  const parts = ((await ui.find({ key: 'total-bar' }))?.children ?? []) as { props: { color: string }; children: unknown }[]
  const cells = parts.map(p => [p.children].flat().join('').length)
  expect(parts.map(p => p.props.color)).toEqual(['green', 'red'])
  expect(cells.reduce((a, b) => a + b, 0)).toBe(16)
  expect(cells[1]).toBeGreaterThanOrEqual(1)
})

test('on a narrow terminal every status with a slice keeps a glyph in the stacked bar, and the glyphs fill the card', async ($, on) => {
  const counts: [string, number][] = [['merged', 1], ['in-progress', 2], ['in-review', 16], ['blocked', 2], ['todo', 15]]
  const rows = counts.flatMap(([status, n], k) => Array.from({ length: n }, (_, i): [string, string] => [`${k}${String(i).padStart(2, '0')}`, status]))
  const { files, lists } = statusRepo(rows)
  fakeRepo(on, files, lists)
  await $.command.run(runCommand)
  const ui = await $.ui.mount({ plugin: 'superdev-view', surface: 'terminal', ...PANE, props: { ...PANE.props, bodyColumns: 9 } })
  const parts = ((await ui.find({ key: 'total-bar' }))?.children ?? []) as { children: unknown }[]
  const cells = parts.map(p => [p.children].flat().join('').length)
  expect([Math.min(...cells), cells.reduce((a, b) => a + b, 0)]).toEqual([1, 5])
})

test('off the terminal every bar clips to its own id, so bars inlined into one document stay apart', async ($, on) => {
  const { files, lists } = statusRepo([['01', 'todo'], ['02', 'merged']])
  files[`${R}/scopes/b/ledger.md`] = ledger('implementing', [['01', 'merged']])
  lists[`${R}/scopes`] = [dir('a'), dir('b'), dir('c')]
  lists[`${R}/scopes/b`] = []
  fakeRepo(on, files, lists)
  await $.command.run(runCommand)
  const ui = await $.ui.mount({ plugin: 'superdev-view', surface: 'desktop', ...PANE })
  const ids = await Promise.all(['total-bar', 'bar-a', 'bar-b'].map(async k => {
    const svg = String(svgIn(await ui.find({ key: k }))?.source)
    const id = svg.match(/<clipPath id="([^"]+)"/)?.[1]
    return [id, svg.includes(`url(#${id})`), /^[a-zA-Z0-9_-]+$/.test(String(id))]
  }))
  expect(ids.every(([, used, clean]) => used && clean)).toBe(true)
  expect(new Set(ids.map(([id]) => id)).size).toBe(3)
})

test('no ledger text reaches an Svg source on desktop, neither a status nor a slice title', async ($, on) => {
  const { files, lists } = statusRepo([])
  files[`${R}/scopes/a/ledger.md`] = '**Stage:** implementing\n**Branch:** feat/x\n\n| id | issue | title | type | depends-on | status | range |\n|---|---|---|---|---|---|---|\n' +
    '| 01 | #01 | <text>evil</text> | behavior | — | <x | — |\n| 02 | #02 | Slice 02 | behavior | — | merged | — |\n'
  fakeRepo(on, files, lists)
  await $.command.run(runCommand)
  const ui = await $.ui.mount({ plugin: 'superdev-view', surface: 'desktop', ...PANE })
  const sources = (await ui.findAll({ type: 'Svg' })).map(s => String(s.props.source))
  expect([sources.length > 0, (await legend(ui)).includes('■<x150%')]).toEqual([true, true])
  expect(sources.filter(s => s.includes('<x') || s.includes('evil') || s.includes('<text'))).toEqual([])
})

test('off the terminal one slice among many keeps a visible segment in the stacked bar', async ($, on) => {
  const rows: [string, string][] = Array.from({ length: 200 }, (_, n) => [String(n + 1).padStart(3, '0'), 'merged'])
  rows.push(['999', 'blocked'])
  const { files, lists } = statusRepo(rows)
  fakeRepo(on, files, lists)
  await $.command.run(runCommand)
  const ui = await $.ui.mount({ plugin: 'superdev-view', surface: 'desktop', ...PANE })
  const w = widths(String(svgIn(await ui.find({ key: 'total-bar' }))?.source))
  expect(w.length).toBe(2)
  expect(w[1]! >= 1.5).toBe(true)
  expect(Math.round(w.reduce((a, b) => a + b, 0))).toBe(100)
})

// The Scopes card's summary and legend count the active scopes' slices only.
const statusRepo = (rows: [string, string][], closedRows: [string, string][] = [['01', 'merged']]) => {
  const files: Record<string, string> = {
    [`${R}/scopes/a/ledger.md`]: ledger('implementing', rows),
    [`${R}/scopes/c/ledger.md`]: ledger('closed', closedRows),
  }
  const lists: Record<string, Entry[]> = { [R]: [dir('scopes')], [`${R}/scopes`]: [dir('a'), dir('c')], [`${R}/scopes/a`]: [], [`${R}/scopes/c`]: [] }
  return { files, lists }
}
const legend = async (ui: { findAll: (q: { type: string }) => Promise<{ key: string | undefined; text: string }[]> }) =>
  (await ui.findAll({ type: 'Box' })).filter(b => b.key?.startsWith('legend-')).map(b => b.text)

test('the Scopes card counts the active scopes\' slices in its summary and legend, rounded, in status order, on every surface', async ($, on) => {
  const { files, lists } = statusRepo([['01', 'todo'], ['02', 'merged'], ['03', 'in-progress']], [['01', 'merged'], ['02', 'merged']])
  fakeRepo(on, files, lists)
  await $.command.run(runCommand)
  for (const surface of SURFACES) {
    const ui = await $.ui.mount({ plugin: 'superdev-view', surface, ...PANE })
    expect([(await ui.find({ key: 'merged-share' }))?.text, (await ui.find({ key: 'slice-count' }))?.text]).toEqual(['33% merged', '1 / 3 slices'])
    expect(await legend(ui)).toEqual(['■merged133%', '■in-progress133%', '■todo133%'])
    await ui.unmount()
  }
})

test('the legend lists only statuses with a slice, an unknown status after the known ones in gray, and an empty status cell as —', async ($, on) => {
  const { files, lists } = statusRepo([['01', 'blocked'], ['02', 'weird'], ['03', ''], ['04', 'merged'], ['05', 'merged'], ['06', 'merged']])
  fakeRepo(on, files, lists)
  await $.command.run(runCommand)
  const ui = await $.ui.mount({ plugin: 'superdev-view', surface: 'terminal', ...PANE })
  expect(await legend(ui)).toEqual(['■merged350%', '■blocked117%', '■weird117%', '■—117%'])
  expect((await ui.find({ key: 'merged-share' }))?.text).toBe('50% merged')
  const swatches = (await ui.findAll({ type: 'Text', text: '■' })).map(s => s.props.color)
  expect(swatches).toEqual(['green', 'red', 'gray', 'gray'])
})

test('with no active scope no summary or legend draws', async ($, on) => {
  fakeRepo(on, { [`${R}/scopes/c/ledger.md`]: ledger('closed', [['01', 'merged']]) }, { [R]: [dir('scopes')], [`${R}/scopes`]: [dir('c')], [`${R}/scopes/c`]: [] })
  await $.command.run(runCommand)
  const none = await $.ui.mount({ plugin: 'superdev-view', surface: 'desktop', ...PANE })
  expect(await none.find({ key: 'slice-count' })).toBeUndefined()
  expect(await legend(none)).toEqual([])
})

test('active scopes that hold no slice read 0 / 0 slices with no bar or legend', async ($, on) => {
  const empty = statusRepo([])
  fakeRepo(on, empty.files, empty.lists)
  await $.command.run(runCommand)
  const ui = await $.ui.mount({ plugin: 'superdev-view', surface: 'desktop', ...PANE })
  expect((await ui.find({ key: 'slice-count' }))?.text).toBe('0 / 0 slices')
  expect(await legend(ui)).toEqual([])
  expect(await ui.find({ key: 'total-bar' })).toBeUndefined()
})

test('a section with no item is absent, and Scopes with no active scope says so above its closed scopes', async ($, on) => {
  fakeRepo(on, { [`${R}/scopes/c/ledger.md`]: ledger('closed', [['01', 'merged']]) }, { [R]: [dir('scopes'), dir('brainstorm'), dir('design')], [`${R}/scopes`]: [dir('c')], [`${R}/scopes/c`]: [], [`${R}/brainstorm`]: [], [`${R}/design`]: [] })
  await $.command.run(runCommand)
  const ui = await $.ui.mount({ plugin: 'superdev-view', surface: 'terminal', ...PANE })
  expect(await buttons(ui)).toEqual(['section-scopes'])
  expect(await ui.find({ type: 'Text', text: /no active scope/ })).toBeDefined()
})

test('a scope row shows its name, its stage in color on the right, a bar segment per slice, and its counts, and opens the scope', async ($, on) => {
  const { files, lists } = overviewRepo()
  fakeRepo(on, files, lists)
  await $.command.run(runCommand)
  for (const surface of SURFACES) {
    const ui = await $.ui.mount({ plugin: 'superdev-view', surface, ...PANE })
    expect((await ui.find({ key: 'scope-a' }))?.props.text).toBe('[a](https://superdev.invalid/scope/a)')
    expect((await ui.find({ key: 'scope-a' }))?.props.dimColor).toBeFalsy()
    const name = await ui.find({ key: 'scope-name-a' })
    expect([name?.props.flexShrink, name?.props.minWidth]).toEqual([1, 0])
    const stage = await ui.find({ key: 'stage-a' })
    expect([stage?.text, stage?.props.flexShrink]).toEqual(['implementing', 0])
    expect((await ui.findAll({ type: 'Text', text: 'implementing' })).map(t => t.props.color)).toEqual(['yellow'])
    const bar = await ui.find({ key: 'bar-a' })
    if (surface === 'terminal') expect((bar?.children as { props: { color: string }; children: unknown }[]).map(c => [c.props.color, [c.children].flat().join('')])).toEqual([['green', '▬'], ['yellow', '▬'], ['gray', '▬']])
    else expect([svgIn(bar)?.height, fills(String(svgIn(bar)?.source))]).toEqual([4, [HEX.merged, HEX['in-progress'], HEX.todo]])
    expect(await ui.find({ type: 'Text', text: /^1\/3 slices · DoD 1\/2 · 1 running$/ })).toBeDefined()
    await ui.press(scopeLink('a'))
    expect(await ui.find({ key: 'back' })).toBeDefined()
    await ui.press({ key: 'back' })
    await ui.unmount()
  }
})

test('the Scopes header shows the active and the closed counts on its right', async ($, on) => {
  const { files, lists } = overviewRepo()
  fakeRepo(on, files, lists)
  await $.command.run(runCommand)
  const ui = await $.ui.mount({ plugin: 'superdev-view', surface: 'desktop', ...PANE })
  expect((await ui.find({ key: 'section-scopes' }))?.text).toMatch(/Scopes$/)
  expect((await ui.find({ key: 'value-scopes' }))?.text).toBe('1 active · 1 closed')
})

test('in a narrow pane a card header keeps its value whole and lets the name give up width', async ($, on) => {
  const { files, lists } = overviewRepo()
  fakeRepo(on, files, lists)
  await $.command.run(runCommand)
  const ui = await $.ui.mount({ plugin: 'superdev-view', surface: 'desktop', ...PANE, props: { ...PANE.props, bodyColumns: 20 } })
  for (const id of ['scopes', 'brainstorm', 'kb']) {
    const name = await ui.find({ key: `name-${id}` })
    const value = await ui.find({ key: `value-${id}` })
    expect([name?.props.flexShrink, name?.props.minWidth]).toEqual([1, 0])
    expect(value?.props.flexShrink).toBe(0)
  }
})

test('the overview starts with the assignee and the root path, with the home folder as ~', async ($, on) => {
  const { files, lists } = overviewRepo()
  fakeRepo(on, files, lists)
  await $.command.run(runCommand)
  const ui = await $.ui.mount({ plugin: 'superdev-view', surface: 'mobile', ...PANE })
  const texts = (await ui.findAll({ type: 'Text' })).map(t => t.text)
  expect(texts.slice(0, 2)).toEqual(['🪪 stefan', '~'])
})

const assigneeLine = async ($: Parameters<Parameters<typeof test>[1]>[0], on: Parameters<Parameters<typeof test>[1]>[1], info: string) => {
  const { files, lists } = overviewRepo()
  fakeRepo(on, { ...files, [`${R}/info.json`]: info }, lists)
  await $.command.run(runCommand)
  const ui = await $.ui.mount({ plugin: 'superdev-view', surface: 'mobile', ...PANE })
  return (await ui.findAll({ type: 'Text' }))[0]
}

test('the assignee line shows the display name when info.json carries one', async ($, on) => {
  expect((await assigneeLine($, on, '{"issue-tracker":{"assignee":"stefan","displayName":"Stefan Reichel"}}'))?.text).toBe('🪪 Stefan Reichel')
})

test('a long display name stays on one row, cut at its end', async ($, on) => {
  const line = await assigneeLine($, on, `{"issue-tracker":{"assignee":"stefan","displayName":"${'Stefan Reichel '.repeat(8)}"}}`)
  expect(line?.props.wrap).toBe('truncate-end')
})

for (const name of ['""', '"  "', 'null', '42', '{"first":"Stefan"}'])
  test(`a display name of ${name} leaves the identifier on the assignee line`, async ($, on) => {
    expect((await assigneeLine($, on, `{"issue-tracker":{"assignee":"stefan","displayName":${name}}}`))?.text).toBe('🪪 stefan')
  })

test('an info.json of null draws no assignee line, and the overview renders its path line and Scopes card', async ($, on) => {
  const { files, lists } = overviewRepo()
  fakeRepo(on, { ...files, [`${R}/info.json`]: 'null' }, lists)
  await $.command.run(runCommand)
  const ui = await $.ui.mount({ plugin: 'superdev-view', surface: 'mobile', ...PANE })
  expect((await ui.findAll({ type: 'Text' }))[0]?.text).toBe('~')
  expect(await ui.find({ key: 'card-scopes' })).toBeDefined()
})

test('only the issue-tracker role names the assignee: other roles add no entry', async ($, on) => {
  const info = '{"issue-tracker":{"assignee":"stefan","displayName":"Stefan Reichel"},"code-host":{"pushTimeoutMs":5000},"verification":{"testSlots":2}}'
  expect((await assigneeLine($, on, info))?.text).toBe('🪪 Stefan Reichel')
})

for (const [what, info, drawn] of [
  ['an identifier alone draws the identifier', '{"issue-tracker":{"assignee":"stefan"}}', '🪪 stefan'],
  ['a display name with no identifier draws the name', '{"issue-tracker":{"displayName":"Stefan Reichel"}}', '🪪 Stefan Reichel'],
  ['an identifier of none draws no line, whatever the display name holds', '{"issue-tracker":{"assignee":"none","displayName":"Stefan Reichel"}}', '~'],
  ['an identifier of none alone draws no line', '{"issue-tracker":{"assignee":"none"}}', '~'],
  ['an identifier of none padded with spaces draws no line', '{"issue-tracker":{"assignee":" none ","displayName":"Stefan Reichel"}}', '~'],
  ['an identifier padded with spaces draws the identifier trimmed', '{"issue-tracker":{"assignee":"  stefan  "}}', '🪪 stefan'],
  ['a blank identifier draws no line', '{"issue-tracker":{"assignee":"  "}}', '~'],
  ['a non-string identifier draws no line', '{"issue-tracker":{"assignee":42}}', '~'],
  ['no issue-tracker role draws no line', '{"code-host":{"assignee":"stefan"}}', '~'],
  ['an issue-tracker role of null draws no line', '{"issue-tracker":null}', '~'],
  ['an issue-tracker role that is a string draws no line', '{"issue-tracker":"stefan"}', '~'],
  ['an issue-tracker role that is an array draws no line', '{"issue-tracker":["stefan"]}', '~'],
  ['a top level that is an array draws no line', '[{"assignee":"stefan"}]', '~'],
  ['a top level that is a number draws no line', '42', '~'],
  ['a top level that is a string draws no line', '"stefan"', '~'],
  ['malformed JSON draws no line', '{"issue-tracker":', '~'],
] as const)
  test(`${what}, and the overview renders`, async ($, on) => {
    expect((await assigneeLine($, on, info))?.text).toBe(drawn)
  })

test('an unreadable info.json draws no assignee line, and the overview renders', async ($, on) => {
  const { files, lists } = overviewRepo()
  delete files[`${R}/info.json`]
  fakeRepo(on, files, lists)
  await $.command.run(runCommand)
  const ui = await $.ui.mount({ plugin: 'superdev-view', surface: 'mobile', ...PANE })
  expect((await ui.findAll({ type: 'Text' }))[0]?.text).toBe('~')
  expect(await ui.find({ key: 'card-scopes' })).toBeDefined()
})

test('a press writes no file', async ($, on) => {
  const { files, lists } = overviewRepo()
  fakeRepo(on, files, lists)
  let writes = 0
  on('fs.write', async () => {
    writes++
    return { deny: 'no writes' }
  })
  await $.command.run(runCommand)
  const ui = await $.ui.mount({ plugin: 'superdev-view', surface: 'terminal', ...PANE })
  for (const key of ['section-brainstorm', 'section-scopes', 'section-scopes']) await ui.press({ key })
  await ui.press(scopeLink('a'))
  await ui.press({ key: 'back' })
  expect(writes).toBe(0)
})

test('the Scopes card lists closed scopes after active ones as dim rows with closed on the right, and a press opens its whole log', async ($, on) => {
  const { files, lists } = overviewRepo()
  files[`${R}/scopes/c/trace.jsonl`] = '{"ts":"2026-10-11T10:00:00.000Z","slice":"scope","kind":"step","op":"set","name":"plan"}\n{"ts":"2026-10-11T11:00:00.000Z","slice":"scope","kind":"step","op":"clear"}'
  fakeRepo(on, files, lists)
  await $.command.run(runCommand)
  for (const surface of SURFACES) {
    const ui = await $.ui.mount({ plugin: 'superdev-view', surface, ...PANE })
    expect((await ui.findAll({ type: 'Markdown' })).map(m => m.key)).toEqual(['scope-a', 'scope-c'])
    expect((await ui.findAll({ type: 'Text', text: /^closed$/ })).map(t => t.props.color)).toEqual(['gray'])
    expect((await ui.find({ key: 'scope-c' }))?.props.dimColor).toBe(true)
    expect((await ui.find({ key: 'stage-c' }))?.text).toBe('closed')
    expect(await ui.find({ key: 'bar-c' })).toBeUndefined()
    expect(await ui.find({ type: 'Text', text: /^1\/1 slices · DoD 0\/0 · 0 running$/ })).toBeUndefined()
    await ui.press(scopeLink('c'))
    expect(await ui.find({ key: 'back' })).toBeDefined()
    expect(await ui.find({ type: 'Text', text: /^ plan$/ })).toBeDefined()
    expect(await ui.find({ type: 'Text', text: /^✓$/ })).toBeDefined()
    expect(await ui.find({ type: 'Text', text: /^●$/ })).toBeUndefined()
    expect(await ui.find({ type: 'Text', text: /^■ closed$/ })).toBeDefined()
    await ui.press({ key: 'back' })
    await ui.unmount()
  }
})

test("the pane reads a closed scope's unchanged trace once, across scans and its page", async ($, on) => {
  const { files, lists } = overviewRepo()
  files[`${R}/scopes/c/trace.jsonl`] = '{"ts":"2026-10-11T10:00:00.000Z","slice":"scope","kind":"step","op":"set","name":"plan"}'
  const reads: string[] = []
  const counted = new Proxy(files, { get: (t, k: string) => (k.endsWith('/trace.jsonl') && reads.push(k), t[k]) })
  fakeRepo(on, counted, lists)
  await $.command.run(runCommand)
  await $.command.run(runCommand)
  const ui = await $.ui.mount({ plugin: 'superdev-view', surface: 'terminal', ...PANE })
  expect(reads.filter(p => p.includes('/scopes/c/')).length).toBe(1)
  await ui.press(scopeLink('c'))
  await $.command.run(runCommand)
  expect(reads.filter(p => p.includes('/scopes/c/')).length).toBe(1)
  expect(await ui.find({ type: 'Text', text: /^ plan$/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /^[✓●]$/ })).toBeDefined()
})

test('closed scopes list the most recently closed first, by the trace\'s last step record, and one with no trace.jsonl last', async ($, on) => {
  const closedTrace = (at: string) => `{"ts":"2026-10-01T09:00:00.000Z","slice":"scope","kind":"step","op":"set","name":"wrap-up"}\n{"ts":"${at}","slice":"scope","kind":"step","op":"clear"}\n{"ts":"2026-10-20T09:00:00.000Z","slice":"01","kind":"run","run":"path","outcome":"pass"}\n`
  const files: Record<string, string> = {
    [`${R}/scopes/a/ledger.md`]: ledger('implementing', [['01', 'todo']]),
    [`${R}/scopes/old/ledger.md`]: ledger('closed', [['01', 'merged']]),
    [`${R}/scopes/old/trace.jsonl`]: closedTrace('2026-10-11T10:00:00.000Z'),
    [`${R}/scopes/new/ledger.md`]: ledger('closed', [['01', 'merged']]),
    [`${R}/scopes/new/trace.jsonl`]: closedTrace('2026-10-12T09:00:00.000Z'),
    [`${R}/scopes/bare/ledger.md`]: ledger('closed', [['01', 'merged']]),
  }
  const lists: Record<string, Entry[]> = { [R]: [dir('scopes')], [`${R}/scopes`]: [dir('a'), dir('bare'), dir('old'), dir('new')], [`${R}/scopes/a`]: [], [`${R}/scopes/old`]: [], [`${R}/scopes/new`]: [], [`${R}/scopes/bare`]: [] }
  fakeRepo(on, files, lists)
  await $.command.run(runCommand)
  const ui = await $.ui.mount({ plugin: 'superdev-view', surface: 'desktop', ...PANE })
  expect((await ui.findAll({ type: 'Markdown' })).map(m => m.key)).toEqual(['scope-a', 'scope-new', 'scope-old', 'scope-bare'])
})

test('the Scopes card shows the five most recently closed scopes, and a press shows the rest and folds them again', async ($, on) => {
  const names = ['c1', 'c2', 'c3', 'c4', 'c5', 'c6', 'c7']
  const files: Record<string, string> = { [`${R}/scopes/a/ledger.md`]: ledger('implementing', [['01', 'todo']]) }
  const lists: Record<string, Entry[]> = { [R]: [dir('scopes')], [`${R}/scopes`]: [dir('a'), ...names.map(dir)], [`${R}/scopes/a`]: [] }
  names.forEach((n, i) => {
    files[`${R}/scopes/${n}/ledger.md`] = ledger('closed', [['01', 'merged']])
    files[`${R}/scopes/${n}/trace.jsonl`] = `{"ts":"2026-10-0${i + 1}T10:00:00.000Z","slice":"scope","kind":"step","op":"clear"}\n`
    lists[`${R}/scopes/${n}`] = []
  })
  fakeRepo(on, files, lists)
  await $.command.run(runCommand)
  const closedKeys = async (ui: { findAll: (q: { type: string }) => Promise<{ key: string | undefined }[]> }) =>
    (await ui.findAll({ type: 'Markdown' })).map(m => m.key).filter(k => k !== 'scope-a')
  for (const surface of SURFACES) {
    const ui = await $.ui.mount({ plugin: 'superdev-view', surface, ...PANE })
    expect(await closedKeys(ui)).toEqual(['scope-c7', 'scope-c6', 'scope-c5', 'scope-c4', 'scope-c3'])
    expect((await ui.find({ key: 'closed-more' }))?.text).toMatch(/2 more closed$/)
    await ui.unmount()
  }
  const ui = await $.ui.mount({ plugin: 'superdev-view', surface: 'desktop', ...PANE })
  await ui.press({ key: 'closed-more' })
  expect(await closedKeys(ui)).toEqual(['scope-c7', 'scope-c6', 'scope-c5', 'scope-c4', 'scope-c3', 'scope-c2', 'scope-c1'])
  expect((await ui.find({ key: 'closed-more' }))?.text).toMatch(/show fewer$/)
  await ui.press({ key: 'closed-more' })
  expect((await closedKeys(ui)).length).toBe(5)
})

test('five or fewer closed scopes draw no fold', async ($, on) => {
  const { files, lists } = overviewRepo()
  fakeRepo(on, files, lists)
  await $.command.run(runCommand)
  const ui = await $.ui.mount({ plugin: 'superdev-view', surface: 'terminal', ...PANE })
  expect(await ui.find({ key: 'closed-more' })).toBeUndefined()
})

test('a closed scope whose run root is removed leaves the list, and its open page returns to the overview', async ($, on) => {
  const { files, lists } = overviewRepo()
  fakeRepo(on, files, lists)
  await $.command.run(runCommand)
  const ui = await $.ui.mount({ plugin: 'superdev-view', surface: 'desktop', ...PANE })
  await ui.press(scopeLink('c'))
  expect(await ui.find({ key: 'back' })).toBeDefined()
  lists[`${R}/scopes`] = [dir('a')]
  delete files[`${R}/scopes/c/ledger.md`]
  await $.command.run(runCommand)
  await ui.redraw()
  expect(await ui.find({ key: 'back' })).toBeUndefined()
  expect(await ui.find({ key: 'scope-c' })).toBeUndefined()
  expect(await ui.find({ key: 'scope-a' })).toBeDefined()
})

// --- a press on a staged page ---

type Kit = Parameters<Parameters<typeof test>[1]>
// A staged page as [scope, file name, frontmatter title]; a page with an empty title has no frontmatter.
type Staged = [scope: string, name: string, title: string]
const K = `${R}/kb-pending`

// A mounted pane over `pages` with the Pending KB pages card open. `press` presses a page's link, `runs` holds each
// command beside git's, and `toasts` each toast's text. `exitCode` is the open command's.
const stagedPane = async ($: Kit[0], on: Kit[1], pages: Staged[], { info = { platform: 'macos' } as object, surface = 'desktop' as 'desktop' | 'terminal' | 'mobile', exitCode = 0 } = {}) => {
  const scopes = [...new Set(pages.map(p => p[0]))]
  const files = Object.fromEntries(pages.map(([s, f, title]) => [`${K}/${s}/${f}`, title ? `---\ntitle: ${title}\n---\nbody` : 'body']))
  const lists: Record<string, Entry[]> = {
    [R]: [dir('kb-pending')], [K]: scopes.map(dir),
    ...Object.fromEntries(scopes.map(s => [`${K}/${s}`, pages.filter(p => p[0] === s).map(p => file(p[1]))])),
  }
  const other = { exitCode, calls: [] as { argv: readonly string[]; env: unknown }[] }
  const toasts: (string | undefined)[] = []
  on('session.info', async () => ({ value: info as never }))
  on('ui.toast', async (_$, e) => { toasts.push(e.text); return { value: undefined } })
  const clock = fakeRepo(on, files, lists, '/r', undefined, {}, true, new Set(), {}, other)
  await $.command.run(runCommand)
  const ui = await $.ui.mount({ plugin: 'superdev-view', surface, ...PANE })
  await ui.press({ key: 'section-kb' })
  const press = async (scope: string, name: string) => {
    const key = `kb-${scope}/${name}`
    const href = /\((https:[^()]*)\)$/.exec((await ui.find({ key }))?.text ?? '')?.[1] ?? ''
    await ui.press({ key, link: { href } })
    await clock.settle()
  }
  return { ui, press, runs: other.calls, toasts }
}

for (const [platform, command] of [['macos', 'open'], ['linux', 'sh'], ['windows', 'powershell.exe']] as const)
  test(`a press on a staged page's title runs the open command once on the page's absolute path on ${platform}`, async ($, on) => {
    const { press, runs, toasts } = await stagedPane($, on, [['a', 'p.md', 'Page']], { info: { platform } })
    await press('a', 'p.md')
    expect(runs.map(r => r.argv[0])).toEqual([command])
    const page = `${K}/a/p.md`
    if (platform === 'windows') expect(runs[0]!.env).toEqual({ SUPERDEV_PAGE: page.replaceAll('/', '\\') })
    else expect(runs[0]!.argv.at(-1)).toBe(page)
    expect(toasts).toEqual([])
  })

for (const [what, pages] of [
  ['one title in one scope', [['a', 'one.md', 'Same'], ['a', 'two.md', 'Same']]],
  ['one title in two scopes', [['a', 'p.md', 'Same'], ['b', 'p.md', 'Same']]],
  ['the scopes and files a-b/c.md and a/b-c.md', [['a-b', 'c.md', 'Same'], ['a', 'b-c.md', 'Same']]],
] as [string, Staged[]][])
  test(`staged pages with ${what} each open their own file`, async ($, on) => {
    const { press, runs } = await stagedPane($, on, pages)
    for (const [scope, name] of pages) await press(scope, name)
    expect(runs.map(r => r.argv.at(-1))).toEqual(pages.map(([scope, name]) => `${K}/${scope}/${name}`))
  })

test('a staged page whose scope and file name hold spaces, parentheses, #, %, ?, and non-ASCII letters opens, its link address encoded', async ($, on) => {
  const scope = 'my (1) #%?é'
  const name = 'p )(#%?ü.md'
  const { ui, press, runs } = await stagedPane($, on, [[scope, name, 'Page']])
  expect((await ui.find({ key: `kb-${scope}/${name}` }))?.text).toBe('[Page](https://superdev.invalid/kb/my%20%281%29%20%23%25%3F%C3%A9/p%20%29%28%23%25%3F%C3%BC.md)')
  await press(scope, name)
  expect(runs.map(r => r.argv.at(-1))).toEqual([`${K}/${scope}/${name}`])
})

// `Start-Process -FilePath` reads `[` and `]` as a wildcard, which can open another file.
test('on windows the open command takes a page path with brackets literally', async ($, on) => {
  const { press, runs } = await stagedPane($, on, [['a', 'p[1].md', 'Page'], ['a', 'p1.md', 'Other']], { info: { platform: 'windows' } })
  await press('a', 'p[1].md')
  expect(runs.map(r => [r.argv.at(-1), r.env])).toEqual([['Invoke-Item -LiteralPath $env:SUPERDEV_PAGE', { SUPERDEV_PAGE: `${K}/a/p[1].md`.replaceAll('/', '\\') }]])
})

// The text the pane hands the surface for each title: one link, every ASCII punctuation character of the title escaped.
const PUNCTUATION = '!"#$%&\'()*+,-./:;<=>?@[\\]^_`{|}~'
for (const [what, title, shown] of [
  ['every ASCII punctuation character', PUNCTUATION, [...PUNCTUATION].map(c => `\\${c}`).join('')],
  ['brackets, a backslash, a backtick, and emphasis marks', '[a] \\ `b` *c* _d_ ~e~ <f>', '\\[a\\] \\\\ \\`b\\` \\*c\\* \\_d\\_ \\~e\\~ \\<f\\>'],
  ['an entity', 'A &amp; B', 'A \\&amp\\; B'],
  ['a leading #', '# Heading', '\\# Heading'],
  ['a leading -', '- item', '\\- item'],
  ['a leading 1.', '1. first', '1\\. first'],
  ['web addresses', 'see http://example.com/x or www.example.com', 'see http\\:\\/\\/example\\.com\\/x or www\\.example\\.com'],
  ['letters outside ASCII and digits', 'Über 42 Brücken', 'Über 42 Brücken'],
] as const)
  test(`a title with ${what} reaches the surface as the text of one link`, async ($, on) => {
    const { ui } = await stagedPane($, on, [['a', 'p.md', title]])
    expect((await ui.find({ key: 'kb-a/p.md' }))?.text).toBe(`[${shown}](https://superdev.invalid/kb/a/p.md)`)
  })

test('a file name that stands in for a missing title is escaped like a title, and its row opens the page', async ($, on) => {
  const name = 'a_b*[1].md'
  const { ui, press, runs } = await stagedPane($, on, [['a', name, '']])
  expect((await ui.find({ key: `kb-a/${name}` }))?.text).toBe('[a\\_b\\*\\[1\\]\\.md](https://superdev.invalid/kb/a/a_b*%5B1%5D.md)')
  await press('a', name)
  expect(runs.map(r => r.argv.at(-1))).toEqual([`${K}/a/${name}`])
})

for (const [what, info, options, ran] of [
  ['on WSL', { platform: 'wsl' }, {}, 0],
  ['on an unknown system', { platform: 'unknown' }, {}, 0],
  ['in a hosted session', { platform: 'linux', isHosted: true }, {}, 0],
  ['in a session on another machine', { platform: 'macos', isWorkspaceRemote: true }, {}, 0],
  ['from a mobile surface', { platform: 'macos' }, { surface: 'mobile' }, 0],
  ['when the open command fails', { platform: 'macos' }, { exitCode: 1 }, 1],
] as const)
  test(`a press on a staged page's title ${what} shows the page's path in a toast, and the pane stays usable`, async ($, on) => {
    const { ui, press, runs, toasts } = await stagedPane($, on, [['a', 'p.md', 'Page']], { info, ...options })
    await press('a', 'p.md')
    expect(runs.length).toBe(ran)
    expect(toasts).toEqual([`Staged page: ${K}/a/p.md`])
    await ui.press({ key: 'section-kb' })
    expect(await ui.find({ key: 'kb-a/p.md' })).toBeUndefined()
  })

test('no open command runs on a scan, and no press in the Pending KB pages card writes a file', async ($, on) => {
  let writes = 0
  on('fs.write', async () => {
    writes++
    return { deny: 'no writes' }
  })
  const { ui, press, runs } = await stagedPane($, on, [['a', 'p.md', 'Page']])
  await $.command.run(runCommand)
  expect(runs).toEqual([])
  await press('a', 'p.md')
  await ui.press({ key: 'section-kb' })
  expect([writes, runs.map(r => r.argv[0])]).toEqual([0, ['open']])
})

test('in a narrow pane a staged page\'s title gives up width and its action stays whole', async ($, on) => {
  const K_A = `${K}/a`
  fakeRepo(on, { [`${K_A}/p.md`]: '---\ntitle: Page\naction: patch\n---\nbody' }, { [R]: [dir('kb-pending')], [K]: [dir('a')], [K_A]: [file('p.md')] })
  await $.command.run(runCommand)
  const ui = await $.ui.mount({ plugin: 'superdev-view', surface: 'desktop', ...PANE, props: { ...PANE.props, bodyColumns: 20 } })
  await ui.press({ key: 'section-kb' })
  const name = await ui.find({ key: 'kb-a/p.md-name' })
  expect([name?.props.flexShrink, name?.props.minWidth]).toEqual([1, 0])
  expect((await ui.find({ key: 'kb-a/p.md-value' }))?.props.flexShrink).toBe(0)
})

test('the rows of a snapshot an earlier version stored, with no sketch paths, still draw and open their pages', async ($, on) => {
  const stored = { root: R, assignees: null, intents: null, scopes: [], kbPending: [{ scope: 'a', file: 'p.md', title: 'Page', action: 'upsert' }], designs: null, drafts: [] }
  const other = { exitCode: 0, calls: [] as { argv: readonly string[]; env: unknown }[] }
  on('session.info', async () => ({ value: { platform: 'macos' } as never }))
  on('state.get', async (_$, e, next) => (e.key === 'snapshot' ? { value: { value: stored, version: 1 } } : next(e)))
  const clock = fakeRepo(on, {}, {}, '/r', undefined, {}, true, new Set(), {}, other)
  const ui = await $.ui.mount({ plugin: 'superdev-view', surface: 'desktop', ...PANE })
  await ui.press({ key: 'section-kb' })
  await ui.press({ key: 'kb-a/p.md', link: { href: 'https://superdev.invalid/kb/a/p.md' } })
  await clock.settle()
  expect(other.calls.map(r => r.argv)).toEqual([['open', `${K}/a/p.md`]])
})
