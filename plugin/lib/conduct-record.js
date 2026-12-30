'use strict';

// conduct-record.js: the `conduct` verb of scope.js, the conduct record (ADR 0303) written under a lock, and the verdict on one headless session's end.

const fs = require('fs');
const path = require('path');
const { fail, readPresent } = require('./refusal.js');
const { takeOption } = require('./options.js');
const { drivePath } = require('./drive-path.js');
const { localRead, refuseKilled } = require('./git-spawn.js');
const { mainWorkTree } = require('./main-work-tree.js');
const { withRunLock } = require('./run-digest.js');
const { writeFileAtomic } = require('./atomic-write.js');
const { CHANGE_TYPES, SLUG_RE, STAGES } = require('./ledger.js');
const { statusLines } = require('./conduct-status.js');
const { AGENT_RE, steerDir, steerFile, appendHint, appendStop, archiveParticipant, archiveAll } = require('./steering.js');
const { SESSION_ID_RE: UUID_RE, findTranscript } = require('./session-transcript.js');
const { agentSessions } = require('./agent-sessions.js');
const { MAX_DEADLINE_S, deadlineSeconds } = require('./child-run.js');
const { printable, visible } = require('./printable.js');

// The record is `<main working tree>/.superdev/conduct/<type>-<slug>.md`: a `# Conduct record: <type>/<slug>` heading, the
// record-wide `mode: <mode>` and `deadline: <seconds>` lines, one `## component: <component>` section per participant, and one
// `## gate: <key>` section per gate, each holding `<field>: <value>` lines (an empty field has no line). Only this module reads and
// writes it. The deadline is the Child deadline (ADR 0336), kept as text like the mode: only `get` judges it, so a malformed one
// blocks no other subverb, a steering stop included. A record written before it existed has no `deadline` line.
const MODES = ['auto', 'acceptEdits', 'default'];
const COMMANDS = ['implement', 'review', 'document', 'submit-pr', 'ship', 'verify-ship', 'wrap-up'];
const LAST_ENDS = ['completed', 'relayed', 'ship-question', 'waiting', 'stopped', 'limited', 'failed'];
// The form of a released version, owned here: the gate's `version-before` and `version` hold it.
const VERSION_RE = /^[0-9A-Za-z][0-9A-Za-z.+_-]{0,63}$/;
const GATE_KEY_RE = /^[#0-9A-Za-z][0-9A-Za-z._#-]{0,63}$/;
const ISO_UTC_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/;
const ONE_LINE_RE = /^[^\r\n]+$/;

// field -> its check, returning the stored value or null where the value is outside the form.
const COMPONENT_FIELDS = {
  command: (v) => (COMMANDS.includes(v) ? v : null),
  session: (v) => (UUID_RE.test(v) ? v.toLowerCase() : null),
  question: (v) => (ONE_LINE_RE.test(v) ? v : null),
  'last-end': (v) => (LAST_ENDS.includes(v) ? v : null),
  // The id of the participant's session that runs now (ADR 0318); `session` keeps the resumable id of the last end.
  live: (v) => (UUID_RE.test(v) ? v.toLowerCase() : null),
};
const GATE_FIELDS = {
  'version-before': (v) => (VERSION_RE.test(v) ? v : null),
  version: (v) => (VERSION_RE.test(v) ? v : null),
  'wait-start': (v) => (ISO_UTC_RE.test(v) && !Number.isNaN(Date.parse(v)) ? v : null),
};
const COMPONENT_ORDER = ['path', 'command', 'session', 'question', 'last-end', 'live'];
const GATE_ORDER = ['version-before', 'version', 'wait-start'];

// The longest file name the common file systems take, in bytes.
const MAX_NAME = 255;
// The longest name derived from a component's base64url name is its steering file's taken marker, `<name>.log.taken.<n>`, with the
// entry number `<n>` taken as at most ten digits (one entry per hint, so no run reaches more).
const DERIVED_SUFFIX = '.log.taken.'.length + 10;

// references/issue-tracker-jira.md `The name rule`, one line without surrounding space, and short enough that the component's
// base64url name, with the longest suffix the steering file's taken markers add (DERIVED_SUFFIX), fits MAX_NAME: so neither the
// steering file, its markers, nor the session directory named for it can exceed the file-name limit.
function checkComponent(c) {
  if (!c || !ONE_LINE_RE.test(c) || c !== c.trim() || /[,()]| — /.test(c)) {
    fail(`conduct: component "${c}" is not a valid component name (a line with no ",", "(", ")" or " — ")`);
  }
  const name = Buffer.from(c).toString('base64url').length + DERIVED_SUFFIX;
  if (name > MAX_NAME) fail(`conduct: the component "${c}" is too long: its longest derived file name takes ${name} bytes, over ${MAX_NAME}`);
}

function parseLabel(label) {
  const m = /^([^/]+)\/([^/]+)$/.exec(label || '');
  if (!m || !CHANGE_TYPES.includes(m[1]) || !SLUG_RE.test(m[2])) fail(`conduct needs a <type>/<slug> Scope name, got "${label || ''}"`);
  return { label, file: `${m[1]}-${m[2]}.md` };
}

function conductDir(cwd) {
  const mwt = mainWorkTree(cwd);
  if (mwt === null) fail(`conduct: not inside a git repository (cwd: ${cwd})`);
  return path.join(mwt, '.superdev', 'conduct');
}

function parseRecord(text, file) {
  const rec = { mode: '', components: new Map(), gates: new Map() };
  let section = null;
  for (const line of text.split('\n')) {
    let m;
    if (line === '' || line.startsWith('# ')) continue;
    if ((m = /^## (component|gate): (.+)$/.exec(line))) {
      const map = m[1] === 'component' ? rec.components : rec.gates;
      section = map.get(m[2]) || map.set(m[2], {}).get(m[2]);
    } else if ((m = /^([a-z-]+): (.+)$/.exec(line))) {
      (section || rec)[m[1]] = m[2];
    } else {
      fail(`conduct: ${file} holds a line this module does not write: ${line}`);
    }
  }
  return rec;
}

function serialize(label, rec) {
  const out = [`# Conduct record: ${label}`, '', `mode: ${rec.mode}`];
  if (rec.deadline) out.push(`deadline: ${rec.deadline}`);
  const sections = [['component', rec.components, COMPONENT_ORDER], ['gate', rec.gates, GATE_ORDER]];
  for (const [kind, map, order] of sections) {
    for (const [name, fields] of map) {
      out.push('', `## ${kind}: ${name}`);
      for (const f of order) if (fields[f]) out.push(`${f}: ${fields[f]}`);
    }
  }
  return out.join('\n') + '\n';
}

// The record's path in the resolved conduct directory and its parsed content; an absent record refuses.
function load(dir, label) {
  const { file } = parseLabel(label);
  const target = path.join(dir, file);
  const text = readPresent(target, 'utf8');
  if (text === null) fail(`conduct: no conduct record for ${label}`);
  return { target, rec: parseRecord(text, target) };
}

// Reads the record, applies `change` to it under the lock, and writes it back whole.
function update(cwd, label, change) {
  parseLabel(label);
  const dir = conductDir(cwd);
  return withRunLock(dir, () => {
    const { target, rec } = load(dir, label);
    const result = change(rec);
    writeFileAtomic(target, serialize(label, rec));
    return result;
  });
}

function readRecord(cwd, label) {
  parseLabel(label);
  return load(conductDir(cwd), label).rec;
}

function noExtra(verb, args) {
  if (args.length) fail(`conduct ${verb}: unrecognized argument "${args[0]}"`);
}

function need(verb, flag, value) {
  if (value === undefined) fail(`conduct ${verb} needs ${flag} <value>`);
  return value;
}

function init(cwd, args) {
  const mode = need('init', '--mode', takeOption(args, '--mode', 'conduct init: '));
  const rawDeadline = takeOption(args, '--deadline', 'conduct init: ');
  const label = args.shift();
  noExtra('init', args);
  const { file } = parseLabel(label);
  if (!MODES.includes(mode)) fail(`conduct init: --mode "${mode}" is none of ${MODES.join('|')}`);
  const deadline = String(deadlineSeconds(rawDeadline, 'conduct init'));
  const dir = conductDir(cwd);
  const ignored = localRead(['check-ignore', '-q', '--', '.superdev/conduct/x'], path.dirname(path.dirname(dir)));
  refuseKilled('check-ignore', ignored);
  if (ignored.status !== 0) fail('conduct init: .superdev/ is not git-ignored in this checkout; add ".superdev/" to .gitignore first');
  fs.mkdirSync(dir, { recursive: true });
  withRunLock(dir, () => {
    const target = path.join(dir, file);
    if (fs.existsSync(target)) fail(`conduct init: a conduct record for ${label} exists`);
    writeFileAtomic(target, serialize(label, { mode, deadline, components: new Map(), gates: new Map() }));
  });
}

// The directory a recorded or offered path belongs to: its repository's main working tree, else the path itself, as one spelling (ADR 0150).
// The native realpath returns the filesystem's own letter case, so a case-insensitive filesystem yields one spelling per directory.
function repositoryOf(p) {
  const abs = path.resolve(drivePath(p));
  const tree = mainWorkTree(abs) || abs;
  try { return fs.realpathSync.native(tree); } catch { return path.resolve(tree); }
}

function add(cwd, args) {
  const component = need('add', '--component', takeOption(args, '--component', 'conduct add: '));
  const given = need('add', '--path', takeOption(args, '--path', 'conduct add: '));
  const label = args.shift();
  noExtra('add', args);
  checkComponent(component);
  const p = drivePath(given);
  if (!path.isAbsolute(p) || !ONE_LINE_RE.test(p)) fail(`conduct add: --path "${given}" is not an absolute path`);
  update(cwd, label, (rec) => {
    if (rec.components.has(component)) fail(`conduct add: component "${component}" is already recorded`);
    const repo = repositoryOf(p);
    for (const [name, fields] of rec.components) {
      if (repositoryOf(fields.path) === repo) fail(`conduct add: --path "${given}" is the same repository as component "${name}"`);
    }
    rec.components.set(component, { path: p });
  });
}

// The `--component <c>` or `--gate <key>` target of `set` and `clear`: the fields map and check table it uses, and its entry.
function target(verb, args) {
  const component = takeOption(args, '--component', `conduct ${verb}: `);
  const gate = takeOption(args, '--gate', `conduct ${verb}: `);
  if ((component === undefined) === (gate === undefined)) fail(`conduct ${verb} needs exactly one of --component <c> or --gate <key>`);
  if (gate !== undefined && !GATE_KEY_RE.test(gate)) fail(`conduct ${verb}: --gate "${gate}" is not a gate key`);
  return component !== undefined ? { kind: 'component', name: component, checks: COMPONENT_FIELDS } : { kind: 'gate', name: gate, checks: GATE_FIELDS };
}

function entryOf(rec, t, create) {
  const map = t.kind === 'component' ? rec.components : rec.gates;
  if (!map.has(t.name)) {
    if (t.kind === 'component' || !create) fail(`conduct: no ${t.kind} "${t.name}" in the record`);
    map.set(t.name, {});
  }
  return map.get(t.name);
}

// `set <L> deadline <seconds>` and `set <L> mode <mode>`, with neither `--component` nor `--gate`, are the record-wide forms: the
// first records a valid deadline, a record written before the deadline existed included; the second records a mode of `MODES`.
function set(cwd, args, stdin) {
  if (!args.includes('--component') && !args.includes('--gate') && (args[1] === 'deadline' || args[1] === 'mode')) {
    const [label, field, value, ...extra] = args;
    noExtra('set', extra);
    if (field === 'deadline') {
      const deadline = String(deadlineSeconds(value, 'conduct set'));
      update(cwd, label, (rec) => { rec.deadline = deadline; });
    } else {
      if (!MODES.includes(value)) fail(`conduct set: mode "${value === undefined ? '' : value}" is none of ${MODES.join('|')}`);
      update(cwd, label, (rec) => { rec.mode = value; });
    }
    return;
  }
  const t = target('set', args);
  const [label, field, value, ...extra] = args;
  noExtra('set', extra);
  const check = t.checks[field];
  if (!check) fail(`conduct set: "${field}" is no ${t.kind} field (${Object.keys(t.checks).join('|')})`);
  if (value === undefined) fail(`conduct set: ${field} needs a value`);
  let raw = value;
  if (field === 'question') {
    if (value !== '-') fail('conduct set: question is read from stdin only; pass "-"');
    raw = stdin.replace(/\r?\n$/, '');
  }
  const stored = check(raw);
  if (stored === null) fail(`conduct set: "${field}" value is outside its form`);
  update(cwd, label, (rec) => { entryOf(rec, t, true)[field] = stored; });
}

function clear(cwd, args) {
  const t = target('clear', args);
  const [label, field, ...extra] = args;
  noExtra('clear', extra);
  if (!t.checks[field]) fail(`conduct clear: "${field}" is no ${t.kind} field (${Object.keys(t.checks).join('|')})`);
  update(cwd, label, (rec) => { delete entryOf(rec, t, false)[field]; });
}

function get(cwd, args) {
  const component = takeOption(args, '--component', 'conduct get: ');
  const [label, ...extra] = args;
  noExtra('get', extra);
  const rec = readRecord(cwd, label);
  if (component !== undefined && !rec.components.has(component)) fail(`conduct: no component "${component}" in the record`);
  const lines = [];
  if (component === undefined && rec.mode) {
    if (!MODES.includes(rec.mode)) {
      fail(`conduct get: the recorded mode "${rec.mode}" is none of ${MODES.join('|')}; record one with scope.js conduct set ${label} mode <mode>`);
    }
    lines.push(`mode ${rec.mode}`);
  }
  if (component === undefined) {
    if (rec.deadline === undefined) lines.push('deadline -');
    else {
      try { deadlineSeconds(rec.deadline, 'conduct get'); } catch (e) {
        if (!e.isRefusal) throw e;
        fail(`conduct get: the recorded deadline "${rec.deadline}" is no whole number of seconds from 1 to ${MAX_DEADLINE_S}; record one with scope.js conduct set ${label} deadline <seconds>`);
      }
      lines.push(`deadline ${rec.deadline}`);
    }
  }
  for (const [name, fields] of rec.components) {
    if (component !== undefined && name !== component) continue;
    for (const f of COMPONENT_ORDER) if (fields[f]) lines.push(`${name} ${f} ${fields[f]}`);
  }
  if (component === undefined) {
    for (const [key, fields] of rec.gates) for (const f of GATE_ORDER) if (fields[f]) lines.push(`gate ${key} ${f} ${fields[f]}`);
  }
  if (lines.length) console.log(lines.join('\n'));
}

// One block per participant, in record order. Reads the record without its lock and writes nothing (INV-0220).
function status(cwd, args) {
  const [label, ...extra] = args;
  noExtra('status', extra);
  const rec = readRecord(cwd, label);
  const lines = statusLines(rec, label.split('/')[1], { dir: conductDir(cwd), label });
  if (lines.length) console.log(lines.join('\n'));
}

// `steer <L> --component <c> hint [--agent <type>|controller]` appends one Steering entry, the hint read from stdin; `stop` appends a
// stop entry and reads no stdin; `archive` moves the participant's entries and taken markers aside. Each prints nothing but `archive`,
// which prints the steering file's absolute path.
function steer(cwd, args, stdin) {
  const component = need('steer', '--component', takeOption(args, '--component', 'conduct steer: '));
  const agent = takeOption(args, '--agent', 'conduct steer: ');
  const [label, action, ...extra] = args;
  noExtra('steer', extra);
  if (action !== 'hint' && action !== 'stop' && action !== 'archive') fail(`conduct steer: "${action || ''}" is none of hint|stop|archive`);
  if (agent !== undefined && action !== 'hint') fail('conduct steer: --agent belongs to hint');
  if (agent !== undefined && agent !== 'controller' && !AGENT_RE.test(agent)) {
    fail(`conduct steer: --agent "${agent}" is neither controller nor the name of one of superdev's agents`);
  }
  const text = stdin.replace(/\r?\n$/, '');
  if (action === 'hint' && text.trim() === '') fail('conduct steer: hint needs its text on stdin');
  parseLabel(label);
  const dir = conductDir(cwd);
  const file = steerFile(dir, label, component);
  withRunLock(dir, () => {
    if (!load(dir, label).rec.components.has(component)) fail(`conduct: no component "${component}" in the record`);
    if (action === 'hint') appendHint(file, agent === undefined ? '*' : agent, text);
    else if (action === 'stop') appendStop(file);
    else archiveParticipant(file);
  });
  if (action === 'archive') console.log(file);
}

// `alive <L> [--component <c>]… [--gone]`: `running <c>` or `gone <c>` for each participant whose `live` is set, the named ones alone
// where `--component` is given (ADR 0318). It judges under the record lock against the record as it stands then, so an end another
// conductor recorded meanwhile, which cleared `live`, is never judged. A gone verdict sets `last-end failed`, clears `live`, and sets
// `session` to that id only where its transcript exists. Nothing to judge, or unreadable input, writes nothing.
function alive(cwd, args, stdin) {
  const named = [];
  for (let i = args.indexOf('--component'); i >= 0; i = args.indexOf('--component')) {
    const v = args[i + 1];
    if (v === undefined || v === '' || v.startsWith('--')) fail('conduct alive: --component needs a value');
    named.push(v);
    args.splice(i, 2);
  }
  const gi = args.indexOf('--gone');
  const gone = gi >= 0;
  if (gone) args.splice(gi, 1);
  const [label, ...extra] = args;
  noExtra('alive', extra);
  if (gone && !named.length) fail('conduct alive: --gone needs at least one --component');
  parseLabel(label);
  const dir = conductDir(cwd);
  const lines = withRunLock(dir, () => {
    const { target, rec } = load(dir, label);
    for (const n of named) if (!rec.components.has(n)) fail(`conduct: no component "${n}" in the record`);
    const judged = [...rec.components].filter(([name, f]) => f.live && (!named.length || named.includes(name)));
    if (!judged.length) return [];
    const sessions = gone ? { ids: new Set() } : agentSessions(stdin);
    if (sessions.error) return [sessions.error];
    const out = [];
    for (const [name, f] of judged) {
      if (sessions.ids.has(f.live.toLowerCase())) { out.push(`running ${name}`); continue; }
      if (findTranscript(f.live) !== null) f.session = f.live.toLowerCase();
      f['last-end'] = 'failed';
      delete f.live;
      out.push(`gone ${name}`);
    }
    if (out.some((l) => l.startsWith('gone '))) writeFileAtomic(target, serialize(label, rec));
    return out;
  });
  if (lines.length) console.log(lines.join('\n'));
}

// The directory holding a record's session directories, beside the record (INV-0220).
const sessionRoot = (dir, label) => path.join(dir, label.replace('/', '-'));

// Creates the participant's session directory (its name the component encoded as steering.js encodes it, so no name leaves the
// record's directory or collides by case), clears out, exit, err, and question there, and prints its absolute path. Refuses, removing
// nothing, where the record holds a live session for the component or the path holds a single quote or a newline.
function sessionDir(cwd, args) {
  const component = takeOption(args, '--component', 'conduct dir: ');
  need('dir', '--component', component);
  const [label, ...extra] = args;
  noExtra('dir', extra);
  parseLabel(label);
  checkComponent(component);
  const dir = conductDir(cwd);
  const target = path.join(sessionRoot(dir, label), Buffer.from(component).toString('base64url'));
  if (/['\r\n]/.test(target)) fail(`conduct dir: the path ${JSON.stringify(target)} holds a single quote or a newline`);
  withRunLock(dir, () => {
    const { rec } = load(dir, label);
    const entry = rec.components.get(component);
    if (!entry) fail(`conduct: no component "${component}" in the record`);
    if (entry.live) fail(`conduct dir: the record holds a live session for "${component}" (${entry.live}); its files stay`);
    fs.mkdirSync(target, { recursive: true });
    for (const f of ['out', 'exit', 'err', 'question']) fs.rmSync(path.join(target, f), { force: true });
  });
  console.log(target);
}

// Removes the record, and archives every participant's steering entries and taken markers with it.
function remove(cwd, args) {
  const [label, ...extra] = args;
  noExtra('remove', extra);
  const { file } = parseLabel(label);
  const dir = conductDir(cwd);
  withRunLock(dir, () => {
    archiveAll(steerDir(dir, label));
    fs.rmSync(path.join(dir, file), { force: true });
    fs.rmSync(sessionRoot(dir, label), { recursive: true, force: true });
  });
}

// Refuses, naming each checkout and the remedy, when a checkout other than this one holds this label's record. `conduct elsewhere <label> <path>...`:
// each path is compared by its repository's main working tree, so this checkout and a repeat count once. A path whose record cannot be
// read, or that is no existing directory, is named on stderr and skipped; only a missing record file under an existing checkout is silent.
function elsewhere(cwd, args) {
  const label = args.shift();
  const { file } = parseLabel(label);
  if (!args.length) fail('conduct elsewhere needs at least one <path>');
  const own = repositoryOf(cwd);
  const seen = new Set([own]);
  const held = [];
  for (const given of args) {
    let isDir = false;
    try { isDir = fs.statSync(path.resolve(drivePath(given))).isDirectory(); } catch { /* reported below */ }
    if (!isDir) {
      process.stderr.write(`${visible(`superdev: conduct elsewhere: ${given} cannot be read (no existing directory); its conduct record for ${label} is unchecked`)}\n`);
      continue;
    }
    const repo = repositoryOf(given);
    if (seen.has(repo)) continue;
    seen.add(repo);
    try {
      fs.statSync(path.join(repo, '.superdev', 'conduct', file));
      held.push(repo);
    } catch (e) {
      if (e.code === 'ENOENT' || e.code === 'ENOTDIR') continue;
      process.stderr.write(`${visible(`superdev: conduct elsewhere: ${repo} cannot be read (${e.code || e.message}); its conduct record for ${label} is unchecked`)}\n`);
    }
  }
  if (held.length) {
    fail(`conduct: ${held.join(', ')} already holds a conduct record for ${label}; continue there, or run scope.js conduct remove ${label} there`);
  }
}

// The verdict line, then `session <id>` where the result carries one, for one `claude -p --output-format json` result. The order is
// fixed: a valid `conducted:` marker on the result's last line, whatever the error flag or exit status (a relayed, ship-question, or
// waiting marker needs the result's session id to count, since nothing else resumes it); then a usage limit
// (`limited`, then `reset <clause>` where the message has one); then the exit, error, and session reasons. An exit of 124 is the child
// deadline's (`scope.js child`, ADR 0336): `failed timed out`, ahead of every other failed reason. `--stderr <file>` adds the session's stderr
// as a limit source; a file that cannot be read reads as empty.
function classify(args, stdin) {
  const exit = takeOption(args, '--exit', 'conduct classify: ');
  const stderrFile = takeOption(args, '--stderr', 'conduct classify: ');
  noExtra('classify', args);
  if (exit === undefined || !/^-?\d+$/.test(exit)) fail('conduct classify needs --exit <code>');
  let stderrText = '';
  if (stderrFile !== undefined) { try { stderrText = fs.readFileSync(drivePath(stderrFile), 'utf8'); } catch { /* reads as empty */ } }
  let result = null;
  let verdict = null;
  const bad = (reason) => { verdict = verdict || `failed ${reason}`; };
  let parsed = false;
  if (stdin.trim()) {
    try { result = JSON.parse(stdin); parsed = true; } catch { /* malformed, judged below */ }
    if (parsed && (result === null || typeof result !== 'object' || Array.isArray(result))) { result = null; parsed = false; }
  }
  const session = result && typeof result.session_id === 'string' && /^\S+$/.test(result.session_id) ? result.session_id : null;
  const printSession = () => { if (session) console.log(`session ${session}`); };
  const marker = result ? markerVerdict(result.result) : 'failed no-marker';
  // A verdict that asks for a resume needs the session to resume; without one it reads on as failed no-session.
  const resumable = /^(relayed|ship-question|waiting)\b/.test(marker);
  // A marker's question and a limit's reset clause are an agent's words the operator reads (INV-0216).
  if (!marker.startsWith('failed') && (session || !resumable)) { console.log(printable(marker)); printSession(); return; }
  const limit = [result ? result.result : parsed ? '' : stdin, stderrText].map(limitClause).find((l) => l !== null);
  if (limit !== undefined) {
    console.log('limited');
    printSession();
    if (limit) console.log(`reset ${printable(limit)}`);
    return;
  }
  if (exit === '124') bad('timed out');
  if (!stdin.trim()) bad('empty');
  else if (!parsed) bad('malformed');
  if (exit !== '0') bad('exit');
  if (result && result.is_error === true) bad('error');
  if (result && result.subtype !== 'success') bad(result.subtype === 'error_max_turns' ? 'turn-limit' : 'subtype');
  if (result && !session) bad('no-session');
  if (!verdict) verdict = marker;
  console.log(printable(verdict));
  printSession();
}

// The `resets …` clause of the first line of `text` that opens with a Claude Code limit message ('' where the message has none), or null
// where no line opens with one. A limit phrase quoted mid-line, or inside a `conducted:` line, never opens a line.
function limitClause(text) {
  if (typeof text !== 'string') return null;
  for (const line of text.split('\n')) {
    const t = line.trim();
    if (!/^You['’]ve hit your (5-hour limit|session limit|weekly limit|org['’]s monthly spend limit)/.test(t)) continue;
    const m = /\bresets\b.*$/.exec(t);
    return m ? m[0].trim() : '';
  }
  return null;
}

function markerVerdict(text) {
  const last = (typeof text === 'string' ? text.split('\n') : []).map((l) => l.trim()).filter(Boolean).pop() || '';
  let m;
  if ((m = /^conducted: completed (\S+)$/.exec(last))) return STAGES.includes(m[1]) ? `completed ${m[1]}` : 'failed bad-stage';
  if ((m = /^conducted: question (.+)$/.exec(last))) return `relayed ${m[1]}`;
  if ((m = /^conducted: ship-question (.+)$/.exec(last))) return `ship-question ${m[1]}`;
  if (last === 'conducted: waiting') return 'waiting';
  if (last === 'conducted: stopped') return 'stopped';
  return 'failed no-marker';
}

// `usable`, or `refused <reason>`, for one `claude auth status --json` result (docs/known-issues.md). The expiry is read only for a
// claude.ai login with no API key in use: any other login reads usable whatever `loginExpiresAt` holds, and a null or absent one is no expiry.
function auth(args, stdin) {
  noExtra('auth', args);
  let status = null;
  try { status = JSON.parse(stdin); } catch { /* refused below */ }
  if (status === null || typeof status !== 'object' || Array.isArray(status)) return console.log('refused the login status is not JSON');
  if (status.loggedIn !== true) return console.log('refused not logged in');
  const expiry = status.loginExpiresAt;
  if (status.authMethod === 'claude.ai' && status.apiKeySource == null && expiry != null) {
    const at = typeof expiry === 'string' ? Date.parse(expiry) : NaN;
    if (Number.isNaN(at)) return console.log('refused the claude.ai login expiry is unreadable');
    if (at <= Date.now()) return console.log(`refused the claude.ai login expired at ${printable(expiry)}`);
  }
  console.log('usable');
}

const SUBS = { init, add, set, clear, get, status, steer, alive, dir: sessionDir, remove, elsewhere };

function verbConduct(cwd, args, stdin) {
  const argv = args.slice();
  const sub = argv.shift();
  if (sub === 'classify') return classify(argv, stdin || '');
  if (sub === 'auth') return auth(argv, stdin || '');
  if (!SUBS[sub]) fail(`unknown conduct subcommand "${sub || ''}" — use init|add|set|clear|get|status|steer|alive|dir|remove|elsewhere|classify|auth`);
  return SUBS[sub](cwd, argv, stdin || '');
}

module.exports = { verbConduct, VERSION_RE };
