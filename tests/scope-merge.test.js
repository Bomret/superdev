'use strict';

// Suite for plugin/scripts/scope.js's pull-request merge verb (ADR 0334, INV-0254). It covers the consent read, the stage and stop
// refusals, the refusal of an uncovered tip (ADR 0354, INV-0215), and a merge that meets a withdrawal (ADR 0345). It covers the base branch's pinned-merge script, run with the pull request,
// the tested tip, and the title as data, and the exit status of each script outcome. Each case copies one fixture repository. Its `main`
// holds a code-management document with a merge script, and its scope branch holds another. The script writes the arguments it received
// to `args.out` in the checkout.

const { copyFixture, templateOnce } = require('./fixture-git');
const { test, after } = require('node:test');
const assert = require('node:assert');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const cp = require('node:child_process');
const { call, scopePath } = require('./scope-setup');
const { spawnDecided } = require('./spawn-verdict');

const SESSION = '123e4567-e89b-42d3-a456-426614174000';
const git = (cwd, ...args) => cp.execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', ...args], { cwd, stdio: 'pipe', encoding: 'utf8' }).trim();

// A code-management document whose `## Merge` section holds `script` in its one `sh` fence.
const doc = (script) => `# Code host\n\n## Configuration\n\n- **Remote:** \`origin\`\n- **Base branch:** \`main\`\n\n## Merge\n\nThe contract is in the script.\n\n\`\`\`sh\n${script}\n\`\`\`\n\n## Check status\n\nNothing.\n`;
const RECORD = 'printf "%s\\n" "$1" "$2" "$3" > args.out';
const scripted = (exit, extra = '') => `${RECORD}\n${extra}exit ${exit}`;

const fixture = templateOnce((dir) => {
  git(dir, 'init', '-q', '-b', 'main');
  fs.mkdirSync(path.join(dir, 'docs', 'agents'), { recursive: true });
  fs.writeFileSync(path.join(dir, '.gitignore'), '.superdev/\nargs.out\n');
  fs.writeFileSync(path.join(dir, 'docs', 'agents', 'code-management.md'), doc(scripted(0)));
  git(dir, 'add', '.');
  git(dir, 'commit', '-q', '-m', 'init');
  git(dir, 'checkout', '-q', '-b', 'feat/alpha');
  fs.writeFileSync(path.join(dir, 'docs', 'agents', 'code-management.md'), doc('touch scope-tip-script-ran\nexit 0'));
  git(dir, 'commit', '-q', '-am', 'the scope edits its own script');
  git(dir, 'checkout', '-q', 'main');
  git(dir, 'update-ref', 'refs/remotes/origin/main', 'main');
  git(dir, 'symbolic-ref', 'refs/remotes/origin/HEAD', 'refs/remotes/origin/main');
}, 'scope-merge-template-');
const checkouts = [];
const dirs = [];
after(() => [...checkouts, ...dirs].forEach((d) => fs.rmSync(d, { recursive: true, force: true })));

const tracePath = (root) => path.join(root, 'trace.jsonl');
const step = (op, name) => op === 'consent'
  ? JSON.stringify({ ts: '2026-11-20T12:00:00.000Z', slice: 'scope', kind: 'consent', op: 'record', source: name }) + '\n'
  : JSON.stringify({ ts: '2026-11-20T12:00:00.000Z', slice: 'scope', kind: 'step', op, ...(name === undefined ? {} : { name }) }) + '\n';
const CARRIED = [['set', 'submit'], ['clear'], ['set', 'ship'], ['block', 'ship']];

// A copy of the fixture on `main` with a run root for the scope `alpha`: a ledger naming the branch and the pull request, and
// a trace sealed by its digest that holds `events` (carried consent by default). The ledger records the scope tip as the covered
// tip. `mainDoc` replaces main's document text.
function setup({ events = CARRIED, mainDoc } = {}) {
  const cwd = copyFixture(fixture(), 'scope-merge-');
  checkouts.push(cwd);
  if (mainDoc !== undefined) {
    fs.writeFileSync(path.join(cwd, 'docs', 'agents', 'code-management.md'), mainDoc);
    git(cwd, 'commit', '-q', '-am', 'main document');
    git(cwd, 'update-ref', 'refs/remotes/origin/main', 'main');
  }
  const root = path.join(cwd, '.superdev', 'scopes', 'alpha');
  fs.mkdirSync(root, { recursive: true });
  const tip = git(cwd, 'rev-parse', 'refs/heads/feat/alpha');
  fs.writeFileSync(path.join(root, 'ledger.md'), `# Ledger — alpha\n\n**Stage:** submitted\n**Branch:** feat/alpha\n**PR:** #7\n**Covered:** ${tip}\n`);
  const bytes = Buffer.from(events.map((e) => step(...e)).join(''), 'utf8');
  fs.writeFileSync(tracePath(root), bytes);
  const state = { size: bytes.length, sha256: crypto.createHash('sha256').update(bytes).digest('hex') };
  fs.writeFileSync(path.join(root, 'digest.json'), JSON.stringify({ journal: state }) + '\n');
  const titleFile = path.join(cwd, '.superdev', 'title.txt');
  const write = (title) => fs.writeFileSync(titleFile, title + '\n');
  write('feat(alpha): the title');
  return { cwd, root, tip, titleFile, write, argsOut: path.join(cwd, 'args.out') };
}
const merge = (s, { sha = s.tip, session = SESSION, extra = [] } = {}) =>
  call(['merge', '--root', s.root, '--session', session, '--sha', sha, '--title-file', s.titleFile, ...extra], '', s.cwd);
