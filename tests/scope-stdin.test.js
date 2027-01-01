'use strict';

// Suite for plugin/scripts/scope.js's `main()` stdin gate: every verb whose `run()` branch hands the stdin text on
// receives the piped input when spawned through the real CLI, judged by what the verb did, and a verb that reads no
// piped input runs to completion with its input left open. The verbs come from `run()`'s own source, so a new
// stdin verb the gate leaves out fails here without an edit to this file.

const { test, after } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const cp = require('node:child_process');
require('./fixture-git');
const { SPAWN_CEILING_MS, assertSpawnDecided, spawnDecided } = require('./spawn-verdict');
const { scopePath, sliceJson, writeDod, dated } = require('./scope-setup');

after(() => {
  fs.rmSync(tmp, { recursive: true, force: true });
});

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'scope-stdin-'));
// `consent record` reads only a transcript under <config dir>/projects; every spawned scope.js inherits this config dir.
process.env.CLAUDE_CONFIG_DIR = path.join(tmp, 'claude-config');

// One CLI spawn. `input` is piped and its end closes stdin; `stdin: 'open'` instead hands a pipe nobody ever
// writes to or closes, so a verb waiting on it is killed by the loose, qualitative bound.
const cli = (argv, input, cwd = tmp) => {
  const opts = { cwd, encoding: 'utf8', timeout: SPAWN_CEILING_MS, killSignal: 'SIGKILL' };
  let res;
  if (input === undefined) {
    const child = cp.spawnSync(process.execPath, ['-e', `
      const cp = require('node:child_process');
      const c = cp.spawn(process.execPath, ${JSON.stringify([scopePath, ...argv])}, { cwd: ${JSON.stringify(tmp)}, stdio: ['pipe', 'pipe', 'pipe'] });
      let out = '', err = '';
      c.stdout.on('data', (d) => (out += d));
      c.stderr.on('data', (d) => (err += d));
      c.on('exit', (status) => { process.stdout.write(JSON.stringify({ status, out, err })); process.exit(0); });
    `], opts);
    assertSpawnDecided(child, argv.join(' ') + ' (input left open)');
    const r = JSON.parse(child.stdout);
    res = { status: r.status, stdout: r.out, stderr: r.err };
  } else {
    res = cp.spawnSync(process.execPath, [scopePath, ...argv], { ...opts, input });
    assertSpawnDecided(res, argv.join(' '));
  }
  return res;
};

