'use strict';

// Suite for plugin/hooks/test-guard.js (ADR 0312, INV-0236). The hook is one raw-text check over a Bash command run in, or
// naming, a run tree. The suite requires the hook (silent, require.main guard), calls its exported decide() over fixture
// repositories it builds in a temporary directory, and spawns the hook once for its stdin and exit-code contract.

const { test, after } = require('node:test');
const assert = require('node:assert');
const cp = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { assertSpawnDecided } = require('./spawn-verdict');

const hookPath = require.resolve('../plugin/hooks/test-guard.js');
const { decide } = require(hookPath);

const T = fs.mkdtempSync(path.join(os.tmpdir(), 'test-guard-'));
after(() => fs.rmSync(T, { recursive: true, force: true }));

const VERIFICATION = (runners) => `# Verification\n\n\`\`\`sh\nnode scripts/run-tests.js\n\`\`\`\n\n## Test runners\n\n${runners.map((r) => `- \`${r}\``).join('\n')}\n\n## Timing command\n\n\`x\`\n`;
const write = (dir, text) => {
  fs.mkdirSync(path.join(dir, 'docs', 'agents'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'docs', 'agents', 'verification.md'), text);
};

// repo/: the plain checkout; its run trees hold the runners `node tests/` and `dotnet test`.
const repo = path.join(T, 'repo');
const scopetree = path.join(repo, '.superdev', 'scopes', 'alpha', 'scopetree');
const slicetree = path.join(repo, '.superdev', 'scopes', 'alpha', 'slicetrees', '03');
const otherTree = path.join(repo, '.superdev', 'scopes', 'beta', 'scopetree');
for (const d of [repo, scopetree, slicetree]) write(d, VERIFICATION(['node tests/', 'dotnet test']));
write(otherTree, VERIFICATION(['pytest']));
// bare/: a repository whose run tree has no `## Test runners`; broken/: one whose configuration is a directory.
const bareTree = path.join(T, 'bare', '.superdev', 'scopes', 'a', 'scopetree');
write(bareTree, '# Verification\n\n```sh\nnode scripts/run-tests.js\n```\n');
const brokenTree = path.join(T, 'broken', '.superdev', 'scopes', 'a', 'scopetree');
fs.mkdirSync(path.join(brokenTree, 'docs', 'agents', 'verification.md'), { recursive: true });
const noneTree = path.join(T, 'none', '.superdev', 'scopes', 'a', 'scopetree');
write(noneTree, VERIFICATION([]));

const call = (command, cwd, agent) => ({ tool_input: { command }, cwd, ...(agent ? { agent_id: 'a1' } : {}) });
const denied = (command, cwd, agent) => decide(call(command, cwd, agent)).block === true;

test('A line holding a listed runner and no scope.js is denied in a scopetree and a slicetree, from the main session and a subagent', () => {
  for (const cwd of [scopetree, slicetree, path.join(slicetree, 'tests')]) {
    for (const agent of [false, true]) {
      for (const c of ['node tests/a.test.js', 'cd x && node tests/a.test.js', 'rtk node  tests/a.test.js', 'dotnet test', '/usr/bin/dotnet test src', 'echo hi\nnode tests/a.test.js', "sh -c 'dotnet test'"]) {
        assert.equal(denied(c, cwd, agent), true, `denied in ${path.basename(cwd)} (agent ${agent}): ${JSON.stringify(c)}`);
      }
    }
  }
});

test('The denial names the scope.js test path form', () => {
  const { reason } = decide(call('node tests/a.test.js', scopetree));
  assert.ok(reason.includes('scope.js test path <file>... -- <command>'), 'the denial names the form');
  assert.match(reason, /heredoc body|Read tool/, 'the denial names the false-positive rewrite');
});

test('A progress-log append through the quoted heredoc passes whole, as merge-guard\'s does (ADR 0300); any other shape is judged per line', () => {
  // The exempt shape holds no backslash, so the path is spelled with `/` on every platform.
  const log = path.join(path.dirname(path.dirname(slicetree)), 'reports', '03', 'progress.md').split(path.sep).join('/');
  const append = (body, path_ = log, delim = "'SUPERDEV_TEXT_EOF'") => `cat >> "${path_}" <<${delim}\n${body}\nSUPERDEV_TEXT_EOF`;
  assert.equal(denied(append('Ran node tests/a.test.js and dotnet test'), slicetree), false, 'the exact append shape passes');
  assert.equal(denied(append('Ran node tests/a.test.js') + '\n', slicetree), false, 'a trailing empty line passes');
  assert.equal(denied(append('x', log, 'SUPERDEV_TEXT_EOF'), slicetree), false, 'no runner in the body');
  assert.equal(denied(append('Ran node tests/a.test.js', log, 'EOF').replace('\nSUPERDEV_TEXT_EOF', '\nEOF'), slicetree), true, 'an unquoted or other delimiter is judged per line');
  assert.equal(denied(append('Ran node tests/a.test.js', `${log}/../../x.md`), slicetree), true, 'a `..` segment is judged per line');
  assert.equal(denied(append('Ran node tests/a.test.js', '/tmp/notes.md'), slicetree), true, 'a path outside .superdev/scopes is judged per line');
  assert.equal(denied(append('y') + '\nnode tests/a.test.js', slicetree), true, 'a command after the append is judged');
  assert.equal(denied('echo hi\n' + append('Ran node tests/a.test.js'), slicetree), true, 'a line before the cat is judged');
});