const ran = (s) => fs.existsSync(s.argsOut);
const withSteerFile = (text, fn) => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'scope-merge-steer-'));
  dirs.push(d);
  const file = path.join(d, 'steer.txt');
  fs.writeFileSync(file, text);
  process.env.SUPERDEV_STEER_FILE = file;
  try { return fn(); } finally { delete process.env.SUPERDEV_STEER_FILE; }
};

// A commit on `branch` that adds `file`. It returns `<sha> <subject>`, and `s.tip` is the scope branch's new tip where it moved.
function commitOn(s, branch, file, subject) {
  git(s.cwd, 'checkout', '-q', '-B', branch, `refs/heads/${branch}`);
  fs.writeFileSync(path.join(s.cwd, file), `${subject}\n`);
  git(s.cwd, 'add', file);
  git(s.cwd, 'commit', '-q', '-m', subject);
  return settle(s);
}
// A merge of `ref` into the scope branch, named the same way.
function mergeIn(s, ref) {
  git(s.cwd, 'checkout', '-q', 'feat/alpha');
  git(s.cwd, 'merge', '-q', '--no-ff', '-m', `merge ${ref}`, ref);
  return settle(s);
}
function settle(s) {
  const made = git(s.cwd, 'log', '-1', '--format=%H %s');
  git(s.cwd, 'checkout', '-q', 'main');
  s.tip = git(s.cwd, 'rev-parse', 'refs/heads/feat/alpha');
  return made;
}
const editLedger = (s, from, to) => {
  const ledger = path.join(s.root, 'ledger.md');
  fs.writeFileSync(ledger, fs.readFileSync(ledger, 'utf8').replace(from, to));
};
const COVERED_LINE = /^\*\*Covered:\*\* .*\n/m;
// Runs `fn` with a `git` first on PATH that runs `line` before it hands the call to the real git.
const realGit = cp.execFileSync(process.platform === 'win32' ? 'where' : 'which', ['git'], { encoding: 'utf8' }).split(/\r?\n/)[0].trim();
function withGit(line, fn) {
  const bin = fs.mkdtempSync(path.join(os.tmpdir(), 'scope-merge-git-'));
  dirs.push(bin);
  fs.writeFileSync(path.join(bin, 'git'), `#!/bin/sh\n${line}\nexec '${realGit}' "$@"\n`, { mode: 0o755 });
  const PATH = process.env.PATH;
  process.env.PATH = `${bin}${path.delimiter}${PATH}`;
  try { return fn(); } finally { process.env.PATH = PATH; }
}
// The refusal of an uncovered tip: exit 2, the script not run, no merge start in the trace, and the scope review named.
function assertUncovered(s, r, label) {
  assert.strictEqual(r.ok, false, label);
  assert.strictEqual(r.exitCode, 2, `${label}: ${r.err}`);
  assert.match(r.err, /^merge: .*nothing merged.*\/superdev:review alpha/, label);
  assert.strictEqual(ran(s), false, label);
  assert.doesNotMatch(fs.readFileSync(tracePath(s.root), 'utf8'), /"merging"/, label);
}

test('a tip holding commits no review covered merges nothing and names each of them, a work-in-progress commit included', () => {
  const s = setup();
  const commits = [commitOn(s, 'feat/alpha', 'a.txt', 'fix: by hand'), commitOn(s, 'feat/alpha', 'b.txt', 'wip: stopped here')];
  const r = merge(s);
  assertUncovered(s, r, 'two commits past the record');
  assert.deepStrictEqual(r.err.split('\n').slice(1), commits);
});

test('a tag of the scope branch\'s name changes neither which commit merges nor which one is judged', () => {
  const s = setup();
  git(s.cwd, 'tag', 'feat/alpha', 'main');
  assert.ok(merge(s).ok);
  assert.strictEqual(fs.readFileSync(s.argsOut, 'utf8').split('\n')[1], s.tip);
  const moved = setup();
  const covered = moved.tip;
  commitOn(moved, 'feat/alpha', 'a.txt', 'fix: by hand');
  git(moved.cwd, 'tag', 'feat/alpha', covered);
  const r = merge(moved, { sha: covered });
  assert.strictEqual(r.exitCode, 2);
  assert.match(r.err, /local tip/);
  assert.strictEqual(ran(moved), false);
});

test('clean merges of the remote base past the covered tip merge, and a merge of a local base the remote lacks does not', () => {
  const s = setup();
  for (const file of ['m.txt', 'n.txt']) {
    commitOn(s, 'main', file, `base adds ${file}`);
    git(s.cwd, 'update-ref', 'refs/remotes/origin/main', 'main');
    mergeIn(s, 'refs/remotes/origin/main');
  }
  assert.ok(merge(s).ok);
  assert.ok(ran(s));
  const local = setup();
  commitOn(local, 'main', 'm.txt', 'never pushed');
  const merged = mergeIn(local, 'main');
  const r = merge(local);
  assertUncovered(local, r, 'a local base ahead of the remote');
  assert.deepStrictEqual(r.err.split('\n').slice(1), [merged]);
});

