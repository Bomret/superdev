'use strict';

// conduct-status.js: the lines `conduct status` prints, one block per participant of a conduct record (ADR 0316). Strictly read-only
// on every participant (INV-0220): it opens files for reading only, writes no trace record, refreshes no lock, and runs no `checkRun`.

const fs = require('fs');
const path = require('path');
const { readTrace, TRACE_FILE } = require('./trace-log.js');
const { readLedgerHeader, splitLines, tableRowIndexes, splitRow } = require('./ledger.js');
const { runStarts } = require('./run-starts.js');
const { printable, visible } = require('./printable.js');
const { mainWorkTree } = require('./main-work-tree.js');
const { steerFile, parseEntries, takenOf } = require('./steering.js');
const { nowLine } = require('./now-line.js');

const TAIL_LINES = 20;
const read = (file) => { try { return fs.readFileSync(file, 'utf8'); } catch { return null; } };

// "5 minutes ago" style age of an ISO timestamp, in the largest whole unit.
function age(iso, now) {
  const s = Math.max(0, Math.floor((now - Date.parse(iso)) / 1000));
  if (Number.isNaN(s)) return 'unknown age';
  for (const [unit, size] of [['days', 86400], ['hours', 3600], ['minutes', 60]]) if (s >= size) return `${Math.floor(s / size)} ${unit} ago`;
  return `${s} seconds ago`;
}

// The last line of the most recently modified `reports/*/progress.md`: { slice, line } or null.
function lastProgress(runRoot) {
  let best = null;
  let ids = [];
  try { ids = fs.readdirSync(path.join(runRoot, 'reports')); } catch { return null; }
  for (const id of ids) {
    const file = path.join(runRoot, 'reports', id, 'progress.md');
    let mtime;
    try { mtime = fs.statSync(file).mtimeMs; } catch { continue; }
    if (!best || mtime > best.mtime) best = { id, file, mtime };
  }
  if (!best) return null;
  const lines = (read(best.file) || '').split('\n').filter((l) => l.trim() !== '');
  return { slice: best.id, line: lines.length ? lines[lines.length - 1] : '' };
}

// The lines for one participant: `<name> <state or field> …`. A name, path, or command passes `visible` where its
// line is built, and every line passes `printable` at the end, for the free text it quotes.
function participantLines(component, fields, slug, now) {
  const name = visible(component);
  const out = [`component ${name}`, `${name} path ${visible(fields.path)}`];
  const present = fs.existsSync(fields.path);
  // The run root sits under the main working tree, as `scope.js root` resolves it (ADR 0080); a plain directory is its own.
  const root = path.join((present && mainWorkTree(fields.path)) || fields.path, '.superdev', 'scopes', slug);
  const ledger = present ? read(path.join(root, 'ledger.md')) : null;
  if (!present) out.push(`${name} checkout missing`);
  else if (ledger === null) out.push(`${name} no run yet`);
  if (ledger === null) return out;

  out.push(`${name} stage ${readLedgerHeader(ledger, 'Stage') || 'unknown'}`);
  const rows = splitLines(ledger);
  for (const i of tableRowIndexes(rows)) {
    const cells = splitRow(rows[i]);
    out.push(`${name} slice ${visible(cells[0])} ${cells[5]}`);
  }
  const traceText = read(path.join(root, TRACE_FILE));
  const events = traceText === null ? [] : readTrace(traceText);
  const running = runStarts(events).filter((s) => s.state === 'running');
  if (!running.length) out.push(`${name} open test run none`);
  for (const s of running) out.push(`${name} open test run ${visible(s.id)} ${s.kind} slice ${visible(s.slice)} since ${s.at}`);

  const failed = events.filter((e) => e.kind === 'run' && e.outcome === 'fail').pop();
  if (!failed) out.push(`${name} last failing run none`);
  else {
    out.push(`${name} last failing run ${failed.ts} slice ${visible(failed.slice)} command ${typeof failed.command === 'string' && failed.command ? visible(failed.command) : '-'}`);
    const rel = failed.tail;
    const tail = typeof rel === 'string' && /^tails\/[\w.-]+\.log$/.test(rel) ? read(path.join(root, rel)) : null;
    if (tail === null) out.push(`${name} tail missing`);
    else for (const l of tail.split('\n').filter((x) => x !== '').slice(-TAIL_LINES)) out.push(`${name} tail ${l}`);
  }

  const progress = lastProgress(root);
  if (!progress) out.push(`${name} no progress log`);
  else out.push(`${name} progress slice ${visible(progress.slice)}: ${progress.line}`);

  const last = events[events.length - 1];
  out.push(last ? `${name} last trace event ${last.ts} (${age(last.ts, now)})` : `${name} no trace events`);
  return out;
}

// The participant's Steering entries as `<name> steering <n> pending since <time> hint <target> "<text>"` or
// `<name> steering <n> taken by <who> at <time> hint <target> "<text>"`, in entry order; archived entries sit elsewhere and are not read.
function steeringLines(component, file) {
  const name = visible(component);
  const text = read(file);
  if (text === null) return [`${name} steering none`];
  const entries = parseEntries(text);
  if (entries === null) return [`${name} steering unreadable`];
  if (!entries.length) return [`${name} steering none`];
  return entries.map((e) => {
    const marker = takenOf(file, e.n);
    const state = marker === null ? `pending since ${e.at}` : `taken by ${visible(marker.replace(/ (\S+)$/, ' at $1'))}`;
    if (e.kind === 'stop') return `${name} steering ${e.n} ${marker === null ? `in force since ${e.at}` : state} stop`;
    return `${name} steering ${e.n} ${state} ${e.kind} ${visible(e.target)} ${JSON.stringify(printable(e.text))}`;
  });
}

// All participants of `rec` in record order, one block each, then its Now line where the record holds a session id (ADR 0318), then its
// steering entries from `steering.dir`, the conduct directory.
function statusLines(rec, slug, steering) {
  const now = Date.now();
  const out = [];
  for (const [name, fields] of rec.components) {
    const nowText = nowLine(name, fields, now, age);
    out.push(...participantLines(name, fields, slug, now), ...(nowText === null ? [] : [nowText]), ...steeringLines(name, steerFile(steering.dir, steering.label, name)));
  }
  return out.map(printable);
}

module.exports = { statusLines };