// run()'s source, cut into its `case '<verb>'` branches; a branch naming stdinJson hands the piped text on.
const src = fs.readFileSync(scopePath, 'utf8');
const body = src.slice(src.indexOf('function run('), src.indexOf('\n}\n', src.indexOf('function run(')));
const stdinVerbs = body
  .split(/\n\s*case '/)
  .slice(1)
  .filter((b) => b.includes('stdinJson'))
  .map((b) => b.slice(0, b.indexOf("'")));
test('The stdin verb list read from run()\'s source holds init', () => {
  assert.ok(stdinVerbs.includes('init'), 'run() extraction broke: the stdin verb list lacks init (check run()\'s signature and its case branches in plugin/scripts/scope.js)');
});

// The run root the ledger verbs write to: init itself is one of the stdin verbs.
const root = path.join(tmp, '.superdev', 'scopes', 'demo');
writeDod(root);
const ledger = () => fs.readFileSync(path.join(root, 'ledger.md'), 'utf8');

// Each stdin verb's cases: argv, piped input, the check that the verb acted on that input, and a working directory other than `tmp`.
const cases = {
  init: [[['init', 'feat/demo', 'implementing'], sliceJson, () => assert.match(ledger(), /ledger-guard hook/, 'init wrote the piped slices')]],
  degraded: [
    [['degraded', 'add', '-', '--root', root], 'piped degraded text\n', () => assert.match(ledger(), /- piped degraded text/)],
    [['degraded', 'add-denial', '-', '--root', root], 'piped denial text\n', () => assert.match(ledger(), /piped denial text/)],
  ],
  unresolved: [[['unresolved', 'add', '-', '--root', root], 'piped unresolved text\n', () => assert.match(ledger(), /- piped unresolved text/)]],
  deferred: [
    [['deferred', 'add', '-', '--root', root], 'piped deferred text\n', () => assert.match(ledger(), /- piped deferred text/)],
    [['deferred', 'resolve', '-', '--root', root], dated('piped deferred text') + '\n', () => assert.doesNotMatch(ledger(), /piped deferred text/)],
  ],
  docs: [[['docs', 'owe', '--root', root], 'piped owed reason\n', () => assert.match(ledger(), /- piped owed reason/)]],
  findings: [[['findings', 'add', 'harmless', '--root', root], 'piped finding text\n', () => assert.match(fs.readFileSync(path.join(root, 'findings.json'), 'utf8'), /"piped finding text"/)]],
  related: [
    [['related', 'add', '-', '--root', root], 'piped related text\n', () => assert.match(ledger(), /- piped related text/)],
    [['related', 'resolve', '-', '--root', root], dated('piped related text') + '\n', () => assert.doesNotMatch(ledger(), /piped related text/)],
  ],
  publish: [[['publish', '--root', root], 'A piped anchor.\n\n## Run state\n\nold\n', () => assert.match(pipedOut, /^A piped anchor\.\n\n## Run state\n<!-- scope-run-state -->\n(?![^]*old)/, 'publish replaced the section of the piped body')]],
  published: [[['published'], '## Run state\n<!-- scope-run-state -->\n**Stage:** closed\n<!-- /scope-run-state -->\n', () => assert.strictEqual(pipedOut, 'stage: closed\nstep: none\nanchor: none\n', 'published read the piped body')]],
  adopt: [], // filled below from publish's own output
  'dod-merge': [[['dod-merge', '--root', root], '- [ ] a piped criterion\n', () => assert.match(fs.readFileSync(path.join(root, 'dod.md'), 'utf8'), /a piped criterion/)]],
  'dod-line': [],
  'dod-tags': [],
  'dod-check': [],
  'dod-own': [],
};
const matchFile = path.join(tmp, 'match.txt');
const noteFile = path.join(tmp, 'note.txt');
fs.writeFileSync(matchFile, 'a piped criterion');
fs.writeFileSync(noteFile, 'seen');
let pipedOut = '';
cases['dod-line'].push([
  ['dod-line', '--match-file', matchFile, '--verdict', 'met', '--note-file', noteFile],
  '- [ ] a piped criterion\n',
  () => assert.match(pipedOut, /- \[x\] a piped criterion .*met: seen/, 'dod-line rewrote the piped line'),
]);

const tagMap = path.join(tmp, 'tag-map.txt');
fs.writeFileSync(tagMap, '01 #7\n');
cases['dod-tags'].push([
  ['dod-tags', '--map-file', tagMap],
  '## Definition of Done\n\n- [ ] a piped criterion — 01\n',
  () => assert.match(pipedOut, /a piped criterion — #7/, 'dod-tags rewrote the piped tag'),
]);

cases['dod-check'].push([
  ['dod-check'],
  '## Definition of Done\n\n- [ ] a piped criterion (triage #3)\n- [ ] Reachable: piped\n- [ ] Release risk: rollback, deploy-window data compatibility, consumer compatibility, production visibility\n\n**Absorbs:** #3\n',
  () => assert.strictEqual(pipedOut, '', 'dod-check passed the piped body silently'),
]);

const slicesFile = path.join(tmp, 'slices.txt');
fs.writeFileSync(slicesFile, '#7 API\n');
cases['dod-own'].push([
  ['dod-own', '--component', 'API', '--slices-file', slicesFile],
  '## Definition of Done\n\n- [ ] a piped criterion — #7\n',
  () => assert.match(pipedOut, /a piped criterion — #7/, 'dod-own printed the piped section'),
]);

// dod compare reads the piped anchor and the run's dod.md: a piped line the dod.md lacks is `unpaired anchor`.
cases.dod = [[
  ['dod', 'compare', '--root', root, '--component', 'API', '--slices-file', slicesFile],
  '## Definition of Done\n\n- [ ] a piped criterion the dod.md lacks — #7\n',
  () => assert.match(pipedOut, /^unpaired anchor\t#7\ta piped criterion the dod.md lacks/, 'dod compare read the piped anchor'),
]];

test('ci reads a commit of a repository of its own, named by --root, and judges the piped check status green.', () => {
  const ciRepo = path.join(tmp, 'ci-repo');
  fs.mkdirSync(path.join(ciRepo, 'docs', 'agents'), { recursive: true });
  fs.writeFileSync(path.join(ciRepo, 'docs', 'agents', 'verification.md'), '# V\n\n## CI\n\n- `lint`\n');
  for (const argv of [['init', '-q'], ['add', '-A'], ['-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-q', '-m', 'c']]) {
    const r = spawnDecided('git', argv, { cwd: ciRepo, encoding: 'utf8' }, 'git ' + argv.join(' '));
    assert.strictEqual(r.status, 0, r.stderr);
  }
  cases.ci = [[['ci', '--sha', 'HEAD', '--root', ciRepo], 'lint\tsuccess\n', () => assert.match(pipedOut, /^ci: green /, 'ci judged the piped status')]];

  // suite waive resolves its commit in the working directory, so it runs in this repository, on a run root of its own.
  const waiveRoot = path.join(tmp, 'waive-root');
  fs.mkdirSync(waiveRoot);
  fs.writeFileSync(path.join(waiveRoot, 'ledger.md'), '# Ledger\n\n**Stage:** submitted\n');
  cases.suite = [[['suite', 'waive', 'ship', 'HEAD', '--ending', 'red', '--root', waiveRoot], 'piped waiver words\n',
    () => assert.match(fs.readFileSync(path.join(waiveRoot, 'ledger.md'), 'utf8'), /the operator's words: "piped waiver words"/, 'suite waive wrote the piped words'), ciRepo]];
});

// section prints the piped heading's section of the file it names.
const sectionFile = path.join(tmp, 'section.md');
fs.writeFileSync(sectionFile, '## A\na1\n## B\nb1\n');
cases.section = [[['section', sectionFile], '## B\n', () => assert.strictEqual(pipedOut, '## B\nb1\n', 'section printed the piped heading\'s section')]];

// route pairs the piped anchor lines with the run's dod.md: a piped line the dod.md lacks adds the hand-sync line.
cases.route = [[['route', '--root', root], '- [ ] a criterion the dod.md lacks\n', () => assert.match(pipedOut, /^verify-ship\nhand-sync/, 'route read the piped anchor')]];

// dod-sync reads the piped anchor body and prints it with the line the run's dod.md judges rewritten.
const syncRoot = path.join(tmp, 'sync-root');
fs.mkdirSync(syncRoot);
fs.writeFileSync(path.join(syncRoot, 'dod.md'), '- [x] a piped criterion — met: piped\n');
cases['dod-sync'] = [[['dod-sync', '--root', syncRoot], '- [ ] a piped criterion\n', () => assert.strictEqual(pipedOut, '- [x] a piped criterion — met: piped\n', 'dod-sync rewrote the piped body')]];

// body-section replaces one section of the piped body.
const sectionText = path.join(tmp, 'section-text.md');
fs.writeFileSync(sectionText, 'new');
cases['body-section'] = [[['body-section', '--heading', '## A', '--text-file', sectionText, '--checkout', path.join(__dirname, '..')], '## A\nold\n',
  () => assert.strictEqual(pipedOut, '## A\nnew\n', 'body-section rewrote the piped section')]];

// adf converts the piped text in both directions.
cases.adf = [
  [['adf', 'from-md'], 'a piped line\n', () => assert.match(pipedOut, /a piped line/, 'adf from-md read the piped Markdown')],
  [['adf', 'to-md'], '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"a piped line"}]}]}', () => assert.strictEqual(pipedOut, 'a piped line\n', 'adf to-md read the piped document')],
];

// conduct classify reads one headless result on stdin and prints the verdict for its last line.
const conducted = JSON.stringify({ subtype: 'success', is_error: false, session_id: 'abc', result: 'conducted: waiting' });
cases.conduct = [[['conduct', 'classify', '--exit', '0'], conducted, () => assert.match(pipedOut, /^waiting\nsession abc/, 'conduct classify read the piped result')]];

// revise plan stores the piped plan in the record of the revision that stands.
const reviseRoot = path.join(tmp, 'revise-root');
fs.mkdirSync(reviseRoot);
fs.writeFileSync(path.join(reviseRoot, 'ledger.md'), '# Ledger\n\n**Stage:** implementing\n**Branch:** feat/r1\n**Revision:** 2026-01-01T00:00:00.000Z\n**Revisions:** begun 0a1b2c3d\n');
fs.writeFileSync(path.join(reviseRoot, 'revision.json'), JSON.stringify({ id: '0a1b2c3d', plan: null, states: {} }));
cases.revise = [[['revise', 'plan', '--root', reviseRoot], JSON.stringify({ envelope: { reopened: [] }, dod: '- [ ] x', writes: [{ item: 'a piped item' }] }),
  () => assert.match(cli(['revise', 'writes', '--root', reviseRoot]).stdout, /^open\ta piped item\t-$/m, 'revise plan stored the piped plan')],
// revise published records that the piped anchor body shows that revision, which lets a write start.
[['revise', 'published', '--root', reviseRoot], '## Run state\n<!-- scope-run-state -->\n**Stage:** implementing\n**Branch:** feat/r1\n**Revision:** 2026-01-01T00:00:00.000Z\n**Revisions:** begun 0a1b2c3d\n<!-- /scope-run-state -->\n',
  () => assert.strictEqual(cli(['revise', 'writing', 'a piped item', '--root', reviseRoot]).status, 0, 'revise published read the piped body')]];

// gate check reads one slice body on stdin.
cases.gate = [[['gate', 'check', '--blocker', '#5=API'], '**Gate:** base #5\n', () => assert.strictEqual(pipedOut, 'open base #5\nunsatisfied\n', 'gate check read the piped body')]];

// consent record reads the consent hook's input on stdin and records a typed ship the transcript shows, which `consent --root` then reads.
const consentRepo = path.join(tmp, 'consent-repo');
const consentRoot = path.join(consentRepo, '.superdev', 'scopes', 'c1');
const consentSession = '11111111-2222-4333-8444-555555555555';
const consentTranscript = path.join(process.env.CLAUDE_CONFIG_DIR, 'projects', consentRepo.replace(/[^a-zA-Z0-9]/g, '-'), `${consentSession}.jsonl`);
fs.mkdirSync(path.dirname(consentTranscript), { recursive: true });
fs.mkdirSync(consentRoot, { recursive: true });
fs.writeFileSync(path.join(consentRoot, 'ledger.md'), '# Ledger\n\n**Stage:** submitted\n');
fs.writeFileSync(consentTranscript, JSON.stringify({ type: 'user', message: { role: 'user', content: '/superdev:ship c1' } }) + '\n');
cases.consent = [[['consent', 'record'], JSON.stringify({ hook_event_name: 'UserPromptSubmit', session_id: consentSession, cwd: consentRepo, prompt: '/superdev:ship c1', transcript_path: consentTranscript }),
  () => assert.strictEqual(cli(['consent', '--root', consentRoot]).stdout.trim(), 'typed', 'consent record recorded the piped typed ship')]];
cp.spawnSync('git', ['init', '-q'], { cwd: consentRepo });
for (const argv of [['step', 'set', 'submit', '--root', consentRoot], ['step', 'clear', '--root', consentRoot]]) cli(argv);

// follow reads the anchor body on stdin: a closed run is judged without git, and no body prints nothing.
const followRoot = path.join(tmp, 'follow', 'f1');
const followLedger = (stage) => `\n**Stage:** ${stage}\n**Branch:** feat/f1\n`;
fs.mkdirSync(followRoot, { recursive: true });
fs.writeFileSync(path.join(followRoot, 'ledger.md'), `# Ledger${followLedger('closed')}`);
cases.follow = [[['follow', '--root', followRoot, '--remote', 'origin', '--anchor', '#1'], `<!-- scope-run-state -->${followLedger('implementing')}<!-- /scope-run-state -->\n`,
  () => assert.strictEqual(pipedOut, 'current\n', 'follow judged the piped published state')]];

// wip commit reads the paths to commit on stdin and commits them in the run's scopetree.
const wipRepo = path.join(tmp, 'wip-repo');
const wipRoot = path.join(wipRepo, '.superdev', 'scopes', 'w1');
const wipTree = path.join(wipRoot, 'scopetree');
const wipMessage = path.join(tmp, 'wip-message.txt');
fs.mkdirSync(wipRoot, { recursive: true });
fs.writeFileSync(path.join(wipRoot, 'ledger.md'), '# Ledger\n\n**Stage:** implementing\n**Branch:** feat/w1\n');
fs.writeFileSync(wipMessage, 'feat(w1): piped paths\n\nWork in progress: this commit finishes no slice.\n');
for (const argv of [['init', '-q'], ['config', 'user.name', 't'], ['config', 'user.email', 't@t'], ['commit', '-q', '--allow-empty', '-m', 'c'], ['worktree', 'add', '-q', '-b', 'feat/w1', wipTree]]) {
  cp.spawnSync('git', argv, { cwd: wipRepo });
}
fs.writeFileSync(path.join(wipTree, 'piped.txt'), 'x\n');
cases.wip = [[['wip', 'commit', '--root', wipRoot, '--tree', 'scopetree', '--message-file', wipMessage], 'piped.txt\0',
  () => assert.match(pipedOut, /^committed scopetree [0-9a-f]+\n$/, 'wip commit committed the piped path'), wipRepo]];

for (const verb of stdinVerbs) {
  test(`Every verb that reads piped input has a case in this suite (${verb})`, () => {
    assert.ok(cases[verb], `verb "${verb}" reads piped input and has a case in this suite`);
  });
}

test('Every stdin verb, run through the CLI with piped input, reads it: init first, adopt last', () => {
  const order = ['init', ...stdinVerbs.filter((v) => v !== 'init' && v !== 'adopt'), 'adopt'];
  for (const verb of order) {
    if (verb === 'adopt') {
      const published = cli(['publish', '--root', root], '');
      assert.strictEqual(published.status, 0, 'publish: ' + published.stderr);
      const adoptRoot = path.join(tmp, 'elsewhere', 'demo');
      writeDod(adoptRoot);
      cases.adopt.push([['adopt', '--root', adoptRoot], published.stdout, () => assert.strictEqual(fs.readFileSync(path.join(adoptRoot, 'ledger.md'), 'utf8'), ledger(), 'adopt rebuilt the piped ledger')]);
    }
    for (const [argv, input, check, cwd] of cases[verb]) {
      const res = cli(argv, input, cwd);
      assert.strictEqual(res.status, 0, argv.join(' ') + ': ' + res.stderr);
      pipedOut = res.stdout;
      check();
    }
  }
});

test('dod-merge keeps the verdict a local copy already carries.', () => {
  const dod = path.join(root, 'dod.md');
  fs.writeFileSync(dod, '- [x] a piped criterion — met: seen\n');
  const res = cli(['dod-merge', '--root', root], '- [ ] a piped criterion\n- [ ] another\n');
  assert.strictEqual(res.status, 0, res.stderr);
  const text = fs.readFileSync(dod, 'utf8');
  assert.match(text, /- \[x\] a piped criterion — met: seen/, 'dod-merge keeps the local verdict');
  assert.match(text, /- \[ \] another/, 'dod-merge writes the piped line');

  // Empty piped input refuses and leaves dod.md as it was.
  const empty = cli(['dod-merge', '--root', root], '');
  assert.notStrictEqual(empty.status, 0, 'dod-merge refuses empty piped input');
  assert.strictEqual(fs.readFileSync(dod, 'utf8'), text, 'dod-merge leaves dod.md as it was');
});

test('A verb that reads no piped input runs to completion with its input left open.', () => {
  const res = cli(['get', 'stage', '--root', root]);
  assert.strictEqual(res.status, 0, res.stderr);
  assert.match(res.stdout, /implementing/, 'get stage printed with its input left open');
});

test('--help after ci --wait, a boolean flag there, prints usage.', () => {
  const res = cli(['ci', '--wait', '--help']);
  assert.strictEqual(res.status, 0, res.stderr);
  assert.ok(res.stdout.includes('usage: node scope.js'), 'ci --wait --help prints the usage');
});

for (const verb of stdinVerbs) {
  test(`--help on each stdin verb prints usage with its input left open. (${verb})`, () => {
    const res = cli([verb, '--help']);
    assert.strictEqual(res.status, 0, verb + ' --help: ' + res.stderr);
    assert.ok(res.stdout.includes('usage: node scope.js'), verb + ' --help prints the usage');
  });
}

