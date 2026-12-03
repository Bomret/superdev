'use strict';

// Suite for plugin/hooks/merge-guard.js (ADR 0227). The hook is one raw-text check over a subagent's Bash command.
// The suite requires the hook (silent, require.main guard) and calls its exported decide(), and spawns it once
// for the hook's stdin and exit-code contract. A CRLF command, a backslash continuation before a CRLF included, is judged line by
// line as its LF form is.

const { test } = require('node:test');
const assert = require('node:assert');
const cp = require('node:child_process');
const fs = require('node:fs');

const { assertSpawnDecided } = require('./spawn-verdict');

const hookPath = require.resolve('../plugin/hooks/merge-guard.js');
const { decide } = require(hookPath);

const sub = (command) => ({ agent_id: 'a1', tool_input: { command } });
const ctl = (command) => ({ tool_input: { command } });

const DENIED = [
  'git push',
  'git -C /x/scopetree merge main',
  'rtk git push',
  '/usr/bin/git rebase main',
  'GIT push',
  'git \\\npush',
  'gh pr merge 3',
  'gh api -X PUT repos/o/r/pulls/1/merge',
  'tea pr merge 3',
  'tea pr m 3',
  'node "${CLAUDE_PLUGIN_ROOT}/scripts/scope.js" push --root r',
  'node "${CLAUDE_PLUGIN_ROOT}/scripts/scope.js" prototype push --root r --remote origin prototype/a',
  'node "${CLAUDE_PLUGIN_ROOT}/scripts/scope.js" prototype push --delete --root r',
  'git pull',
  'cd x && git push -u origin s',
  'git add -A\ngit commit -m x\ngit push',
  '$(git push)',
  'echo `git push`',
  'git push>/dev/null',
  'git push</dev/null',
  'tea pr m>/dev/null',
  'git commit -m "git push fails"',
  '\\git push',
  '\\gh pr merge 3',
  '\\tea pr m 3',
  // Over-denials ADR 0227 accepts: a verb word after a lead word denies whatever the command does.
  'git stash push -u -m tag',
  'git log feat/merge',
  'grep -rn "git push" plugin',
  // A heredoc line that itself holds a lead word and a verb is denied.
  "git commit -F - <<'EOF'\nfix: run git push later\nEOF",
  // A CRLF command is judged as its LF form: a backslash continuation before a CRLF joins, and a CRLF line with a verb is denied.
  'git \\\r\npush',
  'git add -A\r\ngit commit -m x\r\ngit push',
];
const ALLOWED = [
  'git add src/push.ts',
  "git commit -F - <<'EOF'\nfix: merge the lists\nEOF",
  // CRLF lines are judged one by one, as their LF forms are: a harmless second line and a CRLF heredoc message stay allowed.
  'git add -A\r\ngrep -n merge file.md',
  "git commit -F - <<'EOF'\r\nfix: merge the lists\r\nEOF",
  'grep -n merge file.md',
  'node scope.js dod-merge',
  'node tests/merge-guard.test.js',
  'scope.js test path tests/push.test.js -- node tests/push.test.js',
  'git status',
  'git merge-base main HEAD',
  'forgit push',
  'npm test',
  'git add -A && git commit -m x',
  'echo m',
];

test('A subagent is denied every DENIED command and allowed every ALLOWED one; the controller runs both', () => {
  for (const c of DENIED) {
    assert.equal(decide(sub(c)).block, true, 'a subagent call is denied: ' + JSON.stringify(c));
    assert.equal(decide(ctl(c)).block, false, 'the controller runs it: ' + JSON.stringify(c));
  }
  for (const c of ALLOWED) {
    assert.equal(decide(sub(c)).block, false, 'a subagent call is allowed: ' + JSON.stringify(c));
    assert.equal(decide(ctl(c)).block, false, 'the controller runs it: ' + JSON.stringify(c));
  }
  assert.equal(decide({}).block, false, 'no input fields → allow');
  assert.equal(decide(null).block, false, 'no input → allow');
  assert.equal(decide({ agent_id: 'a1' }).block, false, 'a subagent call with no command → allow');
});