test('The denial names only rewrites that pass', () => {
  const { reason } = decide(call('node tests/a.test.js', scopetree));
  assert.doesNotMatch(reason, /heredoc body/, 'a bare heredoc body is judged per line and is no rewrite');
  const named = ['git commit -F <that path>', 'outside the run tree', '`pytest --version`', "cat >> \"<path>/.superdev/scopes/<slug>/reports/<id>/progress.md\" <<'SUPERDEV_TEXT_EOF'"];
  for (const form of named) assert.ok(reason.includes(form), `names ${form}`);
  assert.equal(denied('git commit -F msg.txt', slicetree), false, 'the commit rewrite passes');
});

test('A line with no listed runner, a boundary miss, or a scope.js passes in a run tree', () => {
  for (const c of [
    'git status', 'bun install', 'dotnet build', 'dotnet testing', 'mynode tests/a', 'node scripts/x.js',
    'node "/p/scripts/scope.js" test path tests/a.test.js -- node tests/a.test.js',
    'scope.js test path a.test.js -- dotnet test a.csproj',
    'node /p/SCOPE.JS test path a -- node tests/a',
    'node scope.js test path a \\\n  -- node tests/a',
  ]) assert.equal(denied(c, scopetree), false, `passes: ${JSON.stringify(c)}`);
});

test('A backslash-newline continuation is joined before judging', () => {
  assert.equal(denied('node \\\ntests/a.test.js', scopetree), true, 'the joined line holds the runner text');
  assert.equal(denied('node \\\n  tests/a.test.js', scopetree), true, 'whitespace inside a runner text matches a run of it');
  assert.equal(denied('scope.js test path a \\\n -- node tests/a.test.js', scopetree), false, 'the continuation joins the scope.js into the line');
  assert.equal(denied('echo scope.js \\\n && echo x\nnode tests/a', scopetree), true, 'a line of its own without scope.js is denied');
});

test('The same line passes in the plain checkout, where the section is absent or empty, and where the configuration cannot be read', () => {
  const c = 'node tests/a.test.js';
  assert.equal(denied(c, repo), false, 'plain checkout');
  assert.equal(denied(c, path.join(T, 'elsewhere')), false, 'a directory outside every run tree');
  assert.equal(denied(c, bareTree), false, 'no ## Test runners section');
  assert.equal(denied(c, noneTree), false, 'a section with no runner');
  assert.equal(denied(c, brokenTree), false, 'verification.md unreadable');
  assert.equal(denied(c, path.join(T, 'ghost', '.superdev', 'scopes', 'a', 'scopetree')), false, 'a tree without verification.md');
});

test('A line naming a run tree judges the call in that tree in absolute, relative, and backslash spelling', () => {
  const c = 'node tests/a.test.js';
  const spellings = [
    `cd ${slicetree} && ${c}`,
    `cd "${scopetree}" && ${c}`,
    `git -C ${slicetree} status && ${c}`,
    `cd ${slicetree.split('/').join('\\')} && ${c}`,
    `cd ${slicetree}/tests && ${c}`,
    `cd .superdev/scopes/alpha/scopetree && ${c}`,
    `cd ./.superdev/scopes/alpha/slicetrees/03 && ${c}`,
    `cd .superdev\\scopes\\alpha\\scopetree && ${c}`,
    `--root=${scopetree} ${c}`,
  ];
  for (const s of spellings) assert.equal(denied(s, repo), true, `judged in the named tree: ${JSON.stringify(s)}`);
  assert.equal(denied(`cd ${path.relative(path.join(repo, 'docs'), scopetree)} && ${c}`, path.join(repo, 'docs')), true, 'a ../ spelling resolves against the cwd');
  for (const s of [`cd ${repo}/docs && ${c}`, `cd x.superdev/scopes/alpha/scopetree && ${c}`, `cd .superdev/scopes/alpha && ${c}`]) {
    assert.equal(denied(s, repo), false, `names no run tree: ${JSON.stringify(s)}`);
  }
});

