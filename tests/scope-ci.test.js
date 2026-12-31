'use strict';

// Suite for plugin/scripts/scope.js's `ci` verb: a commit's check status, read as `name<TAB>state` lines on stdin, judged
// against the named checks of the `## CI` section of `docs/agents/verification.md` at that commit (ADR 0255, INV-0191),
// or under `--every` against every check the input reports (ADR 0296).
// The verb only reads, so every case shares one repository, built once, with one commit per `verification.md` text.

const { test, after } = require('node:test');
require('./fixture-git');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { spawnDecided } = require('./spawn-verdict');
const { run, scopePath, verif } = require('./scope-setup');
const { verificationCommandsOf, namedChecksOf } = require('../plugin/lib/verification.js');

after(() => {
  fs.rmSync(dir, { recursive: true, force: true });
});

const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'scope-ci-')));
const g = (...args) => execFileSync('git', args, { cwd: dir, encoding: 'utf8' }).trim();
g('init', '-q', '-b', 'main');
g('config', 'user.email', 'test@example.com');
g('config', 'user.name', 'test');
// One commit per `verification.md` text (null: no file at that commit); returns its full SHA.
const commitWith = (text) => {
  const file = path.join(dir, 'docs', 'agents', 'verification.md');
  fs.mkdirSync(path.dirname(file), { recursive: true });
  if (text === null) fs.rmSync(file, { force: true });
  else fs.writeFileSync(file, text);
  g('add', '-A');
  g('commit', '-q', '--allow-empty', '-m', 'c');
  return g('rev-parse', 'HEAD');
};

const CI = (body) => verif('node t.js', 'node t.js --related {paths}', `\n## CI\n\n${body}\n`);
const named = commitWith(CI('- `test (ubuntu)`\n- `lint`'));
const twice = commitWith(CI('- `lint`\n- `lint`\r\n- `test (ubuntu)`').replace(/\n/g, '\r\n'));
const noneSha = commitWith(CI('`none`'));
const bareNone = commitWith(CI('none'));
const both = commitWith(CI('none\n\n- `lint`'));
const noSection = commitWith(verif('node t.js'));
const noFile = commitWith(null);
const fenced = commitWith(CI('- `lint`\n\n```sh\nnode evil.js\n```'));
const SHELLY = 'a$(touch x);c|b && touch y';
const shelly = commitWith(CI(`- \`${SHELLY}\``));

// The verb in-process: its stdout lines and the exit code it set.
const ci = (sha, input, extra = []) => {
  const logged = [];
  const orig = console.log;
  console.log = (s) => logged.push(String(s));
  process.exitCode = undefined;
  try {
    run(['ci', ...(sha ? ['--sha', sha] : []), ...extra], dir, input);
    return { ok: true, code: process.exitCode || 0, out: logged.join('\n') };
  } catch (e) {
    if (e.isRefusal) return { ok: false, code: e.exitCode || 1, err: e.message };
    throw e;
  } finally {
    console.log = orig;
    process.exitCode = undefined;
  }
};

const lines = (...pairs) => pairs.map((p) => p.join('\t')).join('\n') + '\n';

test('Every named check has only success lines: green, exit 0, and nothing named as missing.', () => {
  const r = ci(named, lines(['lint', 'success'], ['test (ubuntu)', 'success'], ['test (ubuntu)', 'success']));
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /^ci: green /);
  assert.doesNotMatch(r.out, /pending|missing/);
});

test('One success and one failure for a name judge failed (exit 4), naming the check and its state.', () => {
  const r = ci(named, lines(['lint', 'success'], ['lint', 'failure'], ['test (ubuntu)', 'success']));
  assert.equal(r.code, 4, r.out);
  assert.match(r.out, /^ci: failed /);
  assert.match(r.out, /^failed\tlint\tfailure$/m);
});

for (const state of ['failure', 'error', 'timed_out', 'cancelled', 'action_required', 'startup_failure']) {
  test(`Every failing state judges failed. (${state})`, () => {
    const r = ci(named, lines(['lint', state], ['test (ubuntu)', 'success']));
    assert.equal(r.code, 4, state + ': ' + r.out);
  });
}

test('One success and one in_progress judge pending (exit 3).', () => {
  const r = ci(named, lines(['lint', 'success'], ['lint', 'in_progress'], ['test (ubuntu)', 'success']));
  assert.equal(r.code, 3, r.out);
  assert.match(r.out, /^ci: not-green /);
  assert.match(r.out, /^pending\tlint\tin_progress$/m);
});

test('A named check with no line judges pending, named as missing.', () => {
  const r = ci(named, lines(['lint', 'success']));
  assert.equal(r.code, 3, r.out);
  assert.match(r.out, /^pending\ttest \(ubuntu\)\tmissing$/m);
});