test('the base a merge past the covered tip is judged against is the one the landed document names, whatever the working copy says', () => {
  const documented = doc(scripted(0));
  const s = setup({ mainDoc: documented.replace('`main`', '`develop`') });
  git(s.cwd, 'branch', 'develop', 'feat/alpha~1');
  commitOn(s, 'develop', 'd.txt', 'develop moves');
  git(s.cwd, 'update-ref', 'refs/remotes/origin/develop', 'develop');
  mergeIn(s, 'refs/remotes/origin/develop');
  assert.ok(merge(s).ok);
  const edited = setup();
  git(edited.cwd, 'branch', 'side', 'main');
  commitOn(edited, 'side', 's.txt', 'side work');
  git(edited.cwd, 'update-ref', 'refs/remotes/origin/side', 'side');
  const merged = mergeIn(edited, 'side');
  fs.writeFileSync(path.join(edited.cwd, 'docs', 'agents', 'code-management.md'), documented.replace('`main`', '`side`'));
  const r = merge(edited);
  assertUncovered(edited, r, 'a working copy naming another base');
  assert.deepStrictEqual(r.err.split('\n').slice(1), [merged]);
});

test('a landed document that names origin/main as its base branch reads as main, so a clean merge of the remote main past the covered tip merges', () => {
  const s = setup({ mainDoc: doc(scripted(0)).replace('`main`', '`origin/main`') });
  commitOn(s, 'main', 'm.txt', 'base moves');
  git(s.cwd, 'update-ref', 'refs/remotes/origin/main', 'main');
  mergeIn(s, 'refs/remotes/origin/main');
  const r = merge(s);
  assert.ok(r.ok, r.err);
  assert.ok(ran(s));
});

test('a landed document that names no base branch reads as main, so a clean merge of the remote main past the covered tip merges', () => {
  const s = setup({ mainDoc: doc(scripted(0)).replace('- **Base branch:** `main`\n', '') });
  commitOn(s, 'main', 'm.txt', 'base moves');
  git(s.cwd, 'update-ref', 'refs/remotes/origin/main', 'main');
  mergeIn(s, 'refs/remotes/origin/main');
  const r = merge(s);
  assert.ok(r.ok, r.err);
  assert.ok(ran(s));
});

test('neither an uncovered commit\'s subject nor the host\'s message puts a control or bidirectional character on the terminal', () => {
  const s = setup();
  commitOn(s, 'feat/alpha', 'a.txt', 'fix: \u001b[31mby \u009b\u202ehand');
  assert.match(merge(s).err, /fix: by hand$/);
  const refused = setup({ mainDoc: doc(scripted(3, 'printf "host \\033[31msaid \\342\\200\\256no\\n"\n')) });
  assert.match(merge(refused).err, /: host said no$/);
});

test('a tip whose coverage cannot be judged merges nothing and names the reason', () => {
  // A record one commit back, with a clean base merge past it: covered wherever git answers.
  const behind = () => {
    const s = setup();
    commitOn(s, 'main', 'm.txt', 'base moves');
    git(s.cwd, 'update-ref', 'refs/remotes/origin/main', 'main');
    mergeIn(s, 'refs/remotes/origin/main');
    return s;
  };
  assert.ok(withGit(':', () => merge(behind())).ok, 'the wrapper alone refuses nothing');
  const cases = [
    ['no-record', setup, (s) => editLedger(s, COVERED_LINE, '')],
    ['unreadable-record', setup, (s) => editLedger(s, COVERED_LINE, '**Covered:** abc123\n')],
    ['git-too-old', behind, () => {}, 'if [ "$1" = "--version" ]; then echo "git version 2.35.1"; exit 0; fi'],
    ['git-failed', behind, () => {}, 'if [ "$1" = "merge-base" ]; then kill -9 $$; fi'],
    ['git-failed', behind, () => {}, 'if [ "$1" = "show" ] && [ "$2" = "--remerge-diff" ]; then kill -9 $$; fi'],
  ];
  for (const [reason, make, arrange, line] of cases) {
    const s = make();
    arrange(s);
    const r = line === undefined ? merge(s) : withGit(line, () => merge(s));
    assertUncovered(s, r, reason);
    assert.match(r.err, new RegExp(`\\(${reason}\\)`));
  }
});

test('a run adopted from its published snapshot holds no covered record and merges nothing', () => {
  const s = setup();
  const published = call(['publish', '--root', s.root], '', s.cwd);
  assert.ok(published.ok, published.err);
  assert.match(published.out, COVERED_LINE);
  fs.rmSync(path.join(s.root, 'ledger.md'));
  fs.writeFileSync(path.join(s.root, 'dod.md'), '## Definition of Done\n\n- [ ] It holds — scope\n');
  const adopted = call(['adopt', '--root', s.root], published.out, s.cwd);
  assert.ok(adopted.ok, adopted.err);
  const r = merge(s);
  assertUncovered(s, r, 'an adopted run');
  assert.match(r.err, /\(no-record\)/);
});

test('no consent kind gets an uncovered tip past the refusal: attended, conducted, and unattended', () => {
  const submit = [['set', 'submit'], ['clear']];
  const uncovered = (events) => {
    const s = setup({ events });
    commitOn(s, 'feat/alpha', 'a.txt', 'fix: by hand');
    return s;
  };
  const attended = [['typed', [...submit, ['consent', 'typed']]], ['yes', [...submit, ['consent', 'yes']]], ['quoted', [['consent', 'quoted'], ...submit]], ['carried', CARRIED]];
  for (const [kind, events] of attended) {
    const s = uncovered(events);
    assertUncovered(s, merge(s), kind);
  }
  const relayed = uncovered([...submit, ['consent', 'yes']]);
  fs.writeFileSync(path.join(relayed.root, 'run.lock'), `conducted ${SESSION}\n`);
  assertUncovered(relayed, merge(relayed), 'relayed');
  const alone = uncovered([]);
  const afk = (...argv) => call(['afk', ...argv], '', alone.cwd);
  assert.ok(afk('init', '--mode', 'auto', '--deadline', '3600', '--version', '0.140.0', '--anchor', '#1:feat/alpha').ok);
  const run = /^run (\S+)$/m.exec(afk('get').out)[1];
  assert.ok(afk('anchor', '#1', '--state', 'running', '--session', SESSION, '--run', run).ok);
  assertUncovered(alone, merge(alone, { extra: ['--unattended'] }), 'afk');
});

