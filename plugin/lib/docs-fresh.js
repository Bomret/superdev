'use strict';

// docs-fresh.js: `docs fresh`, the read-only verdict on whether the inline doc pass the ledger's `**Docs:** inline@<sha>`
// record names still covers the scope branch tip (ADR 0301, INV-0050). It reads the record, git, and the run root's
// judged-current list `docs-current`, and writes nothing: no trace record, no digest, no run lock.

const fs = require('node:fs');
const path = require('node:path');
const { readLines, getHeader } = require('./ledger.js');
const { judgeFrom, RECORD_RE } = require('./covered-tip.js');
const { gitSpawn } = require('./git-spawn.js');
const { GIT_BOUND_MS } = require('./run-tree.js');
const { drivePath } = require('./drive-path.js');
const { printable, readBack } = require('./printable.js');

// The judged-current list's one non-path form: `none: <reason>`, the reason non-blank.
const NONE_RE = /^none:\s*(\S.*)$/;

// A list line that names a repository-relative path: no absolute, drive-letter, or MSYS drive path (ADR 0150), and no
// `..` segment.
function relativePath(line) {
  const p = drivePath(line);
  if (/^[/\\]/.test(p) || /^[a-zA-Z]:/.test(p)) return false;
  return !p.split(/[/\\]/).includes('..');
}

// The list as `{ none: <line> }`, `{ paths }`, or `{ reason }` naming why it cannot vouch. A CR anywhere, a NUL, an empty
// file, a blank line, `none:` beside another line or with no reason, and a path that is not repository-relative are
// invalid.
function readList(root) {
  let text;
  try {
    text = fs.readFileSync(path.join(root, 'docs-current'), 'utf8');
  } catch (e) {
    return { reason: e.code === 'ENOENT' ? 'no-list' : 'unreadable-list' };
  }
  if (!text || /[\r\0]/.test(text)) return { reason: 'invalid-list' };
  const lines = (text.endsWith('\n') ? text.slice(0, -1) : text).split('\n');
  if (lines.some((l) => !l.trim())) return { reason: 'invalid-list' };
  if (lines.some((l) => l.startsWith('none:'))) {
    return lines.length === 1 && NONE_RE.test(lines[0]) ? { none: lines[0] } : { reason: 'invalid-list' };
  }
  return lines.every(relativePath) ? { paths: lines } : { reason: 'invalid-list' };
}

// The listed paths that are no file at `tip`, read in one bounded `cat-file --batch-check`; null where git cannot say
// (INV-0009).
function absentAtTip(cwd, tip, paths) {
  const r = gitSpawn(['cat-file', '--batch-check=%(objecttype)'], cwd, {
    timeout: GIT_BOUND_MS, stdio: ['pipe', 'pipe', 'ignore'], input: paths.map((p) => `${tip}:${p}\n`).join(''),
  });
  if (r.error || r.signal || r.status !== 0) return null;
  const types = (r.stdout || '').split('\n');
  return paths.filter((_, i) => types[i] !== 'blob');
}

function verdict(cwd, root, branch, base) {
  const raw = getHeader(readLines(root), 'Docs');
  if (raw === null) return ['stale no-record'];
  if (!raw.startsWith('inline@')) return ['stale not-inline'];
  const recorded = raw.slice('inline@'.length);
  if (!RECORD_RE.test(recorded)) return ['stale unreadable-record'];
  const v = judgeFrom(cwd, recorded, { branch }, base);
  if (!v.covered) return [`stale ${v.reason}`, ...v.commits.map(printable)];
  const list = readList(root);
  if (list.reason) return [`stale ${list.reason}`];
  if (list.none) return ['fresh', printable(list.none)];
  // The tip the coverage walk judged, so coverage and path presence are read at one commit.
  const absent = absentAtTip(cwd, v.tip, list.paths);
  if (!absent) return ['stale git-failed'];
  if (absent.length) return ['stale missing-path', ...absent];
  return ['fresh', ...list.paths];
}

// `docs fresh`: prints the verdict line, then the lines a caller reads with it: after `fresh`, the list's paths or its
// `none:` line; after `stale commits`, each commit that broke coverage; after `stale missing-path`, each absent path.
function verbDocsFresh(cwd, root, branch, base) {
  // The commit subjects and the `none:` line pass `printable` where `verdict` builds them. A caller reads the listed paths
  // back, so each line prints through `readBack` (INV-0216).
  console.log(verdict(cwd, root, branch, base).map(readBack).join('\n'));
}

module.exports = { verbDocsFresh };