for (const state of ['skipped', 'neutral', 'stale', 'warning']) {
  test(`skipped, neutral, stale, and warning judge finished-not-green, named apart from pending. (${state})`, () => {
    const r = ci(named, lines(['lint', state], ['test (ubuntu)', 'queued']));
    assert.equal(r.code, 3, state + ': ' + r.out);
    assert.match(r.out, new RegExp(`^finished\\tlint\\t${state}$`, 'm'));
    assert.match(r.out, /^pending\ttest \(ubuntu\)\tqueued$/m);
  });
}

test('A link in a third field is printed beside a failed check.', () => {
  const r = ci(named, 'lint\tfailure\thttps://ci.example/1\ntest (ubuntu)\tsuccess\n');
  assert.match(r.out, /^failed\tlint\tfailure\thttps:\/\/ci\.example\/1$/m);
});

test('Lines for unlisted names change no verdict; a line without a TAB is no match.', () => {
  const r = ci(named, lines(['lint', 'success'], ['test (ubuntu)', 'success'], ['deploy', 'failure']) + 'lint failure\n');
  assert.equal(r.code, 0, r.out);
});

test('A CRLF input and a duplicated name in a CRLF section judge the same as clean input.', () => {
  const r = ci(twice, 'lint\tsuccess\r\ntest (ubuntu)\tsuccess\r\n');
  assert.equal(r.code, 0, r.out);
  const p = ci(twice, 'lint\tsuccess\r\n');
  assert.equal(p.code, 3, p.out);
  assert.equal(p.out.split('\n').filter((l) => l.startsWith('pending')).length, 1, p.out);
});

for (const input of ['', 'no tab here\n\n', '\t\n', 'lint\t\n', '\tsuccess\n']) {
  test(`Empty or unparseable stdin with named checks refuses as not green, never green, and its verdict line names that no check report was read. (${JSON.stringify(input)})`, () => {
    const r = ci(named, input);
    assert.equal(r.code, 3, r.out);
    assert.match(r.out, /^ci: not-green [0-9a-f]{40} \(no check report read\)$/m);
    assert.match(r.out, /^pending\tlint\tmissing$/m);
  });
}

test('A report naming only unlisted checks was read.', () => {
  const r = ci(named, lines(['deploy', 'success']));
  assert.doesNotMatch(r.out, /no check report read/);
});

for (const [label, sha] of [['unresolvable', 'deadbeef'.repeat(5)], ['none span', noneSha], ['bare none', bareNone], ['no section', noSection], ['no file', noFile], ['none and a name', both]]) {
  test(`Cannot judge (exit 2), never pending or green: an unresolvable SHA, \`none\` (span or bare word), no section, no file, and a section holding both \`none\` and a name. (${label})`, () => {
    const r = ci(sha, lines(['lint', 'success'], ['test (ubuntu)', 'success']));
    assert.equal(r.code, 2, label + ': ' + JSON.stringify(r));
    assert.match(r.out, /^ci: cannot-judge /, label);
  });
}

test('A fenced block inside `## CI` leaves the full command unchanged, and names no check.', () => {
  const raw = execFileSync('git', ['show', `${fenced}:docs/agents/verification.md`], { cwd: dir, encoding: 'utf8' });
  assert.deepEqual(verificationCommandsOf(raw), { full: 'node t.js', timing: null });
  assert.equal(ci(fenced, lines(['lint', 'success'])).code, 0);
});

test('A check name holding shell metacharacters is judged as a plain name, and nothing it spells runs.', () => {
  const r = ci(shelly, lines([SHELLY, 'success']));
  assert.equal(r.code, 0, JSON.stringify(r));
  assert.match(r.out, /^ci: green /);
  assert.ok(!fs.existsSync(path.join(dir, 'x')) && !fs.existsSync(path.join(dir, 'y')));
});

test('An option-shaped SHA resolves to no commit: cannot judge (exit 2), and git writes no file it names.', () => {
  const out = path.join(dir, 'option-shaped-out');
  const r = ci(`--output=${out}`, lines(['lint', 'success'], ['test (ubuntu)', 'success']));
  assert.equal(r.code, 2, JSON.stringify(r));
  assert.match(r.out, /^ci: cannot-judge /);
  assert.ok(!fs.existsSync(out));
});

test('Usage: no --sha refuses.', () => {
  const r = ci(null, '');
  assert.equal(r.ok, false);
  assert.match(r.err, /--sha/);
});

test('`--root` names the repository to read.', () => {
  const r = ci(named, lines(['lint', 'success'], ['test (ubuntu)', 'success']), ['--root', dir]);
  assert.equal(r.code, 0, r.out);
});

test('The verb leaves a run\'s ledger byte-identical, and through the real CLI reads its stdin and sets its exit status.', () => {
  const root = path.join(dir, '.superdev', 'scopes', 's');
  fs.mkdirSync(root, { recursive: true });
  const ledger = path.join(root, 'ledger.md');
  fs.writeFileSync(ledger, '# Ledger\n\n**Stage:** implementing\n');
  const before = fs.readFileSync(ledger);
  const res = spawnDecided(process.execPath, [scopePath, 'ci', '--sha', named, '--root', root], { cwd: dir, encoding: 'utf8', input: lines(['lint', 'failure'], ['test (ubuntu)', 'success']) }, 'ci');
  assert.equal(res.status, 4, res.stderr);
  assert.ok(before.equals(fs.readFileSync(ledger)));
  assert.ok(!fs.existsSync(path.join(root, 'trace.jsonl')));
});