test('no recorded consent refuses with exit 2, names /superdev:ship <scope>, and runs nothing', () => {
  const s = setup({ events: [] });
  const r = merge(s);
  assert.strictEqual(r.ok, false);
  assert.strictEqual(r.exitCode, 2);
  assert.match(r.err, /\/superdev:ship alpha/);
  assert.strictEqual(ran(s), false);
});

test('with consent the base branch script runs with the pull request, the sha, and the title as its arguments', () => {
  const s = setup();
  const r = merge(s);
  assert.ok(r.ok, r.err);
  assert.deepStrictEqual(fs.readFileSync(s.argsOut, 'utf8').split('\n').slice(0, 3), ['7', s.tip, 'feat(alpha): the title']);
});

test('a sha that is not the scope branch\'s local tip refuses and runs nothing', () => {
  const s = setup();
  const r = merge(s, { sha: git(s.cwd, 'rev-parse', 'main') });
  assert.strictEqual(r.ok, false);
  assert.strictEqual(r.exitCode, 2);
  assert.match(r.err, /local tip/);
  assert.strictEqual(ran(s), false);
});

test('only the base ref\'s script runs: neither the scope branch\'s own script nor the main work tree\'s uncommitted one does', () => {
  const s = setup();
  fs.writeFileSync(path.join(s.cwd, 'docs', 'agents', 'code-management.md'), doc('touch working-copy-script-ran\nexit 0'));
  assert.ok(merge(s).ok);
  assert.strictEqual(fs.existsSync(path.join(s.cwd, 'scope-tip-script-ran')), false);
  assert.strictEqual(fs.existsSync(path.join(s.cwd, 'working-copy-script-ran')), false);
  assert.ok(ran(s));
});

test('the base branch is the remote\'s default branch: a working copy or a checked-out scope branch naming another base changes nothing', () => {
  const s = setup();
  git(s.cwd, 'checkout', '-q', 'feat/alpha');
  const dirty = doc('touch working-copy-script-ran\nexit 0').replace('`main`', '`feat/alpha`');
  fs.writeFileSync(path.join(s.cwd, 'docs', 'agents', 'code-management.md'), dirty);
  assert.ok(merge(s).ok);
  assert.ok(ran(s));
  assert.strictEqual(fs.existsSync(path.join(s.cwd, 'scope-tip-script-ran')), false);
  assert.strictEqual(fs.existsSync(path.join(s.cwd, 'working-copy-script-ran')), false);
});

test('the script comes from the remote-tracking ref: a tag named for the base on the scope tip and a diverged local base change nothing', () => {
  const s = setup();
  git(s.cwd, 'tag', 'main', 'feat/alpha');
  fs.writeFileSync(path.join(s.cwd, 'docs', 'agents', 'code-management.md'), doc('touch local-base-script-ran\nexit 0'));
  git(s.cwd, 'commit', '-q', '-am', 'local main diverges from origin/main');
  assert.ok(merge(s).ok);
  assert.ok(ran(s));
  assert.strictEqual(fs.existsSync(path.join(s.cwd, 'scope-tip-script-ran')), false);
  assert.strictEqual(fs.existsSync(path.join(s.cwd, 'local-base-script-ran')), false);
});

test('a remote that names no default branch refuses and runs nothing, never falling back to the working copy', () => {
  const s = setup();
  git(s.cwd, 'symbolic-ref', '--delete', 'refs/remotes/origin/HEAD');
  const r = merge(s);
  assert.strictEqual(r.ok, false);
  assert.strictEqual(r.exitCode, 2);
  assert.match(r.err, /default branch/);
  assert.strictEqual(ran(s), false);
});

test('a script whose output overflows the capture buffer reads as no answer (exit 4), not as unable to start', () => {
  const s = setup({ mainDoc: doc("head -c 20000000 /dev/zero | tr '\\0' x\nexit 0") });
  const r = merge(s);
  assert.strictEqual(r.exitCode, 4);
  assert.match(r.err, /no-answer/);
});

test('a title holding a quote, a command substitution, a backtick, and a newline reaches the script unchanged and runs nothing', () => {
  const s = setup();
  const title = 'a "q" $(touch injected) `touch injected2` \\n line\nsecond $HOME';
  s.write(title);
  assert.ok(merge(s).ok);
  assert.strictEqual(fs.readFileSync(s.argsOut, 'utf8'), `7\n${s.tip}\n${title}\n`);
  assert.strictEqual(fs.existsSync(path.join(s.cwd, 'injected')) || fs.existsSync(path.join(s.cwd, 'injected2')), false);
});

test('a steering stop in force refuses the merge and runs nothing', () => {
  const s = setup();
  const r = withSteerFile('1 2026-11-20T12:00:00.000Z stop\n', () => merge(s));
  assert.strictEqual(r.ok, false);
  assert.strictEqual(r.exitCode, 2);
  assert.match(r.err, /stop/);
  assert.strictEqual(ran(s), false);
});

