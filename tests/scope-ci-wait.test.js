'use strict';

// Suite for plugin/scripts/scope.js's `ci --wait`: the one bounded wait on a commit's named checks, or under `--every` on
// every reported check, which re-runs a read script and judges each read like the plain `ci` verb (INV-0192, ADR 0280,
// ADR 0296), and its `--grace` for a check registered late (ADR 0366). Every case runs the real CLI as a child
// process against one repository, built once; a read script is a fixture `sh` file that counts its calls in a temp
// file and answers by call number. Every case asserts on read counts and verdicts, never on elapsed time (ADR 0086).

const { describe, test, after } = require('node:test');
require('./fixture-git');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync, spawn } = require('node:child_process');
const { scopePath, verif } = require('./scope-setup');
const { SPAWN_CEILING_MS, assertSpawnDecided } = require('./spawn-verdict');

after(() => {
  fs.rmSync(dir, { recursive: true, force: true });
  for (let i = 1; i <= caseNo; i++) fs.rmSync(path.join(dir, '..', path.basename(dir) + `-case-${i}`), { recursive: true, force: true });
});

const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'scope-ci-wait-')));
const g = (...args) => execFileSync('git', args, { cwd: dir, encoding: 'utf8' }).trim();
g('init', '-q', '-b', 'main');
g('config', 'user.email', 'test@example.com');
g('config', 'user.name', 'test');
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
const named = commitWith(CI('- `test`\n- `lint`'));
const noConfig = commitWith(null);

let caseNo = 0;
// A read script answering call n (1-based) with `answers[n - 1]`, the last answer repeating: `{ out, exit, hang }`. It
// appends each call's `<sha>` substitution to `shas`, and counts calls in `count`. `delay` is the seconds a call sleeps
// before it answers, and `pid` writes the call's shell pid to the file `pid`.
function readScript(answers) {
  const d = path.join(dir, `..`, path.basename(dir) + `-case-${++caseNo}`);
  fs.mkdirSync(d);
  const count = path.join(d, 'count');
  const shas = path.join(d, 'shas');
  const arms = answers.map((a, i) => {
    const n = i === answers.length - 1 ? '*' : String(i + 1);
    const body = [
      a.delay ? `sleep ${a.delay}` : ':',
      a.pid ? `echo $$ > '${d}/pid'` : ':',
      a.out ? `printf '%s' '${a.out.replace(/'/g, "'\\''")}'` : ':',
      a.err ? `printf '%s\\n' '${a.err}' >&2` : ':',
      a.hang ? `sleep 1000 & echo $! > '${d}/child'; wait` : ':',
      `exit ${a.exit || 0}`,
    ].join('; ');
    return `  ${n}) ${body} ;;`;
  });
  const file = path.join(d, 'read.sh');
  fs.writeFileSync(file, [
    `n=$(( $(cat '${count}' 2>/dev/null || echo 0) + 1 )); echo $n > '${count}'`,
    `printf '%s\\n' '<sha>' >> '${shas}'`,
    'case $n in',
    ...arms,
    'esac',
    '',
  ].join('\n'));
  const reads = () => Number(fs.existsSync(count) ? fs.readFileSync(count, 'utf8').trim() : 0);
  return { file, d, reads, shas: () => fs.readFileSync(shas, 'utf8').split('\n').filter(Boolean) };
}

