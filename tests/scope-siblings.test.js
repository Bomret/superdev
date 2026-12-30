'use strict';

// Suite for plugin/scripts/scope.js's `siblings` verb (ADR 0310, INV-0234): the Sibling repository record read from the
// store document's `**Sibling repositories:**` bullet and the operator configuration's `issue-tracker.siblings` paths. Each
// case builds a temporary repository, runs the CLI as a child so stderr is observable, and reads stdout and stderr.

const { copyFixture, templateOnce } = require('./fixture-git');
const { test, after } = require('node:test');
const assert = require('node:assert');
const { spawnSync, execFileSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { operatorBoundMs, operatorSection } = require('../plugin/lib/operator-config.js');
const readAssignee = (cwd) => operatorSection(cwd, 'issue-tracker').assignee;

const scopePath = require.resolve('../plugin/scripts/scope.js');
const made = [];
after(() => made.forEach((d) => fs.rmSync(d, { recursive: true, force: true })));

const DOC_HEAD = '# Slice store: Jira\n\n- **Base URL**: `https://x.atlassian.net`\n- **Repository component** (optional): `weaver.home`, the component.\n';
const bullet = (value) => `  - **Sibling repositories:** ${value}\n`;

const template = templateOnce((dir) => {
  execFileSync('git', ['init', '-q', '-b', 'main'], { cwd: dir });
  execFileSync('git', ['-c', 'user.email=t@example.com', '-c', 'user.name=t', 'commit', '-q', '--allow-empty', '-m', 'init'], { cwd: dir });
}, 'scope-siblings-template-');

// A copy of the one-commit template repository; `doc` is the issue-tracker.md text (undefined: no document) and `info` the
// info.json content (a string verbatim, an object as JSON, undefined: no file).
function repo(doc, info) {
  const dir = copyFixture(template(), 'scope-siblings-');
  made.push(dir);
  if (doc !== undefined) {
    fs.mkdirSync(path.join(dir, 'docs', 'agents'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'docs', 'agents', 'issue-tracker.md'), doc);
  }
  if (info !== undefined) {
    fs.mkdirSync(path.join(dir, '.superdev'));
    fs.writeFileSync(path.join(dir, '.superdev', 'info.json'), typeof info === 'string' ? info : JSON.stringify(info));
  }
  return dir;
}
const siblings = (cwd) => {
  const r = spawnSync(process.execPath, [scopePath, 'siblings'], { cwd, encoding: 'utf8' });
  return { out: r.stdout, err: r.stderr, status: r.status };
};
const sib = (obj) => ({ 'issue-tracker': { siblings: obj } });

test('Each recorded sibling prints with its path, in the document\'s order, and `absent` where no path is recorded.', () => {
  const dir = repo(DOC_HEAD + bullet('`weaver`, `weaver.contracts`'), sib({ 'weaver.contracts': '/work/weaver.contracts' }));
  const r = siblings(dir);
  assert.strictEqual(r.out, 'weaver\tabsent\nweaver.contracts\t/work/weaver.contracts\n');
  assert.strictEqual(r.err, '');
});

test('A rejected path\'s line on stderr shows the component\'s unsafe characters as escapes; stdout keeps the name as recorded.', () => {
  const name = 'wea\u009b\u200bver';
  const r = siblings(repo(DOC_HEAD + bullet(name), sib({ [name]: 'relative' })));
  assert.match(r.err, /siblings\.wea\\u\{9b\}\\u\{200b\}ver is not an absolute path/);
  assert.doesNotMatch(r.err, /[\u009b\u200b]/);
  assert.strictEqual(r.out, `${name}\tabsent\n`);
});

test('An info.json that is not JSON is named with the parser\'s message, which quotes the file, without control or invisible characters.', () => {
  const r = siblings(repo(DOC_HEAD + bullet('weaver'), '\u001b[31m\u009b\u200b'));
  assert.match(r.err, /is not valid JSON \(/);
  assert.doesNotMatch(r.err, /[\u001b\u009b\u200b]/);
});

test('A component written without backticks reads the same.', () => {
  const dir = repo(DOC_HEAD + bullet('Weaver Core, weaver'), sib({ 'Weaver Core': '/w/core' }));
  assert.strictEqual(siblings(dir).out, 'Weaver Core\t/w/core\nweaver\tabsent\n');
});

test('A recorded no-siblings answer prints `none`.', () => {
  assert.strictEqual(siblings(repo(DOC_HEAD + bullet('none'))).out, 'none\n');
});

test('A backticked or capitalized `none` reads as the no-siblings answer.', () => {
  for (const value of ['`none`', 'None', 'NONE', '`None`']) {
    assert.strictEqual(siblings(repo(DOC_HEAD + bullet(value))).out, 'none\n', value);
  }
});

test('Run from a linked worktree, the verb reads the main working tree\'s paths.', () => {
  const dir = repo(DOC_HEAD + bullet('weaver'), sib({ weaver: '/work/weaver' }));
  execFileSync('git', ['add', 'docs'], { cwd: dir });
  execFileSync('git', ['-c', 'user.email=t@example.com', '-c', 'user.name=t', 'commit', '-q', '-m', 'doc'], { cwd: dir });
  const wt = path.join(fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'scope-siblings-wt-'))), 'linked');
  made.push(path.dirname(wt));
  execFileSync('git', ['worktree', 'add', '-q', '-b', 'linked', wt], { cwd: dir });
  assert.strictEqual(siblings(wt).out, 'weaver\t/work/weaver\n');
});