test('An MSYS drive-path spelling of a run tree is judged in that tree on Windows (ADR 0150)', { skip: process.platform !== 'win32' }, () => {
  const msys = scopetree.replace(/^([A-Za-z]):/, (m, d) => `/${d.toLowerCase()}`).split('\\').join('/');
  assert.equal(denied(`cd ${msys} && node tests/a`, repo), true, 'MSYS line spelling');
  assert.equal(denied('node tests/a', msys), true, 'MSYS cwd spelling');
});

test('With the cwd in one run tree and a line naming another, the cwd tree\'s runner list decides', () => {
  assert.equal(denied(`cd ${otherTree} && node tests/a.test.js`, scopetree), true, 'the cwd tree lists node tests/');
  assert.equal(denied(`cd ${otherTree} && pytest -q`, scopetree), false, 'the named tree lists pytest, the cwd tree does not');
  assert.equal(denied(`cd ${scopetree} && node tests/a.test.js`, otherTree), false, 'the cwd tree lists pytest only');
  assert.equal(denied(`cd ${scopetree} && pytest -q`, otherTree), true, 'the cwd tree lists pytest');
});

test('Where no cwd is in a run tree, the first named run tree\'s list decides', () => {
  assert.equal(denied(`cd ${otherTree}\ncd ${scopetree}\nnode tests/a`, repo), false, 'the first named tree lists pytest only');
  assert.equal(denied(`cd ${scopetree}\ncd ${otherTree}\nnode tests/a`, repo), true, 'the first named tree lists node tests/');
});

test('Runner markers and fences follow the Test runners rule: the section ends at the next level-1 or level-2 heading outside fences', () => {
  const tree = path.join(T, 'rules', '.superdev', 'scopes', 'a', 'scopetree');
  write(tree, [
    '# V', '', '## Test runners', '', 'Prose `ignored`.', '* `star tests`', '+ `plus tests`', '1. `ordered tests`', '- no span here',
    '- first `span one` and `span two`', '', '```', '## Not a heading `fenced`', '- `fenced item`', '```', '', '### Sub', '- `sub heading item`', '',
    '## Later', '- `later item`', '',
  ].join('\n'));
  for (const hit of ['star tests', 'plus tests', 'ordered tests', 'span one', 'sub heading item']) assert.equal(denied(hit, tree), true, `listed: ${hit}`);
  for (const miss of ['ignored', 'span two', 'fenced item', 'later item']) assert.equal(denied(miss, tree), false, `not listed: ${miss}`);
});

test('Malformed or odd input allows the call and never throws', () => {
  for (const input of [null, undefined, {}, { tool_input: {} }, { tool_input: { command: 5 } }, { tool_input: { command: '' }, cwd: scopetree }]) {
    assert.equal(decide(input).block, false, JSON.stringify(input));
  }
});

test('The hook script exits 2 with the denial on stderr, exits 0 otherwise, and exits 0 on malformed JSON', () => {
  const run = (input) => {
    const r = cp.spawnSync(process.execPath, [hookPath], { input, encoding: 'utf8', timeout: 30000 });
    assertSpawnDecided(r, 'spawning test-guard');
    return r;
  };
  const bad = run(JSON.stringify(call('node tests/a.test.js', scopetree)));
  assert.equal(bad.status, 2);
  assert.match(bad.stderr, /scope\.js test path/);
  assert.equal(run(JSON.stringify(call('node tests/a.test.js', repo))).status, 0);
  for (const raw of ['{not json', '', '[', 'null']) assert.equal(run(raw).status, 0, `input ${JSON.stringify(raw)} allows`);
});

test('test-guard requires no hook-external module beyond fs and path (ADR 0227)', () => {
  const code = fs.readFileSync(hookPath, 'utf8').replace(/^\s*\/\/.*$/gm, '').replace(/require\.main/g, '');
  assert.deepStrictEqual([...code.matchAll(/require\(([^)]*)\)/g)].map((m) => m[1]), ["'fs'", "'path'"]);
});

test('A long line answers in linear time: 10x the input costs ~10x when linear, so the 50x ceiling falsifies only a quadratic scan (ADR 0149)', () => {
  const { timePair } = require('./linear-time');
  const run = (n) => {
    decide(call('node '.repeat(n) + 'x', scopetree));
    decide(call('\n'.repeat(n) + 'node tests/a', scopetree));
    decide(call('/x'.repeat(n) + ' .superdev/scopes/a/', repo));
  };
  const [base, big] = timePair(run, 2000, 20000, 50);
  assert.ok(big < 50 * base, `a long command must scale linearly: 2000 took ${base} ns, 20000 took ${big} ns`);
});