// The verb through the real CLI: resolves `{ code, signal, out, err }`.
function wait(args, o = {}) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [scopePath, 'ci', ...args], { cwd: dir, stdio: [o.stdinOpen ? 'pipe' : 'ignore', 'pipe', 'pipe'] });
    let out = '';
    let err = '';
    child.stdout.on('data', (c) => (out += c));
    child.stderr.on('data', (c) => (err += c));
    if (o.onStart) o.onStart(child);
    // A verb that never exits is killed at this qualitative ceiling, so the case fails instead of hanging the suite.
    const ceiling = o.killAfterMs ? setTimeout(() => child.kill('SIGKILL'), o.killAfterMs) : null;
    child.on('close', (code, signal) => {
      clearTimeout(ceiling);
      resolve({ code, signal, out, err });
    });
  });
}
// Waits until the pid in a read's child file is gone: resolves `null` once the probe throws ESRCH, else a failure text
// naming what it read. A child killed by its process group can still await its SIGKILL or its reap by init after the
// verb exits, and the probe succeeds in both states, so the helper polls. The ceiling is SPAWN_CEILING_MS of 10 ms polls, counted
// in polls, never a clock deadline (ADR 0086).
async function waitGone(file) {
  const text = fs.readFileSync(file, 'utf8');
  const pid = /^\d+$/.test(text.trim()) ? Number(text.trim()) : 0;
  if (pid <= 0) return `child file holds no positive integer: ${JSON.stringify(text)}`;
  for (let i = 0; i < SPAWN_CEILING_MS / 10; i++) {
    try {
      process.kill(pid, 0);
    } catch (e) {
      return e.code === 'ESRCH' ? null : `probing child ${pid} failed: ${e.stack || e}`;
    }
    await new Promise((r) => setTimeout(r, 10));
  }
  return `child ${pid} survived ${SPAWN_CEILING_MS / 10} polls of 10 ms`;
}
const lines = (...pairs) => pairs.map((p) => p.join('\t')).join('\n') + '\n';
const GREEN = lines(['test', 'success', 'https://ci/1'], ['lint', 'success', 'https://ci/2']);

