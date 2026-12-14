'use strict';

// trace-record.js: shared helper of the suites that read or write a run's `trace.jsonl` (`plugin/lib/trace-log.js`). It is no
// suite. `runRecord(values, extra)` builds a `run` record from its values in the order run, outcome, sha, state, files, ms,
// command, dir, hash, then `since=<ref>` and `tail=<path>` marks; `files` is an array, a comma list, or `-` for none, and a
// value left out is absent from the record. `positional(record)` renders a record as one space-separated string without its
// timestamp: slice, kind, then the kind's values (a `run` record without its `ms` and `id`), each with a space, a backslash,
// and a control character escaped, the files comma-joined with `%`, `,`, and a leading `-` percent-encoded. `writeTrace(root,
// records)` writes `<root>/trace.jsonl`, each record given a timestamp and slice `scope` where it names none.

const fs = require('node:fs');
const path = require('node:path');

const esc = (v) => (v === undefined || v === null || v === '' ? '-' : String(v).replace(/[\\\x00-\x20\x7f\u0085\u2028\u2029]/g, (c) => {
  if (c === '\\') return '\\\\';
  if (c === ' ') return '\\x20';
  if (c === '\n') return '\\n';
  if (c === '\r') return '\\r';
  if (c === '\t') return '\\t';
  return '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0');
}));
const joinFiles = (files) => (Array.isArray(files) && files.length ? files.map((p) => p.replace(/%|,|^-/g, (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase())).join(',') : '-');
const splitFiles = (v) => (Array.isArray(v) ? v : v === undefined || v === '-' ? [] : v.split(','));

function runRecord(values, extra = {}) {
  const [run, outcome, sha, state, files, ms, command, dir, hash, ...marks] = values;
  const r = { kind: 'run', run, outcome, sha, state, files: splitFiles(files) };
  if (ms !== undefined) r.ms = Number(ms);
  if (command !== undefined) r.command = command;
  if (dir !== undefined) r.dir = dir;
  if (hash !== undefined) r.hash = hash;
  for (const m of marks) {
    const at = m.indexOf('=');
    r[m.slice(0, at)] = m.slice(at + 1);
  }
  return { ...r, ...extra };
}

function positional(r) {
  const head = [r.slice, r.kind];
  if (r.kind === 'run') {
    return [...head, r.run, r.outcome, r.sha, r.state].map(esc).concat(joinFiles(r.files), [r.command, r.dir, r.hash].map(esc),
      ...(r.since !== undefined ? [`since=${esc(r.since)}`] : []), ...(r.tail !== undefined ? [`tail=${esc(r.tail)}`] : [])).join(' ');
  }
  if (r.kind === 'start') return [...head, r.id, r.run, r.pid, r.boot, ...(r.procStart !== undefined ? [r.procStart] : [])].map(esc).join(' ');
  if (r.kind === 'step') return [...head, r.op, ...(r.name !== undefined ? [r.name] : [])].map(esc).join(' ');
  return head.map(esc).join(' ');
}

function writeTrace(root, records) {
  fs.mkdirSync(root, { recursive: true });
  const text = records.map((r, i) => JSON.stringify({ ts: new Date(Date.UTC(2026, 0, 1, 0, 0, i)).toISOString(), slice: 'scope', ...r }) + '\n').join('');
  fs.writeFileSync(path.join(root, 'trace.jsonl'), text);
  return text;
}

module.exports = { runRecord, positional, writeTrace };