test('No record prints `absent`: no document, no bullet, or no siblings key.', () => {
  assert.strictEqual(siblings(repo(undefined)).out, 'absent\n');
  assert.strictEqual(siblings(repo(DOC_HEAD, sib({ a: '/a' }))).out, 'absent\n');
  assert.strictEqual(siblings(repo(DOC_HEAD, {})).out, 'absent\n');
});

test('A path entry for a component the document does not list is not printed.', () => {
  const dir = repo(DOC_HEAD + bullet('weaver'), sib({ weaver: '/w', gone: '/gone' }));
  const r = siblings(dir);
  assert.strictEqual(r.out, 'weaver\t/w\n');
  assert.strictEqual(r.err, '');
});

test('A `siblings` value that is no object is named on stderr and every sibling reads `absent`.', () => {
  for (const bad of ['/w', ['/w'], 3, null]) {
    const r = siblings(repo(DOC_HEAD + bullet('weaver'), sib(bad)));
    assert.strictEqual(r.out, 'weaver\tabsent\n', JSON.stringify(bad));
    assert.match(r.err, /issue-tracker\.siblings/, JSON.stringify(bad));
    assert.strictEqual(r.status, 0);
  }
});

test('A malformed entry is named on stderr and reads `absent`; a good entry beside it still reads.', () => {
  const bads = [3, '', 'relative/path', "/it's", '/a\nb', '/a\tb', ['/x']];
  for (const bad of bads) {
    const r = siblings(repo(DOC_HEAD + bullet('one, two'), sib({ one: bad, two: '/two' })));
    assert.strictEqual(r.out, 'one\tabsent\ntwo\t/two\n', JSON.stringify(bad));
    assert.match(r.err, /issue-tracker\.siblings\.one/, JSON.stringify(bad));
    assert.strictEqual(r.status, 0);
  }
});

test('A malformed siblings value leaves the other operator-file reads returning their values.', () => {
  const dir = repo(DOC_HEAD + bullet('weaver'), { 'issue-tracker': { siblings: 7, assignee: 'acc-1' }, 'code-host': { pushTimeoutMs: 5000 } });
  assert.match(siblings(dir).err, /issue-tracker\.siblings/);
  assert.strictEqual(operatorBoundMs(dir, 'code-host', 'pushTimeoutMs', 60000), 5000);
  assert.strictEqual(readAssignee(dir), 'acc-1');
});

test('An info.json that is not valid JSON reads every sibling as `absent` and crashes nothing.', () => {
  const r = siblings(repo(DOC_HEAD + bullet('weaver'), '{not json'));
  assert.strictEqual(r.out, 'weaver\tabsent\n');
  assert.strictEqual(r.err.match(/info\.json is not valid JSON/g)?.length, 1, 'named exactly once');
  assert.strictEqual(r.status, 0);
});