describe('scope.js ci --wait', { concurrency: true }, () => {
  test('Every named check green on the first read: exit 0, the plain verb\'s green line naming the full SHA, one read.', async () => {
    const s = readScript([{ out: GREEN }]);
    const r = await wait(['--sha', named, '--wait', '--read', s.file, '--timeout', '1']);
    assert.equal(r.code, 0, JSON.stringify(r));
    assert.match(r.out, new RegExp(`^ci: green ${named}$`, 'm'));
    assert.equal(s.reads(), 1);
  });

  test('Pending, then green on the next read 30 s later: exit 0 after the second read, before the deadline.', async () => {
    const s = readScript([{ out: lines(['test', 'in_progress'], ['lint', 'success']) }, { out: GREEN }]);
    const r = await wait(['--sha', named, '--wait', '--read', s.file, '--timeout', '61']);
    assert.equal(r.code, 0, JSON.stringify(r));
    assert.match(r.out, /^ci: green /m);
    assert.equal(s.reads(), 2);
  });

  test('Pending, then a green final read at the deadline: exit 0.', async () => {
    const s = readScript([{ out: lines(['test', 'queued']) }, { out: GREEN }]);
    const r = await wait(['--sha', named, '--wait', '--read', s.file, '--timeout', '1']);
    assert.equal(r.code, 0, JSON.stringify(r));
    assert.equal(s.reads(), 2);
  });

  test('A failed named check ends the wait at the first read that shows it: exit 4, naming the check and its link.', async () => {
    const s = readScript([{ out: lines(['test', 'failure', 'https://ci/9'], ['lint', 'in_progress']) }]);
    const r = await wait(['--sha', named, '--wait', '--read', s.file, '--timeout', '61']);
    assert.equal(r.code, 4, JSON.stringify(r));
    assert.match(r.out, /^failed\ttest\tfailure\thttps:\/\/ci\/9$/m);
    assert.equal(s.reads(), 1);
  });

  test('`--every`: a failed check beside a pending one keeps the wait reading; it ends at the first read with none pending.', async () => {
    const s = readScript([
      { out: lines(['build', 'failure', 'https://ci/5'], ['deploy', 'in_progress']) },
      { out: lines(['build', 'failure', 'https://ci/5'], ['deploy', 'success']) },
    ]);
    const r = await wait(['--sha', noConfig, '--every', '--wait', '--read', s.file, '--timeout', '61']);
    assert.equal(r.code, 4, JSON.stringify(r));
    assert.match(r.out, /^failed\tbuild\tfailure\thttps:\/\/ci\/5$/m);
    assert.doesNotMatch(r.out, /^pending/m);
    assert.equal(s.reads(), 2);
  });

  test('`--every`: an empty read settles at once, green with `(no check report read)`.', async () => {
    const s = readScript([{ out: '' }]);
    const r = await wait(['--sha', noConfig, '--every', '--wait', '--read', s.file, '--timeout', '61']);
    assert.equal(r.code, 0, JSON.stringify(r));
    assert.match(r.out, new RegExp(`^ci: green ${noConfig} \\(no check report read\\)$`, 'm'));
    assert.equal(s.reads(), 1);
  });

  test('`--every`: a check still pending at the deadline ends the wait after one final read, exit 3 with its `pending` line.', async () => {
    const s = readScript([{ out: lines(['deploy', 'in_progress', 'https://ci/7']) }]);
    const r = await wait(['--sha', noConfig, '--every', '--wait', '--read', s.file, '--timeout', '1']);
    assert.equal(r.code, 3, JSON.stringify(r));
    assert.match(r.out, /^pending\tdeploy\tin_progress\thttps:\/\/ci\/7$/m);
    assert.equal(s.reads(), 2);
  });

  test('`--every`: a pending check that reads `success` on the next read ends the wait green, exit 0.', async () => {
    const s = readScript([{ out: lines(['deploy', 'in_progress']) }, { out: lines(['deploy', 'success']) }]);
    const r = await wait(['--sha', noConfig, '--every', '--wait', '--read', s.file, '--timeout', '1']);
    assert.equal(r.code, 0, JSON.stringify(r));
    assert.match(r.out, new RegExp(`^ci: green ${noConfig}$`, 'm'));
    assert.equal(s.reads(), 2);
  });

  test('`--every` with an unresolvable sha refuses as cannot-judge, exit 2, before any read.', async () => {
    const s = readScript([{ out: GREEN }]);
    const r = await wait(['--sha', 'deadbeef'.repeat(5), '--every', '--wait', '--read', s.file, '--timeout', '61']);
    assert.equal(r.code, 2, JSON.stringify(r));
    assert.equal(s.reads(), 0);
  });

  test('`--grace`: an empty read inside the grace does not end the wait; the check the next read reports decides it, exit 0.', async () => {
    const s = readScript([{ out: '' }, { out: lines(['full-suite', 'success']) }]);
    const r = await wait(['--sha', noConfig, '--every', '--wait', '--grace', '1', '--read', s.file, '--timeout', '61']);
    assert.equal(r.code, 0, JSON.stringify(r));
    assert.match(r.out, new RegExp(`^ci: green ${noConfig}$`, 'm'));
    assert.equal(s.reads(), 2);
  });

  const graced = (s, grace, timeout) => wait(['--sha', noConfig, '--every', '--wait', '--grace', grace, '--read', s.file, '--timeout', timeout]);

  for (const state of ['success', 'failure']) {
    test(`\`--grace\`: a read whose checks all finished does not end the wait inside the grace; a check registered later decides it. (${state})`, async () => {
      const s = readScript([
        { out: lines(['lint', state]) },
        { out: lines(['lint', 'success'], ['full-suite', 'in_progress']) },
        { out: lines(['lint', 'success'], ['full-suite', 'failure', 'https://ci/8']) },
      ]);
      const r = await graced(s, '1', '61');
      assert.equal(r.code, 4, JSON.stringify(r));
      assert.match(r.out, /^failed\tfull-suite\tfailure\thttps:\/\/ci\/8$/m);
      assert.equal(s.reads(), 3);
    });
  }

  test('`--grace`: a read started inside the grace does not end the wait, though it ends after the grace.', async () => {
    const s = readScript([{ out: '', delay: 6 }, { out: lines(['full-suite', 'success']) }]);
    const r = await graced(s, '5', '61');
    assert.equal(r.code, 0, JSON.stringify(r));
    assert.match(r.out, new RegExp(`^ci: green ${noConfig}$`, 'm'));
    assert.equal(s.reads(), 2);
  });

  // The second read starts about 30 s in and the third about 60 s in: the 45 s grace holds 15 s from each.
  test('`--grace` counts seconds from the start of the wait: an empty read 30 s in is still inside a 45 s grace.', async () => {
    const s = readScript([{ out: '' }, { out: '' }, { out: lines(['full-suite', 'success']) }]);
    const r = await graced(s, '45', '121');
    assert.equal(r.code, 0, JSON.stringify(r));
    assert.match(r.out, new RegExp(`^ci: green ${noConfig}$`, 'm'));
    assert.equal(s.reads(), 3);
  });

  test('`--grace` longer than the timeout: the final read at the deadline is judged as without it, green on an empty read.', async () => {
    const s = readScript([{ out: '' }]);
    const r = await graced(s, '100', '1');
    assert.equal(r.code, 0, JSON.stringify(r));
    assert.match(r.out, new RegExp(`^ci: green ${noConfig} \\(no check report read\\)$`, 'm'));
    assert.equal(s.reads(), 2);
  });

  for (const [label, first] of [
    ['an empty read before it', { out: '' }],
    ['a finished check before it', { out: lines(['lint', 'success']) }],
    ['no successful read', { err: 'boom first', exit: 1 }],
  ]) {
    test(`\`--grace\`: a failed final read never ends green, exit 5 with that read's stderr. (${label})`, async () => {
      const s = readScript([first, { err: 'boom final', exit: 1 }]);
      const r = await graced(s, '100', '1');
      assert.equal(r.code, 5, JSON.stringify(r));
      assert.match(r.out, new RegExp(`^ci: read-failed ${noConfig}$`, 'm'));
      assert.match(r.out, /boom final/);
      assert.doesNotMatch(r.out, /^ci: green/m);
      assert.equal(s.reads(), 2);
    });
  }

  test('`--grace`: a failed final read after a pending one prints the pending judgment, exit 3.', async () => {
    const s = readScript([{ out: lines(['deploy', 'queued']) }, { exit: 1 }]);
    const r = await graced(s, '100', '1');
    assert.equal(r.code, 3, JSON.stringify(r));
    assert.match(r.out, /^pending\tdeploy\tqueued$/m);
    assert.equal(s.reads(), 2);
  });

  // The second read starts about 30 s in, short of the deadline, and the third is the final one at 45 s.
  test('`--grace`: a failed final read is judged by the last successful read alone, not an earlier pending one: exit 5.', async () => {
    const s = readScript([{ out: lines(['deploy', 'queued']) }, { out: lines(['deploy', 'success']) }, { exit: 1 }]);
    const r = await graced(s, '100', '45');
    assert.equal(r.code, 5, JSON.stringify(r));
    assert.match(r.out, new RegExp(`^ci: read-failed ${noConfig}$`, 'm'));
    assert.equal(s.reads(), 3);
  });

  test('`--every` without `--grace`: a failed final read with no successful read stays green, exit 0.', async () => {
    const s = readScript([{ err: 'boom', exit: 1 }]);
    const r = await wait(['--sha', noConfig, '--every', '--wait', '--read', s.file, '--timeout', '1']);
    assert.equal(r.code, 0, JSON.stringify(r));
    assert.match(r.out, /\(no check report read\)/);
    assert.equal(s.reads(), 2);
  });

  test('`--grace`: three failed reads in a row inside the grace exit 5.', async () => {
    const s = readScript([{ err: 'boom', exit: 1 }]);
    const r = await graced(s, '3000', '3000');
    assert.equal(r.code, 5, JSON.stringify(r));
    assert.match(r.out, new RegExp(`^ci: read-failed ${noConfig}$`, 'm'));
    assert.equal(s.reads(), 3);
  });

  test('`--grace` with an unresolvable sha refuses as cannot-judge, exit 2, before any read.', async () => {
    const s = readScript([{ out: GREEN }]);
    const r = await wait(['--sha', 'deadbeef'.repeat(5), '--every', '--wait', '--grace', '100', '--read', s.file, '--timeout', '61']);
    assert.equal(r.code, 2, JSON.stringify(r));
    assert.equal(s.reads(), 0);
  });

  const noneSha = commitWith(CI('`none`'));
  const malformed = commitWith(CI('none\n\n- `lint`'));
  for (const [label, sha] of [['none', noneSha], ['malformed', malformed], ['unresolvable', 'deadbeef'.repeat(5)]]) {
    test(`No named checks, a malformed \`## CI\`, or an unresolvable \`--sha\`: exit 2 after at most one read. (${label})`, async () => {
      const s = readScript([{ out: GREEN }]);
      const r = await wait(['--sha', sha, '--wait', '--read', s.file, '--timeout', '61']);
      assert.equal(r.code, 2, JSON.stringify(r));
      assert.match(r.out, /^ci: cannot-judge /m);
      assert.ok(s.reads() <= 1, String(s.reads()));
    });
  }

  test('Every named check finished, none green, none pending: exit 3 at once.', async () => {
    const s = readScript([{ out: lines(['test', 'skipped'], ['lint', 'neutral']) }]);
    const r = await wait(['--sha', named, '--wait', '--read', s.file, '--timeout', '61']);
    assert.equal(r.code, 3, JSON.stringify(r));
    assert.match(r.out, /^finished\ttest\tskipped$/m);
    assert.equal(s.reads(), 1);
  });

  test('Still pending at the deadline: exactly one final read, then exit 3 naming each pending or missing check.', async () => {
    const s = readScript([{ out: lines(['test', 'in_progress']) }]);
    const r = await wait(['--sha', named, '--wait', '--read', s.file, '--timeout', '1']);
    assert.equal(r.code, 3, JSON.stringify(r));
    assert.match(r.out, new RegExp(`^ci: not-green ${named}$`, 'm'));
    assert.match(r.out, /^pending\ttest\tin_progress$/m);
    assert.match(r.out, /^pending\tlint\tmissing$/m);
    assert.equal(s.reads(), 2);
  });

  // A failed read's partial stdout is never judged, though it reads green.
  test('Two failed reads, then a green one: exit 0.', async () => {
    const s = readScript([{ out: GREEN, exit: 1 }, { out: GREEN, exit: 1 }, { out: GREEN }]);
    const r = await wait(['--sha', named, '--wait', '--read', s.file, '--timeout', '61']);
    assert.equal(r.code, 0, JSON.stringify(r));
    assert.equal(s.reads(), 3);
  });

  test('Three failed reads in a row, at 0, 30, and 60 s under --timeout 61: exit 5 with the last read\'s stderr.', async () => {
    const s = readScript([{ out: GREEN, err: 'boom 1', exit: 1 }, { err: 'boom 2', exit: 1 }, { err: 'boom\u001b[31m\u009b\u200b 3', exit: 7 }]);
    const r = await wait(['--sha', named, '--wait', '--read', s.file, '--timeout', '61']);
    assert.equal(r.code, 5, JSON.stringify(r));
    assert.match(r.out, new RegExp(`^ci: read-failed ${named}$`, 'm'));
    assert.match(r.out, /boom 3/);
    assert.doesNotMatch(r.out, /[\u001b\u009b\u200b]/);
    assert.doesNotMatch(r.out, /^ci: green/m);
    assert.equal(s.reads(), 3);
  });

  test('A successful read resets the count: failed, failed, pending, then a failed final read exits 3, not 5.', async () => {
    const s = readScript([{ exit: 1 }, { exit: 1 }, { out: lines(['test', 'queued'], ['lint', 'success']) }, { exit: 1 }]);
    const r = await wait(['--sha', named, '--wait', '--read', s.file, '--timeout', '61']);
    assert.equal(r.code, 3, JSON.stringify(r));
    assert.match(r.out, /^pending\ttest\tqueued$/m);
    assert.equal(s.reads(), 4);
  });

  test('A failed final read with no successful read before it names that no check report was read, and prints that read\'s stderr.', async () => {
    const s = readScript([{ err: 'boom\u001b[31m\u009b\u200b final', exit: 1 }]);
    const r = await wait(['--sha', named, '--wait', '--read', s.file, '--timeout', '1']);
    assert.equal(r.code, 3, JSON.stringify(r));
    assert.match(r.out, /\(no check report read\)/);
    assert.match(r.out, /boom final/);
    assert.doesNotMatch(r.out, /[\u001b\u009b\u200b]/);
    assert.equal(s.reads(), 2);
  });

  test('A read that hangs is ended at its bound (10 s under --timeout 1), with the child it started, and counts as failed.', async () => {
    const s = readScript([{ out: GREEN, hang: true }, { out: lines(['test', 'queued']) }]);
    const r = await wait(['--sha', named, '--wait', '--read', s.file, '--timeout', '1']);
    assert.equal(r.code, 3, JSON.stringify(r));
    assert.equal(s.reads(), 2);
    const gone = await waitGone(path.join(s.d, 'child'));
    assert.equal(gone, null, gone);
  });

  // The fixture's last commit, so `HEAD` names it.
  const head = commitWith(CI('- `test`\n- `lint`\n'));
  test(`\`--sha HEAD\` puts the full hex SHA into the script; text such as \`$(...)\` in \`--sha\` never reaches the shell. (sha substitution)`, async () => {
    const s = readScript([{ out: GREEN }]);
    const r = await wait(['--sha', 'HEAD', '--wait', '--read', s.file, '--timeout', '1']);
    assert.equal(r.code, 0, JSON.stringify(r));
    assert.match(r.out, new RegExp(`^ci: green ${head}$`, 'm'));
    assert.deepEqual(s.shas(), [head]);
    const t = readScript([{ out: GREEN }]);
    const marker = path.join(t.d, 'pwned');
    const q = await wait(['--sha', `$(touch ${marker})`, '--wait', '--read', t.file, '--timeout', '1']);
    assert.equal(q.code, 2, JSON.stringify(q));
    assert.ok(!fs.existsSync(marker));
    assert.equal(t.reads(), 0);
  });
  test(`\`--sha HEAD\` puts the full hex SHA into the script; text such as \`$(...)\` in \`--sha\` never reaches the shell. (sha substitution named)`, async () => {
    const s = readScript([{ out: GREEN }]);
    const r = await wait(['--sha', named.slice(0, 10), '--wait', '--read', s.file, '--timeout', '1']);
    assert.equal(r.code, 0, JSON.stringify(r));
    assert.deepEqual(s.shas(), [named]);
  });

  for (const [label, sig] of [['SIGTERM', 'SIGTERM'], ['SIGHUP', 'SIGHUP']]) {
    test(`SIGTERM or SIGHUP ends the running read and its children, prints \`ci: stopped <sha>\`, and exits 6. (${label})`, async () => {
      const s = readScript([{ hang: true }]);
      const childFile = path.join(s.d, 'child');
      const r = await wait(['--sha', named, '--wait', '--read', s.file, '--timeout', '61'], {
        onStart: (child) => {
          const poll = setInterval(() => {
            if (fs.existsSync(childFile) && fs.readFileSync(childFile, 'utf8').trim()) {
              clearInterval(poll);
              child.kill(sig);
            }
          }, 50);
          // A verb that exits before the read starts ends the poll, so the case fails instead of hanging.
          child.on('exit', () => clearInterval(poll));
        },
      });
      assert.equal(r.code, 6, JSON.stringify(r));
      assert.match(r.out, new RegExp(`^ci: stopped ${named}$`, 'm'));
      assert.doesNotMatch(r.out, /^ci: (green|not-green|failed|cannot-judge)/m);
      const gone = await waitGone(childFile);
      assert.equal(gone, null, gone);
    });
  }

  // The read's shell writes its pid and exits. Once that pid is gone the verb has reaped it and is in the 30 s pause.
  test('SIGTERM in the pause after a completed empty read inside the grace prints `ci: stopped <sha>` and exits 6, with no further read.', async () => {
    const s = readScript([{ out: '', pid: true }]);
    const pidFile = path.join(s.d, 'pid');
    let gone;
    const r = await wait(['--sha', noConfig, '--every', '--wait', '--grace', '100', '--read', s.file, '--timeout', '61'], {
      onStart: (child) => {
        const poll = setInterval(async () => {
          if (fs.existsSync(pidFile) && fs.readFileSync(pidFile, 'utf8').endsWith('\n')) {
            clearInterval(poll);
            gone = await waitGone(pidFile);
            child.kill('SIGTERM');
          }
        }, 50);
        child.on('exit', () => clearInterval(poll));
      },
    });
    assert.equal(gone, null, gone);
    assert.equal(r.code, 6, JSON.stringify(r));
    assert.match(r.out, new RegExp(`^ci: stopped ${noConfig}$`, 'm'));
    assert.doesNotMatch(r.out, /^ci: (green|not-green|failed|cannot-judge)/m);
    assert.equal(s.reads(), 1);
  });

  test('Started with stdin left open, `--wait` still runs and exits.', async () => {
    const s = readScript([{ out: GREEN }]);
    const r = await wait(['--sha', named, '--wait', '--read', s.file, '--timeout', '1'], { stdinOpen: true, killAfterMs: SPAWN_CEILING_MS });
    assertSpawnDecided(r, 'scope.js ci --wait (stdin left open)');
    assert.equal(r.code, 0, JSON.stringify(r));
  });

  const s = readScript([{ out: GREEN }]);
  for (const [label, args, re] of [
    ['wait without read', ['--sha', named, '--wait'], /--read/],
    ['read without wait', ['--sha', named, '--read', s.file], /--wait/],
    ['missing read file', ['--sha', named, '--wait', '--read', path.join(dir, 'nope.sh')], /cannot be read/],
    ['timeout zero', ['--sha', named, '--wait', '--read', s.file, '--timeout', '0'], /--timeout/],
    ['timeout text', ['--sha', named, '--wait', '--read', s.file, '--timeout', '1.5'], /--timeout/],
    ['grace zero', ['--sha', named, '--every', '--wait', '--read', s.file, '--grace', '0'], /--grace needs a positive whole number/],
    ['grace text', ['--sha', named, '--every', '--wait', '--read', s.file, '--grace', '1.5'], /--grace needs a positive whole number/],
    ['grace without every', ['--sha', named, '--wait', '--read', s.file, '--grace', '5'], /--grace needs --every/],
    ['grace without wait', ['--sha', named, '--every', '--grace', '5'], /--grace needs --wait/],
    ['grace swallowing help', ['--sha', named, '--every', '--wait', '--read', s.file, '--grace', '--help'], /--grace needs a value/],
  ]) {
    test(`Each usage refusal exits 1 and names the problem. (${label})`, async () => {
      const r = await wait(args, { stdinOpen: true, onStart: (c) => c.stdin.end() });
      assert.equal(r.code, 1, JSON.stringify(r));
      assert.match(r.err, re);
    });
  }
});