test('`abandon` is a verb word only as the first word after `scope.js` (INV-0141); the operator runs it', () => {
  const denied = [
    'node "${CLAUDE_PLUGIN_ROOT}/scripts/scope.js" abandon apply --root r --base main --token t',
    'node "${CLAUDE_PLUGIN_ROOT}/scripts/scope.js" abandon inventory --root r',
    'node scope.js abandon inventory',
    "cd x && node '/p/scope.js' abandon apply",
    'node /p/Scope.JS abandon apply',
    'node scope.js "abandon" apply',
    "node scope.js 'abandon' inventory",
    'node scope.js ab""andon apply',
    "node scope.js ab''andon apply",
  ];
  for (const c of denied) {
    assert.equal(decide(sub(c)).block, true, 'a subagent call is denied: ' + JSON.stringify(c));
    assert.equal(decide(ctl(c)).block, false, 'the operator runs it: ' + JSON.stringify(c));
  }
  const allowed = [
    'git log feat/abandon',
    "git branch --list 'slice/abandon/*'",
    'node "${CLAUDE_PLUGIN_ROOT}/scripts/scope.js" step clear --root /r/.superdev/scopes/abandon',
    'node scope.js base resolve --branch feat/abandon --base main',
    'node scope.js ABANDON inventory',
  ];
  for (const c of allowed) {
    assert.equal(decide(sub(c)).block, false, 'a subagent call passes: ' + JSON.stringify(c));
  }
});

test('A whole-command progress-log append into `.superdev/scopes/` passes with a body quoting an integration verb, and every other shape gets the line check (ADR 0300, INV-0141).', () => {
  const P = '"/r/my repo/.superdev/scopes/s/reports/a/progress.md"';
  const OPEN = `cat >> ${P} <<'SUPERDEV_TEXT_EOF'`;
  const BODY = 'Review — cycle 0\nthe controller runs `git merge --no-ff`\ngh pr merge 3\n$(git push)';
  const allowed = [
    `${OPEN}\n${BODY}\nSUPERDEV_TEXT_EOF`,
    `${OPEN}\n${BODY}\nSUPERDEV_TEXT_EOF\n`,
    `${OPEN}\nSUPERDEV_TEXT_EOF`,
    `cat >> "/r/.superdev/scopes/s/sweep.md" <<'SUPERDEV_TEXT_EOF'\n${BODY}\nSUPERDEV_TEXT_EOF`,
    `cat >> ".superdev/scopes/s/reports/a/progress.md" <<'SUPERDEV_TEXT_EOF'\n${BODY}\nSUPERDEV_TEXT_EOF`,
  ];
  for (const c of allowed) assert.equal(decide(sub(c)).block, false, 'the append passes: ' + JSON.stringify(c));
  const denied = [
    // A command after the terminator, or a body line the shell ends at, is read as commands.
    `${OPEN}\n${BODY}\nSUPERDEV_TEXT_EOF\ngit push`,
    `${OPEN}\nx \\\nSUPERDEV_TEXT_EOF\ngit push\nSUPERDEV_TEXT_EOF`,
    `${OPEN}\n${BODY}`,
    // The opener is the whole first line, and the first line of the command.
    `${OPEN} | sh\n${BODY}\nSUPERDEV_TEXT_EOF`,
    `${OPEN}; sh -s\n${BODY}\nSUPERDEV_TEXT_EOF`,
    `sh -s \\\n${OPEN}\n${BODY}\nSUPERDEV_TEXT_EOF`,
    `cat <<EOF\n${OPEN}\n${BODY}\nSUPERDEV_TEXT_EOF\nEOF`,
    ` ${OPEN}\n${BODY}\nSUPERDEV_TEXT_EOF`,
    `${OPEN}\r\n${BODY}\r\nSUPERDEV_TEXT_EOF`,
    // Another command than `cat`, an unquoted or other delimiter, or tab stripping.
    `bash <<'SUPERDEV_TEXT_EOF'\n${BODY}\nSUPERDEV_TEXT_EOF`,
    `cat >> ${P} <<SUPERDEV_TEXT_EOF\n${BODY}\nSUPERDEV_TEXT_EOF`,
    `cat >> ${P} <<'EOF'\n${BODY}\nEOF`,
    `cat >> ${P} <<-'SUPERDEV_TEXT_EOF'\n${BODY}\nSUPERDEV_TEXT_EOF`,
    // A path unquoted, outside `.superdev/scopes/`, not `.md`, climbing out, or expanded by the shell.
    `cat >> /r/.superdev/scopes/s/reports/a/progress.md <<'SUPERDEV_TEXT_EOF'\n${BODY}\nSUPERDEV_TEXT_EOF`,
    `cat >> "/tmp/progress.md" <<'SUPERDEV_TEXT_EOF'\n${BODY}\nSUPERDEV_TEXT_EOF`,
    `cat >> "/r/.superdev/scopes/s/x.sh" <<'SUPERDEV_TEXT_EOF'\n${BODY}\nSUPERDEV_TEXT_EOF`,
    `cat >> "/r/.superdev/scopes/../../.git/hooks/x.md" <<'SUPERDEV_TEXT_EOF'\n${BODY}\nSUPERDEV_TEXT_EOF`,
    `cat >> "/r/.superdev/scopes/$(sh x)/p.md" <<'SUPERDEV_TEXT_EOF'\n${BODY}\nSUPERDEV_TEXT_EOF`,
    `cat >> "/r/.superdev/scopes/\`sh x\`/p.md" <<'SUPERDEV_TEXT_EOF'\n${BODY}\nSUPERDEV_TEXT_EOF`,
  ];
  for (const c of denied) assert.equal(decide(sub(c)).block, true, 'the line check denies it: ' + JSON.stringify(c));
});

