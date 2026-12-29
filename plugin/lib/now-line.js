'use strict';

// now-line.js: the Now line `conduct status` prints for one participant, read from its session's transcript (ADR 0318, INV-0241).
// It opens files for reading only and writes nothing under the configuration directory (INV-0220). The transcript's entry format is
// internal to Claude Code (docs/known-issues.md); every field it reads is checked, and an entry it cannot read is skipped. A subagent
// meta file is read up to META_CAP bytes; a larger one reads as missing.

const fs = require('fs');
const path = require('path');
const { printable, visible } = require('./printable.js');
const { SESSION_ID_RE, findTranscript } = require('./session-transcript.js');

const CHUNK = 64 * 1024;
const CAP = 1024 * 1024;
const META_CAP = 4 * 1024;
const MAX_UNFINISHED = 16;
const LINE_MAX = 240;
const TARGET_MAX = 80;
const MAX_WORKERS = 4;
const STEP_RE = /^superdev:[a-z][a-z-]*-step$/;
const unprefixed = (t) => t.replace(/^superdev:/, '');
const TARGET_KEYS = ['command', 'file_path', 'pattern', 'url', 'description', 'subagent_type'];

// The first `n` code points of `s`; a code-point slice never splits a surrogate pair.
const cut = (s, n) => Array.from(s).slice(0, n).join('');

// The parsed entries of the last whole lines within CAP bytes of `file`, read backward in CHUNK pieces. Lines are cut on the
// newline byte before any decoding, so a line or a multi-byte character that spans a chunk boundary is read whole; a torn last
// line, and a first line the cap cut, are skipped, and so is a line that is no JSON object. Throws where the file cannot be read.
function readEntries(file) {
  const fd = fs.openSync(file, 'r');
  let buf;
  let whole;
  try {
    const size = fs.fstatSync(fd).size;
    const parts = [];
    let pos = size;
    while (pos > 0 && size - pos < CAP) {
      const len = Math.min(CHUNK, pos, CAP - (size - pos));
      pos -= len;
      const b = Buffer.alloc(len);
      let got = 0;
      while (got < len) {
        const n = fs.readSync(fd, b, got, len - got, pos + got);
        if (n === 0) break;
        got += n;
      }
      parts.unshift(b.subarray(0, got));
    }
    buf = Buffer.concat(parts);
    // The window starts on a line boundary where it starts the file, or where the byte before it is a newline.
    whole = pos === 0;
    if (!whole) {
      const before = Buffer.alloc(1);
      whole = fs.readSync(fd, before, 0, 1, pos - 1) === 1 && before[0] === 0x0a;
    }
  } finally {
    fs.closeSync(fd);
  }
  let start = 0;
  if (!whole) {
    const nl = buf.indexOf(0x0a);
    if (nl < 0) return [];
    start = nl + 1;
  }
  const end = buf.lastIndexOf(0x0a) + 1;
  if (end <= start) return [];
  const entries = [];
  for (const line of buf.subarray(start, end).toString('utf8').split('\n')) {
    if (!line) continue;
    try {
      const e = JSON.parse(line);
      if (e && typeof e === 'object' && !Array.isArray(e)) entries.push(e);
    } catch { /* a line that is no JSON is skipped */ }
  }
  return entries;
}

// The tool calls of one file's entries, each { id, tool, input, at, answered, actor }, paired by id with that file's results.
function callsOf(entries, actor) {
  const calls = [];
  const answered = new Set();
  for (const e of entries) {
    const content = e.message && Array.isArray(e.message.content) ? e.message.content : [];
    const at = typeof e.timestamp === 'string' ? Date.parse(e.timestamp) : NaN;
    for (const b of content) {
      if (!b || typeof b !== 'object') continue;
      if (b.type === 'tool_use' && typeof b.id === 'string' && typeof b.name === 'string' && !Number.isNaN(at)) {
        calls.push({ id: b.id, tool: b.name, input: b.input, at, iso: e.timestamp, actor });
      } else if (b.type === 'tool_result' && typeof b.tool_use_id === 'string') {
        answered.add(b.tool_use_id);
      }
    }
  }
  for (const c of calls) c.answered = answered.has(c.id);
  return calls;
}

// The text of `file` where it is at most `max` bytes; throws where it is larger or unreadable, so an oversized meta file reads as none.
function readCapped(file, max) {
  const fd = fs.openSync(file, 'r');
  try {
    const b = Buffer.alloc(max + 1);
    const n = fs.readSync(fd, b, 0, max + 1, 0);
    if (n > max) throw new Error('over the cap');
    return b.subarray(0, n).toString('utf8');
  } finally {
    fs.closeSync(fd);
  }
}