test('a steering file holding no stop entry leaves the merge running', () => {
  const s = setup();
  assert.ok(withSteerFile('', () => merge(s)).ok);
  assert.ok(ran(s));
});

test('a code-management document with no merge script refuses naming /superdev:setup', () => {
  for (const mainDoc of ['# Code host\n\n- **Remote:** `origin`\n- **Base branch:** `main`\n\n## Merge\n\nProse only.\n', '# Code host\n\n- **Remote:** `origin`\n- **Base branch:** `main`\n']) {
    const s = setup({ mainDoc });
    const r = merge(s);
    assert.strictEqual(r.ok, false);
    assert.strictEqual(r.exitCode, 2);
    assert.match(r.err, /\/superdev:setup/);
    assert.match(r.err, /reach(es)? origin\/main/);
    assert.match(r.err, /hand/);
    assert.strictEqual(ran(s), false);
  }
});

test('each script exit maps to its own verb exit status', () => {
  const cases = [[0, undefined], [3, 3], [4, 4], [1, 1], [9, 1]];
  for (const [scriptExit, verbExit] of cases) {
    const s = setup({ mainDoc: doc(scripted(scriptExit, 'echo "host said no"\n')) });
    const r = merge(s);
    if (verbExit === undefined) {
      assert.ok(r.ok, r.err);
      assert.match(r.out, /merged/);
    } else {
      assert.strictEqual(r.exitCode, verbExit, `script exit ${scriptExit}`);
      assert.match(r.err, /^merge: /);
      if (verbExit === 3) assert.match(r.err, /host said no/);
    }
  }
});

test('afk consent read with the main session\'s --session lets the verb merge', () => {
  const s = setup({ events: [] });
  const afk = (...argv) => call(['afk', ...argv], '', s.cwd);
  assert.ok(afk('init', '--mode', 'auto', '--deadline', '3600', '--version', '0.140.0', '--anchor', '#1:feat/alpha').ok);
  const run = /^run (\S+)$/m.exec(afk('get').out)[1];
  assert.ok(afk('anchor', '#1', '--state', 'running', '--session', SESSION, '--run', run).ok);
  assert.ok(merge(s).ok);
  assert.ok(ran(s));
  assert.strictEqual(merge(setup({ events: [] })).ok, false, 'no afk record, no consent');
});

// Each consent kind the read feeds the verb: attended consent merges, a conducted run merges on a recorded yes only, and none refuses.
test('attended consent kinds (typed, yes, carried) merge and none refuses', () => {
  const submit = [['set', 'submit'], ['clear']];
  for (const events of [[...submit, ['consent', 'typed']], [...submit, ['consent', 'yes']], CARRIED]) {
    const s = setup({ events });
    assert.ok(merge(s).ok, JSON.stringify(events));
    assert.ok(ran(s));
  }
  const none = setup({ events: submit });
  assert.strictEqual(merge(none).exitCode, 2);
  assert.strictEqual(ran(none), false);
});

test('a conducted run merges on a recorded yes, and refuses typed and carried consent', () => {
  const submit = [['set', 'submit'], ['clear']];
  const conducted = (events) => {
    const s = setup({ events });
    fs.writeFileSync(path.join(s.root, 'run.lock'), `conducted ${SESSION}\n`);
    return s;
  };
  const yes = conducted([...submit, ['consent', 'yes']]);
  assert.ok(merge(yes).ok);
  assert.ok(ran(yes));
  for (const events of [CARRIED, [...submit, ['consent', 'typed']]]) {
    const s = conducted(events);
    const r = merge(s);
    assert.strictEqual(r.exitCode, 2, JSON.stringify(events));
    assert.match(r.err, /conducted/);
    assert.strictEqual(ran(s), false);
  }
});

test('quoted consent merges an attended run; a conducted one and an unattended merge read no consent in it', () => {
  const quoted = [['consent', 'quoted'], ['set', 'submit'], ['clear']];
  const attended = setup({ events: quoted });
  assert.ok(merge(attended).ok);
  assert.ok(ran(attended));
  const alone = setup({ events: quoted });
  const refused = merge(alone, { extra: ['--unattended'] });
  assert.strictEqual(refused.exitCode, 2);
  assert.match(refused.err, /no recorded consent/);
  assert.strictEqual(ran(alone), false);
  const carried = setup({ events: [...CARRIED, ['consent', 'quoted']] });
  assert.ok(merge(carried, { extra: ['--unattended'] }).ok, 'a quoted record hides no other kind from an unattended merge');
  for (const holder of [SESSION, 'ffffffff-e89b-42d3-a456-426614174000']) {
    const s = setup({ events: quoted });
    fs.writeFileSync(path.join(s.root, 'run.lock'), `conducted ${holder}\n`);
    const r = merge(s);
    assert.strictEqual(r.exitCode, 2);
    assert.match(r.err, /conducted/);
    assert.strictEqual(ran(s), false);
  }
});

test('an unattended merge over a quoted record merges on afk consent', () => {
  const s = setup({ events: [['consent', 'quoted']] });
  const afk = (...argv) => call(['afk', ...argv], '', s.cwd);
  assert.ok(afk('init', '--mode', 'auto', '--deadline', '3600', '--version', '0.140.0', '--anchor', '#1:feat/alpha').ok);
  const run = /^run (\S+)$/m.exec(afk('get').out)[1];
  assert.ok(afk('anchor', '#1', '--state', 'running', '--session', SESSION, '--run', run).ok);
  assert.ok(merge(s, { extra: ['--unattended'] }).ok);
  assert.ok(ran(s));
});

