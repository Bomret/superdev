#!/usr/bin/env node
'use strict';

// test-guard: deterministic PreToolUse(Bash) guard (ADR 0312, INV-0236).
// A test run inside a run tree goes through `scope.js test path`, which writes the run record the trace, the rerun reuse, and
// a reviewer read. The guard judges every Bash call, the main session's and a subagent's, and denies a call in a run tree
// that runs a listed test runner outside `scope.js`.
//
// A call is in a run tree when its `cwd` lies under `.superdev/scopes/<slug>/scopetree` or `.superdev/scopes/<slug>/slicetrees/<id>`,
// or when a line of its command names such a path. The path is read in any spelling: absolute, relative to the `cwd`, an MSYS
// drive path (`/c/…`, read as `C:/…` on Windows), or with backslashes (ADR 0150). The tree the call is judged in is the `cwd`'s
// run tree where the `cwd` lies in one, otherwise the first run tree a line names. Its `docs/agents/verification.md` lists the
// runners in its `## Test runners` section: the first backtick span of each list item (marker `-`, `*`, `+`, or `N.`), read
// outside code fences, the section running to the next heading of level 1 or 2. This re-implements `lib/verification.js`'s
// `testRunnersOf` with no module, as merge-guard requires none (ADR 0227).
//
// The check is one raw-text rule that reads no shell words. After a backslash-newline is joined, a line is denied when it holds
// a listed runner text, bounded before by the line's start, whitespace, `/`, a quote, a backtick, or a shell operator character
// and, where the text ends in a word character, bounded after by a non-word character, and holds no `scope.js` (any letter
// case). Whitespace inside a runner text matches any run of whitespace. Anything that cannot be read allows the call: bad hook
// JSON, a `cwd` and a line naming no run tree, an absent or unreadable `verification.md`, a file with no `## Test runners`
// section, and a section with no runner.
//
// Limits: a line holding `scope.js` anywhere is exempt whole, so a runner chained after a `scope.js` call on one line passes.
// A runner text built at run time (`R=node; $R tests/x`) slips past, and so does a runner spelt other than the listed text
// (`node ./tests/a.test.js`, or an absolute path to the runner). A line that only mentions a runner (`grep -rn "dotnet test"`,
// a heredoc body) is denied, as merge-guard denies a line that mentions a verb, except in a progress-log append of merge-guard's
// exact shape (ADR 0300), which passes whole. That shape holds no backslash in the path, so a native Windows `C:\…`
// progress-log path is judged line by line, as merge-guard's exemption does. The denial names the rewrites that pass.
//
// simplicity: a deterministic guardrail against the model's normal output, not a sandbox.

const fs = require('fs');
const path = require('path');

const DENY =
  'superdev: a test run inside a run tree goes through `scope.js test path <file>... -- <command>`, which records the run ' +
  '(`node "${CLAUDE_PLUGIN_ROOT}/scripts/scope.js" test path tests/a.test.js -- node tests/a.test.js`); a line holding a test runner ' +
  "listed in `docs/agents/verification.md`'s `## Test runners` and no `scope.js` is denied. A line that only mentions a runner " +
  'passes in these forms: search with the Grep tool, read with the Read tool, write a commit message with the Write tool to a path ' +
  'outside the run tree (the session scratchpad, or `mktemp`) and commit it with `git commit -F <that path>`, or ' +
  "append to a progress log through `cat >> \"<path>/.superdev/scopes/<slug>/reports/<id>/progress.md\" <<'SUPERDEV_TEXT_EOF'`, " +
  'the note, then a line `SUPERDEV_TEXT_EOF` (the whole command, nothing before or after it). A command that starts from a ' +
  'directory outside the run trees and names none passes too. A line that installs or probes a runner (`pip install pytest`, ' +
  '`pytest --version`) runs from a directory outside the run trees. (test-guard)';