test('This repository\'s own `## CI` section names the full-suite workflow\'s one check, never the malformed both-`none`-and-a-name.', () => {
  const own = fs.readFileSync(path.join(__dirname, '..', 'docs', 'agents', 'verification.md'), 'utf8');
  assert.deepEqual(namedChecksOf(own), { state: 'named', names: ['full-suite'] });
});

// `--every` judges every check a read reports, reading no `## CI` section.
for (const [label, sha] of [['no file', noFile], ['none', noneSha], ['no section', noSection], ['malformed', both]]) {
  test(`\`--every\` judges the read whatever \`## CI\` holds, never cannot-judge for the section. (${label})`, () => {
    const r = ci(sha, lines(['build', 'success'], ['deploy', 'success']), ['--every']);
    assert.equal(r.code, 0, JSON.stringify(r));
    assert.match(r.out, /^ci: green [0-9a-f]{40}$/);
  });
}

test('`--every`: a failed and a pending check print a `failed` and a `pending` line, exit 4.', () => {
  const r = ci(named, lines(['build', 'failure', 'https://ci/3'], ['deploy', 'in_progress'], ['lint', 'success']), ['--every']);
  assert.equal(r.code, 4, JSON.stringify(r));
  assert.match(r.out, /^ci: failed /);
  assert.match(r.out, /^failed\tbuild\tfailure\thttps:\/\/ci\/3$/m);
  assert.match(r.out, /^pending\tdeploy\tin_progress$/m);
});

test('`--every`: only finished-not-green checks print no `pending` line, exit 3.', () => {
  const r = ci(named, lines(['build', 'skipped'], ['deploy', 'neutral']), ['--every']);
  assert.equal(r.code, 3, JSON.stringify(r));
  assert.doesNotMatch(r.out, /^pending/m);
  assert.match(r.out, /^finished\tbuild\tskipped$/m);
});

test('`--every`: an empty read is green with `(no check report read)`, exit 0.', () => {
  const r = ci(named, '', ['--every']);
  assert.equal(r.code, 0, JSON.stringify(r));
  assert.equal(r.out, `ci: green ${named} (no check report read)`);
});

test('`--every`: an unresolvable sha is cannot-judge, exit 2.', () => {
  const r = ci('deadbeef'.repeat(5), lines(['build', 'success']), ['--every']);
  assert.equal(r.code, 2, JSON.stringify(r));
  assert.match(r.out, /^ci: cannot-judge /);
});

test('`--every --read` without `--wait` is a usage refusal.', () => {
  const r = ci(named, '', ['--every', '--read', 'x.sh']);
  assert.equal(r.ok, false);
  assert.match(r.err, /--wait/);
});

test('`scope.js ci --help` shows `--every` in both forms, and `--grace`.', () => {
  const res = spawnDecided(process.execPath, [scopePath, 'ci', '--help'], { encoding: 'utf8' }, 'ci --help');
  assert.equal(res.status, 0, res.stderr);
  assert.match(res.stdout, /ci --sha <sha> \[--every\] \[--root <path>\]/);
  assert.match(res.stdout, /ci --sha <sha> \[--every\] --wait --read <script>/);
  assert.match(res.stdout, /never from exit 3 or 4 alone/);
  assert.match(res.stdout, /\[--grace <s>\]/);
});

test('A check line prints no control or invisible character from the host\'s name, state, or link.', () => {
  const EVIL = '\u001b[31m\u009b\u200b';
  const r = ci(named, lines(['lint', `fail${EVIL}ure`, `https://ci/${EVIL}1`], ['test (ubuntu)', 'success']));
  // The verdict reads the state as the host wrote it, so the escaped one is no failure.
  assert.equal(r.code, 3, r.out);
  const shown = '\\u{1b}[31m\\u{9b}\\u{200b}';
  assert.deepEqual(r.out.split('\n')[1].split('\t').slice(1), ['lint', `fail${shown}ure`, `https://ci/${shown}1`]);
});

test('A check name under --every prints no control or invisible character.', () => {
  const r = ci(named, lines(['li\u001b[31m\u009bnt', 'failure']), ['--every']);
  assert.equal(r.out, `ci: failed ${named}\nfailed\tli\\u{1b}[31m\\u{9b}nt\tfailure`);
});

test('A head that resolves to no commit prints its invisible character as an escape.', () => {
  const r = ci('no\u200bsuch', lines(['lint', 'success']));
  assert.equal(r.out, 'ci: cannot-judge no\\u{200b}such (no\\u{200b}such resolves to no commit)');
});