test('a run at any stage but submitted refuses with exit 2 whatever the consent kind', () => {
  const kinds = [CARRIED, ...['typed', 'yes', 'quoted'].map((k) => [['set', 'submit'], ['clear'], ['consent', k]])];
  for (const [i, stage] of ['implementing', 'merged', 'reviewed', 'documented', 'documented-unreviewed', 'shipped'].entries()) {
    const s = setup({ events: kinds[i % kinds.length] });
    const ledger = path.join(s.root, 'ledger.md');
    fs.writeFileSync(ledger, fs.readFileSync(ledger, 'utf8').replace('submitted', stage));
    const r = merge(s);
    assert.strictEqual(r.exitCode, 2, stage);
    assert.match(r.err, new RegExp(`at stage ${stage}`));
    assert.strictEqual(ran(s), false);
  }
});

// `merge` and `consent withdraw` in processes of their own, so that they can meet.
const apart = (s, argv) => new Promise((resolve) => {
  cp.execFile(process.execPath, [scopePath, ...argv], { cwd: s.cwd }, (e, out, err) => resolve({ code: e ? e.code : 0, out, err }));
});
const mergeApart = (s) => apart(s, ['merge', '--root', s.root, '--session', SESSION, '--sha', s.tip, '--title-file', s.titleFile]);
const WITHDRAW = (s) => ['consent', 'withdraw', '--root', s.root, '--session', SESSION];
const withdraw = (s) => {
  const r = call(WITHDRAW(s), '', s.cwd);
  assert.ok(r.ok, r.err);
  return r.out;
};

test('a merge after a withdrawal in a ship step\'s wait refuses with exit 2 and runs no script', () => {
  for (const kind of ['typed', 'yes', 'quoted']) {
    const s = setup({ events: [['set', 'submit'], ['clear'], ['consent', kind], ['set', 'ship']] });
    assert.doesNotMatch(withdraw(s), /may have landed/);
    const r = merge(s);
    assert.strictEqual(r.exitCode, 2, kind);
    assert.match(r.err, /no recorded consent/);
    assert.strictEqual(ran(s), false);
  }
});

test('a withdrawal says that the merge may have landed after a success, no answer, and a failure, and not after a refused merge', () => {
  for (const [exit, warned] of [[0, true], [4, true], [9, true], [3, false]]) {
    const s = setup({ mainDoc: doc(scripted(exit, 'echo done\n')) });
    merge(s);
    assert.strictEqual(/may have landed/.test(withdraw(s)), warned, `script exit ${exit}`);
  }
  const refused = setup({ events: [['set', 'submit'], ['clear']] });
  assert.strictEqual(merge(refused).exitCode, 2);
  assert.doesNotMatch(withdraw(refused), /may have landed/);
});

test('a host refusal after a call with no answer leaves the merge open: the host refuses a merged pull request too', () => {
  const s = setup({ mainDoc: doc('[ -f args.out ] && exit 3\ntouch args.out\nexit 4') });
  assert.strictEqual(merge(s).exitCode, 4);
  assert.strictEqual(merge(s).exitCode, 3);
  assert.match(withdraw(s), /may have landed/);
});

test('a withdrawal while the merge script runs says that the merge may have landed', async () => {
  // The script says it runs, then waits for the case to release it. The bound only turns a hang into a failure.
  const s = setup({ mainDoc: doc('touch args.out\ni=0\nwhile [ ! -f release ] && [ $i -lt 600 ]; do sleep 0.1; i=$((i+1)); done\nexit 0') });
  const merging = mergeApart(s);
  for (let i = 0; i < 600 && !ran(s); i++) await new Promise((resolve) => setTimeout(resolve, 100));
  assert.ok(ran(s), 'the script runs');
  assert.match(withdraw(s), /may have landed/);
  fs.writeFileSync(path.join(s.cwd, 'release'), '');
  assert.strictEqual((await merging).code, 0);
});

test('a withdrawal and a merge racing each other end in a refused merge or in the warning', async () => {
  await Promise.all(Array.from({ length: 6 }, async () => {
    const s = setup();
    const [merged, withdrawn] = await Promise.all([mergeApart(s), apart(s, WITHDRAW(s))]);
    assert.strictEqual(withdrawn.code, 0, withdrawn.err);
    const refused = merged.code === 2 && !ran(s);
    assert.ok(refused !== /may have landed/.test(withdrawn.out), `merge exit ${merged.code}; ${withdrawn.out}`);
  }));
});

test('an edited trace gives no consent: the merge refuses before it reseals the trace', () => {
  const s = setup({ events: [['set', 'submit'], ['clear']] });
  fs.appendFileSync(tracePath(s.root), step('consent', 'typed'));
  for (let i = 0; i < 2; i++) assert.strictEqual(merge(s).exitCode, 2);
  assert.strictEqual(ran(s), false);
});

// The seeds and this repository's own document: each `## Merge` section holds one script that pins the sha and sends no bypass.
// A small reader of the section's first `sh` fence, so the suite needs no export of the verb's own.
function mergeScript(text) {
  const m = /^## Merge\n[\s\S]*?^```sh\n([\s\S]*?)^```$/m.exec(text);
  return m ? m[1] : null;
}
const SCRIPT_DOCS = ['plugin/references/code-management-github.md', 'plugin/references/code-management-forgejo.md', 'docs/agents/code-management.md'];
// A seed's placeholders (`<login>`, `<owner>/<repo>`) become values a shell accepts.
const read = (rel) => mergeScript(fs.readFileSync(path.join(__dirname, '..', rel), 'utf8'))?.replaceAll('<login>', 'l').replaceAll('<owner>/<repo>', 'o/r');