// The subagent transcripts to read: every unfinished one, the most recently modified MAX_UNFINISHED where more, and the most
// recently modified finished one; each as { file, actor }. A meta file that is missing or unreadable reads as unfinished, type `agent`.
function subagentFiles(dir) {
  let names = [];
  try { names = fs.readdirSync(dir); } catch { return []; }
  const unfinished = [];
  let finished = null;
  for (const n of names) {
    if (!/^agent-.+\.jsonl$/.test(n)) continue;
    const file = path.join(dir, n);
    let mtime;
    try { mtime = fs.statSync(file).mtimeMs; } catch { continue; }
    let meta = null;
    try { meta = JSON.parse(readCapped(file.replace(/\.jsonl$/, '.meta.json'), META_CAP)); } catch { /* no meta */ }
    const actor = meta && typeof meta.agentType === 'string' && meta.agentType ? meta.agentType : 'agent';
    const parent = meta && typeof meta.parentAgentId === 'string' ? meta.parentAgentId : null;
    const f = { file, actor, id: n.slice('agent-'.length, -'.jsonl'.length), parent, mtime, running: !(meta && meta.finished === true) };
    if (meta && meta.finished === true) { if (!finished || mtime > finished.mtime) finished = f; } else unfinished.push(f);
  }
  unfinished.sort((a, b) => b.mtime - a.mtime);
  return [...unfinished.slice(0, MAX_UNFINISHED), ...(finished ? [finished] : [])];
}

function target(input) {
  if (!input || typeof input !== 'object') return '';
  const key = TARGET_KEYS.find((k) => input[k] !== undefined && input[k] !== null);
  return key === undefined ? '' : cut(String(input[key]).replace(/[\r\n\t]+/g, ' '), TARGET_MAX);
}

// `<name> now: …` for a participant whose record holds `live` or `session`, else null. `age` renders an ISO time against `now`.
function nowLine(name, fields, now, age) {
  const id = fields.live || fields.session;
  if (!id) return null;
  const done = (text) => cut(`${visible(name)} now: ${printable(text)}`, LINE_MAX);
  if (!SESSION_ID_RE.test(id)) return done('unknown (record id is not a session id)');
  const main = findTranscript(id);
  if (main === null) return done('unknown (no transcript)');
  let calls;
  try { calls = callsOf(readEntries(main), 'controller'); } catch { return done('unknown (transcript unreadable)'); }
  // A nested subagent's transcript sits in the same subagents directory as its parent's (meta `parentAgentId`), so one read covers
  // a step agent and the workers beneath it.
  const steps = [];
  const workers = [];
  const files = subagentFiles(path.join(path.dirname(main), id.toLowerCase(), 'subagents'));
  // A step agent the controller's newest call postdates, with a meta still unfinished, was interrupted unless it or a running worker at any depth
  // beneath it wrote since: a running one writes after the call that dispatched it, or waits in a worker that does.
  const controllerAt = calls.reduce((m, c) => Math.max(m, c.at), 0);
  const byId = new Map(files.map((w) => [w.id, w]));
  const beneath = (w, id) => {
    for (let p = w.parent, hops = 0; p && hops < files.length; p = byId.has(p) ? byId.get(p).parent : null, hops += 1) if (p === id) return true;
    return false;
  };
  const written = (f) => f.mtime >= controllerAt || files.some((w) => w.running && w.mtime >= controllerAt && beneath(w, f.id));
  for (const f of files) if (f.running && STEP_RE.test(f.actor) && written(f)) steps.push(f);
  for (const { file, actor, parent, running } of files) {
    if (running && !STEP_RE.test(actor) && steps.length && parent === steps[0].id) workers.push(unprefixed(actor));
    try { calls.push(...callsOf(readEntries(file), actor)); } catch { /* an unreadable subagent file is skipped */ }
  }
  if (!calls.length) return done('unknown (no call in the last 1 MB)');
  const newest = calls.reduce((a, b) => (b.at > a.at ? b : a));
  const live = Boolean(fields.live);
  const state = !live ? 'ended' : newest.answered ? 'done' : 'running';
  // The running step agent heads the line, with the types of the workers still running beneath it.
  const uniq = [...new Set(workers)].sort().slice(0, MAX_WORKERS);
  const head = live && steps.length ? `[step ${unprefixed(steps[0].actor)}${uniq.length ? `; workers ${uniq.join(', ')}` : ''}] ` : '';
  let text = `${head}${newest.actor} ${newest.tool} "${target(newest.input)}" ${state} ${age(newest.iso, now)}`;
  const others = calls.filter((c) => c !== newest && !c.answered);
  if (live && others.length) {
    const oldest = others.reduce((a, b) => (b.at < a.at ? b : a));
    text += ` (+${others.length} running, oldest ${age(oldest.iso, now)} ${oldest.tool})`;
  }
  return done(text);
}

module.exports = { nowLine };