const SEP = /[\s"'`;&|()<>=]/;
const TREE = /\.superdev\/scopes\/[^/\s"'`;&|()<>]+\/(?:scopetree|slicetrees\/[^/\s"'`;&|()<>]+)(?=[/\s"'`;&|()<>]|$)/g;
const CWD_TREE = /^(.*?\/\.superdev\/scopes\/[^/]+\/(?:scopetree|slicetrees\/[^/]+))(?:\/|$)/;

// A path as one spelling: backslashes as `/`, and on Windows an MSYS drive path as the Windows path (ADR 0150).
function spell(p) {
  const s = p.replace(/\\/g, '/');
  return process.platform === 'win32' ? s.replace(/^\/([a-zA-Z])(?=\/|$)/, (m, d) => d.toUpperCase() + ':') : s;
}

// The run tree a `cwd` lies in, or null.
function cwdTree(cwd) {
  const m = CWD_TREE.exec(spell(cwd));
  return m ? m[1] : null;
}

// The first run tree the text names, as a path resolved against `base`, or null.
function namedTree(text, base) {
  const s = text.replace(/\\/g, '/');
  TREE.lastIndex = 0;
  let m;
  while ((m = TREE.exec(s))) {
    let start = m.index;
    if (start > 0 && s[start - 1] !== '/') {
      if (!SEP.test(s[start - 1])) continue; // `x.superdev/…` is no such path
    } else {
      while (start > 0 && !SEP.test(s[start - 1])) start--;
    }
    return path.resolve(base, spell(s.slice(start, m.index) + m[0]));
  }
  return null;
}

// The first backtick span of each list item of the `## Test runners` section of `raw`: null where there is no such section.
function runnersOf(raw) {
  let open = null;
  let inSection = false;
  let found = false;
  const runners = [];
  for (const line of raw.replace(/\r\n?/g, '\n').split('\n')) {
    if (open) {
      if (/^ {0,3}(`+|~+)\s*$/.test(line) && line.trim()[0] === open[0] && line.trim().length >= open.length) open = null;
      continue;
    }
    const fence = /^ {0,3}(`{3,}|~{3,})(.*)$/.exec(line);
    if (fence && !(fence[1][0] === '`' && fence[2].includes('`'))) {
      open = fence[1];
      continue;
    }
    if (/^#{1,2}\s/.test(line)) {
      inSection = /^##\s+Test runners\s*$/.test(line);
      found = found || inSection;
      continue;
    }
    if (!inSection) continue;
    const item = /^\s*(?:[-*+]|\d+\.)\s+[^`]*`([^`]+)`/.exec(line);
    if (item) runners.push(item[1]);
  }
  return found ? runners : null;
}

function escapeRe(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// One pattern over the runner texts: each is whitespace-collapsed, bounded before, and bounded after where it ends in a word character.
function runnerPattern(runners) {
  const alts = runners
    .map((r) => r.trim())
    .filter(Boolean)
    .map((r) => r.split(/\s+/).map(escapeRe).join('\\s+') + (/\w$/.test(r) ? '(?![\\w-])' : ''));
  return alts.length ? new RegExp('(?<![^\\s/"\'`;&|()<>])(?:' + alts.join('|') + ')') : null;
}

// A progress-log append passes whole, the shape merge-guard exempts (ADR 0300): the entire command is the first line
// `cat >> "<path>" <<'SUPERDEV_TEXT_EOF'`, body lines, then a line exactly `SUPERDEV_TEXT_EOF`, and only empty lines after it. The
// path is double-quoted, holds a `.superdev/scopes/` segment, ends in `.md`, has no `..` segment, and holds no `"`, `$`, backtick,
// backslash, or line break. The quoted delimiter keeps the body literal and `cat` runs none of it, so a note naming a runner is
// written. Any other shape gets the line check. The body ends at the first line equal to the delimiter, split on LF alone.
const APPEND_OPEN = /^cat >> "((?:[^"$`\\\r\n]*\/)?\.superdev\/scopes\/[^"$`\\\r\n]*\.md)" <<'SUPERDEV_TEXT_EOF'$/;

function isLogAppend(cmd) {
  const lines = cmd.split('\n');
  const open = APPEND_OPEN.exec(lines[0]);
  if (!open || /(?:^|\/)\.\.(?:\/|$)/.test(open[1])) return false;
  const end = lines.indexOf('SUPERDEV_TEXT_EOF', 1);
  return end > 0 && lines.slice(end + 1).every((l) => l === '');
}

function decide(input) {
  try {
    const cmd = input && input.tool_input && input.tool_input.command;
    if (typeof cmd !== 'string' || !cmd || isLogAppend(cmd)) return { block: false };
    const cwd = typeof input.cwd === 'string' && input.cwd ? input.cwd : process.cwd();
    const text = cmd.replace(/\\\r?\n/g, ' ');
    const tree = cwdTree(cwd) || namedTree(text, path.resolve(spell(cwd)));
    if (!tree) return { block: false };
    const runners = runnersOf(fs.readFileSync(path.join(tree, 'docs', 'agents', 'verification.md'), 'utf8'));
    const pattern = runners && runnerPattern(runners);
    if (!pattern) return { block: false };
    for (const line of text.split(/\r?\n/)) {
      if (pattern.test(line) && !/scope\.js/i.test(line)) return { block: true, reason: DENY };
    }
  } catch {
    // unreadable configuration or a shape we do not know → never block
  }
  return { block: false };
}

function main() {
  let raw = '';
  process.stdin.setEncoding('utf8');
  process.stdin.on('data', (c) => (raw += c));
  process.stdin.on('end', () => {
    let input;
    try {
      input = JSON.parse(raw || '{}');
    } catch {
      process.exit(0); // not our shape → never block
    }
    const { block, reason } = decide(input);
    if (block) {
      process.stderr.write(reason + '\n');
      process.exit(2);
    }
    process.exit(0);
  });
}

if (require.main === module) {
  main();
}

module.exports = { decide };