test('each seed and this repository\'s document carries a pinned merge script with no bypass', () => {
  for (const rel of SCRIPT_DOCS) {
    const script = read(rel);
    assert.ok(script, `${rel} holds a script in its ## Merge section`);
    assert.match(script, /--arg sha "\$2"|-f "sha=\$2"/, `${rel} pins the sha`);
    assert.doesNotMatch(script, /--admin|force_merge/, `${rel} sends no bypass`);
    assert.match(script, /exit 3/);
    assert.match(script, /exit 4/);
  }
});

// Runs `script` as the verb does, with a stub executable `name` first on PATH whose body is `body`.
function withStub(script, name, body, args = ['7', 'a'.repeat(40), 'title']) {
  const bin = fs.mkdtempSync(path.join(os.tmpdir(), 'scope-merge-bin-'));
  dirs.push(bin);
  fs.writeFileSync(path.join(bin, name), `#!/bin/sh\n${body}\n`, { mode: 0o755 });
  const r = spawnDecided('sh', ['-c', script, 'sh', ...args], { cwd: bin, env: { ...process.env, PATH: `${bin}${path.delimiter}${process.env.PATH}` }, encoding: 'utf8' }, `merge script with a stub ${name}`);
  return r;
}
const reply = (text) => `case "$1" in auth) exit 0 ;; esac\nprintf '%b\\n' ${JSON.stringify(text)}`;

test('the GitHub script maps the host\'s HTTP status to its exit, with a stub gh answering', () => {
  const github = read(SCRIPT_DOCS[2]);
  assert.strictEqual(withStub(github, 'gh', reply('HTTP/2.0 200 OK\n\n{"merged":true}')).status, 0);
  const refused = withStub(github, 'gh', reply('HTTP/2.0 409 Conflict\n\n{"message":"Head branch was modified"}'));
  assert.strictEqual(refused.status, 3);
  assert.match(refused.stdout, /Head branch was modified/);
  assert.strictEqual(withStub(github, 'gh', reply('connection refused')).status, 4);
  assert.strictEqual(withStub(github, 'gh', reply('HTTP/2.0 403 Forbidden\n\n{}')).status, 1);
});

test('the GitHub script ends 1 with the call printed where gh holds no login, and merges nothing', () => {
  for (const rel of [SCRIPT_DOCS[0], SCRIPT_DOCS[2]]) {
    const r = withStub(read(rel), 'gh', 'case "$1" in auth) exit 1 ;; esac\nexit 0');
    assert.strictEqual(r.status, 1, rel);
    assert.match(r.stdout, /nothing merged/);
  }
});

test('the Forgejo script maps the host\'s HTTP status to its exit, and strips headers from a refusal', () => {
  const forgejo = read(SCRIPT_DOCS[1]);
  const tea = (text) => `cat > body.out\nprintf '%b\\n' ${JSON.stringify(text)}`;
  assert.strictEqual(withStub(forgejo, 'tea', tea('HTTP/1.1 200 OK\n\n{}'), ['7', 'a'.repeat(40), 'the title']).status, 0);
  const refused = withStub(forgejo, 'tea', tea('HTTP/1.1 409 Conflict\nContent-Type: application/json\n\n{"message":"head moved"}'));
  assert.strictEqual(refused.status, 3);
  assert.match(refused.stdout, /head moved/);
  assert.doesNotMatch(refused.stdout, /HTTP\/1\.1|Content-Type/);
  assert.strictEqual(withStub(forgejo, 'tea', tea('dial tcp: refused')).status, 4);
  assert.strictEqual(withStub(forgejo, 'tea', tea('HTTP/1.1 403 Forbidden\n\n{}')).status, 1);
});

test('the Forgejo script sends the title without its WIP: prefix and pins the head', () => {
  const forgejo = read(SCRIPT_DOCS[1]);
  const bin = fs.mkdtempSync(path.join(os.tmpdir(), 'scope-merge-bin-'));
  dirs.push(bin);
  fs.writeFileSync(path.join(bin, 'tea'), `#!/bin/sh\ncat > "${bin}/body.out"\nprintf 'HTTP/1.1 200 OK\\n\\n{}\\n'\n`, { mode: 0o755 });
  const sha = 'b'.repeat(40);
  const r = spawnDecided('sh', ['-c', forgejo, 'sh', '7', sha, 'WIP: the title'], { env: { ...process.env, PATH: `${bin}${path.delimiter}${process.env.PATH}` }, encoding: 'utf8' }, 'Forgejo merge script');
  assert.strictEqual(r.status, 0);
  assert.deepStrictEqual(JSON.parse(fs.readFileSync(path.join(bin, 'body.out'), 'utf8')), { Do: 'squash', MergeTitleField: 'the title', head_commit_id: sha });
});