test('The `m` alias is a verb after `tea` only.', () => {
  assert.equal(decide(sub('git m 3')).block, false, 'git has no m alias');
  assert.equal(decide(sub('gh pr m 3')).block, false, 'gh has no m alias');
});

test('The denial names the way out for a commit message holding a verb.', () => {
  const { reason } = decide(sub('git push'));
  assert.match(reason, /subagents must not integrate/);
  assert.ok(reason.includes("git commit -F - <<'EOF'"), 'the denial names the heredoc form');
  assert.match(reason, /as long as no line of it holds/, 'the denial states the heredoc passes only without a lead word and verb on one line');
});

test('A verb word that is a path or ref segment denies its line, and the denial names that case and its rewrites (INV-0141): a parent directory whose path holds no verb segment, or the controller for a ref or a command that cannot be rewritten so.', () => {
  for (const cmd of ['git add src/push/notify.ts', 'git log feat/merge']) {
    const r = decide(sub(cmd));
    assert.equal(r.block, true, `${cmd} is denied`);
    assert.match(r.reason, /segment of a path or ref/, `the denial for ${cmd} names the path or ref segment case`);
    assert.match(r.reason, /parent directory whose path holds no verb segment/, `the denial for ${cmd} names the parent-directory rewrite`);
    assert.match(r.reason, /leave the command to the controller/, `the denial for ${cmd} names the controller rewrite`);
    assert.ok(r.reason.includes("git commit -F - <<'EOF'"), `the denial for ${cmd} still names the heredoc form`);
    assert.match(r.reason, /as long as no line of it holds/, `the denial for ${cmd} still names the heredoc limit`);
  }
  assert.equal(decide(sub('git add src/')).block, false, 'the parent-directory rewrite passes');
  assert.equal(decide(sub('git add src/push')).block, true, 'a parent directory still holding a verb segment stays denied');
});

test('merge-guard requires no module (ADR 0227).', () => {
  assert.ok(!/require\(/.test(fs.readFileSync(hookPath, 'utf8').replace(/^\s*\/\/.*$/gm, '').replace(/require\.main/g, '')), 'merge-guard.js requires no module');
});

// Catastrophic backtracking is qualitative, so a loose ceiling falsifies what a tight one did: keep the ceiling and
// loosen it rather than drop it (root AGENTS.md, working rule "A duration assertion is legitimate only against a
// same-run baseline, or a qualitative ceiling").
test('A long line with many lead words and no verb answers in linear time: 10x the input costs ~10x when linear and ~100x when quadratic, so the 50x ceiling falsifies only the latter (ADR 0149).', () => {
  const { timePair } = require('./linear-time');
  const run = (n) => {
    decide(sub('git '.repeat(n) + 'status'));
    decide(sub('\n'.repeat(n) + 'git push'));
    decide(sub('git ' + 'a '.repeat(n)));
  };
  const [base, big] = timePair(run, 2000, 20000, 50);
  assert.ok(big < 50 * base, `a long command must scale linearly: 2000 took ${base} ns, 20000 took ${big} ns`);
});

// That requiring it prints nothing is proven in tests/plugin-layout.test.js.
test('Spawning the hook directly (as Claude Code\'s hook invocation does) decides: the guard\'s decision path.', () => {
  const spawned = cp.spawnSync(process.execPath, [hookPath], { input: JSON.stringify(sub('git merge scope')), encoding: 'utf8', timeout: 5000 });
  assertSpawnDecided(spawned, 'spawning merge-guard.js directly');
  assert.equal(spawned.status, 2, 'a subagent merge exits 2');
  assert.match(spawned.stderr, /subagents must not integrate/, 'and reports the merge-guard reason');
  const allowed = cp.spawnSync(process.execPath, [hookPath], { input: JSON.stringify(ctl('git merge scope')), encoding: 'utf8', timeout: 5000 });
  assertSpawnDecided(allowed, 'spawning merge-guard.js with a controller call');
  assert.equal(allowed.status, 0, 'a controller merge exits 0');
  const garbage = cp.spawnSync(process.execPath, [hookPath], { input: 'not json', encoding: 'utf8', timeout: 5000 });
  assertSpawnDecided(garbage, 'spawning merge-guard.js with malformed input');
  assert.equal(garbage.status, 0, 'malformed input never blocks');
});