// Each seed's `## Check status` section holds the one script whose lines `scope.js ci` judges.
test('each seed\'s check-status section holds one script whose output `scope.js ci` accepts', () => {
  const sha = git(fixture(), 'rev-parse', 'HEAD');
  const stubs = {
    github: ['gh', 'case "$*" in *check-runs*) printf "lint\\tsuccess\\tu\\n" ;; *) printf "build\\tsuccess\\tu\\n" ;; esac'],
    forgejo: ['tea', 'echo "HTTP/1.1 200 OK" >&2\ncase "$*" in *"page=1&"*) echo \'{"statuses":[{"context":"lint","status":"success","target_url":"u"},{"context":"build","status":"success","target_url":"u"}]}\' ;; *) echo \'{"statuses":null}\' ;; esac'],
  };
  for (const [host, [name, body]] of Object.entries(stubs)) {
    const text = fs.readFileSync(path.join(__dirname, '..', 'plugin', 'references', `code-management-${host}.md`), 'utf8');
    const section = /^## Check status\n[\s\S]*?(?=^## )/m.exec(text)[0];
    const fences = [...section.matchAll(/^```sh\n([\s\S]*?)^```$/gm)];
    assert.strictEqual(fences.length, 1, `${host}: one fence`);
    const script = fences[0][1].replaceAll('<login>', 'l').replaceAll('<owner>/<repo>', 'o/r').replaceAll('<sha>', sha);
    const read = withStub(script, name, body, []);
    assert.strictEqual(read.status, 0, `${host}: ${read.stderr}`);
    assert.strictEqual(read.stdout, 'lint\tsuccess\tu\nbuild\tsuccess\tu\n', host);
    const judged = call(['ci', '--sha', sha, '--every'], read.stdout, fixture());
    assert.ok(judged.ok, judged.err);
    assert.match(judged.out, /^ci: green /, host);
  }
});

function forgejoCheckStatus() {
  const text = fs.readFileSync(path.join(__dirname, '..', 'plugin', 'references', 'code-management-forgejo.md'), 'utf8');
  return /^## Check status\n[\s\S]*?^```sh\n([\s\S]*?)^```$/m.exec(text)[1].replaceAll('<login>', 'l').replaceAll('<owner>/<repo>', 'o/r').replaceAll('<sha>', 'a'.repeat(40));
}
const page = (...names) => JSON.stringify({ statuses: names.length ? names.map((context) => ({ context, status: 'success', target_url: 'u' })) : null });

// The host clamps `limit` to its own page cap, so a short page is no last page.
test('the Forgejo check-status script reads past a page shorter than its limit, until an empty page', () => {
  const script = forgejoCheckStatus();
  const r = withStub(script, 'tea', `echo "HTTP/1.1 200 OK" >&2\ncase "$*" in *"page=1&"*) echo '${page('a', 'b')}' ;; *"page=2&"*) echo '${page('c')}' ;; *) echo '${page()}' ;; esac`, []);
  assert.strictEqual(r.status, 0, r.stderr);
  assert.strictEqual(r.stdout, 'a\tsuccess\tu\nb\tsuccess\tu\nc\tsuccess\tu\n');
});

// Every page past the empty body ends the loop, so a script that reads on exits 0 instead of running without end.
test('the Forgejo check-status script fails the read on an empty body, and prints no line', () => {
  const r = withStub(forgejoCheckStatus(), 'tea', `echo "HTTP/1.1 200 OK" >&2\ncase "$*" in *"page=1&"*) echo '${page('a')}' ;; *"page=2&"*) : ;; *) echo '${page()}' ;; esac`, []);
  assert.notStrictEqual(r.status, 0, r.stdout);
  assert.strictEqual(r.stdout, '');
});

test('a refusal naming a remote that is a URL with a login prints <remote> and no login', () => {
  const s = setup({ mainDoc: doc(scripted(0)).replace('\u0060origin\u0060', 'https://bot:s3cret@example.invalid/r.git') });
  const r = merge(s);
  assert.strictEqual(r.ok, false);
  assert.match(r.err, /remote <remote> names no default branch \(refs\/remotes\/<remote>\/HEAD\)/);
  assert.doesNotMatch(r.err, /s3cret/);
  assert.strictEqual(ran(s), false);
});

test('a base branch documented with another remote\'s prefix is that remote\'s branch, never the tracking ref of a namesake', () => {
  const s = setup({ mainDoc: doc(scripted(0)).replace('`main`', '`upstream/main`') });
  git(s.cwd, 'remote', 'add', 'upstream', path.join(s.cwd, 'nowhere'));
  git(s.cwd, 'update-ref', 'refs/remotes/upstream/main', 'main');
  git(s.cwd, 'branch', 'side', 'main');
  commitOn(s, 'side', 's.txt', 'side work');
  git(s.cwd, 'update-ref', 'refs/remotes/origin/upstream/main', 'side');
  mergeIn(s, 'side');
  assertUncovered(s, merge(s), 'a merge of the namesake is no merge of base');
});

test('a base branch documented with its own remote\'s prefix is that remote\'s branch, also where the rest opens with another remote\'s name', () => {
  for (const spelling of ['origin/upstream/main', 'refs/remotes/origin/upstream/main']) {
    const s = setup({ mainDoc: doc(scripted(0)).replace('`main`', `\`${spelling}\``) });
    git(s.cwd, 'remote', 'add', 'upstream', path.join(s.cwd, 'nowhere'));
    git(s.cwd, 'update-ref', 'refs/remotes/origin/upstream/main', 'main');
    git(s.cwd, 'branch', 'side', 'main');
    commitOn(s, 'side', 's.txt', 'side work');
    git(s.cwd, 'update-ref', 'refs/remotes/upstream/main', 'side');
    mergeIn(s, 'side');
    assertUncovered(s, merge(s), `${spelling}: a merge of the other remote's branch is no merge of base`);
  }
});
