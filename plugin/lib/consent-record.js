'use strict';

// consent-record.js: the two verbs that write the `consent` trace records `consent --root` reads (ADR 0334, ADR 0341, INV-0254, INV-0266). `consent
// pending` registers one ship question as pending for a run, bound to the session it is asked in. `consent record` takes the `consent` hook's input on
// stdin and records a typed `/superdev:ship`, a yes to the pending ship question on its card, a conducted run's typed yes label, or an attended run's
// typed yes label from the session the newest pending question names, only where the session's transcript, which Claude Code writes, shows the
// answer or the typed prompt. A recorded yes lists its transcript entry as used (consent-used.js), so no quote gives that message a second consent.
// It fails silent: every failure exits 0 and records nothing (INV-0009), so a failing hook fails closed at the merge.

const fs = require('fs');
const path = require('path');
const { usedPath, readUsed, isUsed, writeUsed } = require('./consent-used.js');
const { mainWorkTree } = require('./main-work-tree.js');
const { fail, readPresent } = require('./refusal.js');
const { takeOption } = require('./options.js');
const { readLines, getHeader } = require('./ledger.js');
const { appendTrace, readRunTrace } = require('./trace-log.js');
const { withRunLock } = require('./run-digest.js');
const { checkRun } = require('./run-check.js');
const { scanRunRoots } = require('./run-roots.js');
const { readLock } = require('./run-lock.js');
const { lastSubmit, withdrawnAt } = require('./consent.js');
const { SESSION_ID_RE, configDir } = require('./session-transcript.js');
const { drivePath } = require('./drive-path.js');

// How much of a transcript's end the verb reads: the answer or the command stands among its last entries.
const TAIL_BYTES = 1024 * 1024;
// How many of the transcript's last user entries the verb searches for the answer or the command.
const RECENT_ENTRIES = 30;

// The prompts a conducted run's resume sends; no yes label is one of them.
const CONDUCTED_PROMPTS = ['conducted: continue', 'conducted: resync'];

// `consent pending --root <run-root> --question-file <path> --yes <label> --session <uuid>`: writes one `pending` record naming the ship question's exact
// text (the file's text without its one trailing line break), its yes label, and the session it was asked in, lowercased. It grants nothing.
function verbConsentPending(root, args) {
  const file = takeOption(args, '--question-file', 'consent pending: ');
  const yes = takeOption(args, '--yes', 'consent pending: ');
  const session = takeOption(args, '--session', 'consent pending: ');
  if (file === undefined) fail('consent pending needs --question-file <path>');
  if (yes === undefined) fail('consent pending needs --yes <label>');
  if (session === undefined) fail('consent pending needs --session <uuid>, the session the ship question is asked in');
  if (args.length) fail(`consent pending: unrecognized argument "${args[0]}"`);
  if (!SESSION_ID_RE.test(session)) fail(`consent pending: --session "${session}" is no session id; a typed yes from that session could never count`);
  const text = readPresent(file, 'utf8');
  if (text === null) fail(`consent pending: --question-file "${file}" does not exist`);
  const question = text.replace(/\r?\n$/, '');
  if (question === '') fail('consent pending: the question file is empty');
  if (CONDUCTED_PROMPTS.includes(yes.trim())) fail(`consent pending: --yes "${yes}" is a conducted resume prompt, which is no yes`);
  appendTrace(root, { kind: 'consent', op: 'pending', question, yes, session: session.toLowerCase() });
}

// The pending record standing in `records`: the last `pending` after the last submit step, with no `record` after it but a quoted one, which answers
// no question, and no `withdraw`. A merge's marks and a `void` leave it standing. Null where there is none.
function activePending(records) {
  let pending = null;
  for (const r of records.slice(lastSubmit(records) + 1)) {
    if (r.kind !== 'consent' || r.source === 'quoted' || r.op === 'merging' || r.op === 'unmerged' || r.op === 'void') continue;
    pending = r.op === 'pending' && typeof r.question === 'string' && typeof r.yes === 'string' ? r : null;
  }
  return pending;
}

// Whether run `run` can still take an answer to a ship question: a shipped or closed run takes none, so its question holds no yes label.
const takesAnswer = (run) => !['shipped', 'closed'].includes(getHeader(run.lines, 'Stage'));

// The pending record of `run` that a yes can answer, or null.
const openPending = (run) => (takesAnswer(run) ? activePending(readRunTrace(run.root)) : null);

// Whether a question of `session` with the yes label `label` stood on `run` at the time `at`: a `pending` record written by then that no later
// pending, record of a card or typed consent, withdrawal, or submit step had ended, on a run that still takes an answer.
function questionStoodAt(run, session, label, at) {
  if (!takesAnswer(run)) return false;
  const time = Date.parse(at);
  let open = false;
  for (const r of readRunTrace(run.root)) {
    const ends = r.kind === 'consent' ? ['pending', 'record', 'withdraw'].includes(r.op) && r.source !== 'quoted' : r.kind === 'step' && r.op === 'set' && r.name === 'submit';
    if (open && ends) {
      if (time <= Date.parse(r.ts)) return true;
      open = false;
    }
    if (r.kind === 'consent' && r.op === 'pending' && r.session === session && typeof r.yes === 'string' && r.yes.trim() === label) open = time >= Date.parse(r.ts);
  }
  return open;
}

// The run roots of the repository `cwd` stands in, each as `{ root, slug, lines }` (its ledger lines). A run whose ledger cannot be read is left out.
function runsOf(cwd) {
  const { scopesDir, names } = scanRunRoots(cwd);
  const runs = [];
  for (const slug of names) {
    const root = path.join(scopesDir, slug);
    try {
      runs.push({ root, slug, lines: readLines(root) });
    } catch {
      // an unreadable run holds no consent
    }
  }
  return runs;
}

// The last `RECENT_ENTRIES` user entries of the transcript at `file`, parsed, newest last. An unreadable transcript yields none.
function recentUserEntries(file) {
  let fd;
  try {
    fd = fs.openSync(file, 'r');
    const size = fs.fstatSync(fd).size;
    const start = Math.max(0, size - TAIL_BYTES);
    const buf = Buffer.alloc(size - start);
    fs.readSync(fd, buf, 0, buf.length, start);
    const lines = buf.toString('utf8').split('\n');
    if (start > 0) lines.shift(); // a torn first line
    const out = [];
    for (const l of lines) {
      let o;
      try { o = JSON.parse(l); } catch { continue; }
      if (o && o.type === 'user' && o.message && o.message.role === 'user') out.push(o);
    }
    return out.slice(-RECENT_ENTRIES);
  } catch {
    return [];
  } finally {
    if (fd !== undefined) try { fs.closeSync(fd); } catch { /* nothing open */ }
  }
}

// The text of a typed user entry: a string content, or the text blocks of a list holding no tool result. Null for any other entry.
function promptText(entry) {
  const c = entry.message.content;
  if (typeof c === 'string') return c;
  if (!Array.isArray(c) || c.some((b) => !b || b.type !== 'text' || typeof b.text !== 'string')) return null;
  return c.map((b) => b.text).join('');
}

// The entry of the transcript that shows the answer `yes` to `question` as the tool result of `toolUseId`, written at or after `since` (the pending record's `ts`), or undefined.
// An entry with no readable timestamp shows no answer, so an old answer replayed under a re-registered question records nothing.
function transcriptShowsAnswer(file, toolUseId, question, yes, since) {
  if (typeof toolUseId !== 'string' || toolUseId === '') return undefined;
  return recentUserEntries(file).find((o) => {
    const c = o.message.content;
    const result = Array.isArray(c) ? c.find((b) => b && b.type === 'tool_result' && b.tool_use_id === toolUseId) : null;
    if (!result) return false;
    const at = Date.parse(o.timestamp);
    if (!(at >= Date.parse(since))) return false;
    const answers = o.toolUseResult && o.toolUseResult.answers;
    return Boolean(answers) && typeof answers === 'object' && Object.prototype.hasOwnProperty.call(answers, question) && typeof answers[question] === 'string' && answers[question].trim() === yes.trim();
  });
}

// The transcript's newest typed user entry where it is the operator's typed `prompt`, else undefined: an entry whose text is the prompt, or, for a slash command, Claude Code's
// own `<command-name>` and `<command-args>` rendering of it. A skill's slash command is followed at once by a second user entry with `isMeta: true`
// holding the skill body, which is no typed entry and is skipped. An earlier typed entry is never matched, so an old prompt cannot be replayed.
function transcriptShowsPrompt(file, prompt) {
  const m = /^(\/\S+)(?:\s+([\s\S]*))?$/.exec(prompt.trim());
  const newest = recentUserEntries(file).filter((o) => o.isMeta !== true).pop();
  const text = newest ? promptText(newest) : null;
  if (text === null) return undefined;
  if (text.trim() === prompt.trim()) return newest;
  if (!m) return undefined;
  const args = /<command-args>([\s\S]*?)<\/command-args>/.exec(text);
  return text.includes(`<command-name>${m[1]}</command-name>`) && (args ? args[1].trim() : '') === (m[2] || '').trim() ? newest : undefined;
}

// The newest typed user entry (no `isMeta`) whose text, trimmed, is `prompt` trimmed, written at or after `since` (the pending
// record's `ts`), or undefined. An entry written after it, such as a notification, leaves it standing; an entry with no readable timestamp shows nothing.
function transcriptShowsTypedSince(file, prompt, since) {
  return recentUserEntries(file).findLast((o) => {
    if (o.isMeta === true) return false;
    const text = promptText(o);
    return text !== null && text.trim() === prompt.trim() && Date.parse(o.timestamp) >= Date.parse(since);
  });
}

// The session's own transcript path, or null: `<config dir>/projects/<project slug>/<session id>.jsonl`, the slug being the cwd, or an ancestor of it,
// with every character outside `[A-Za-z0-9]` written as `-`. A hook input names the path, so a file anywhere else, or one named for another session,
// is no transcript Claude Code wrote. A path long enough that Claude Code shortens its slug matches no plain slug and records nothing (fails closed).
function ownTranscript(input, cwd) {
  const id = input.session_id;
  if (typeof id !== 'string' || !SESSION_ID_RE.test(id)) return null;
  const file = path.resolve(drivePath(input.transcript_path));
  if (path.basename(file).toLowerCase() !== `${id.toLowerCase()}.jsonl`) return null;
  if (path.dirname(path.dirname(file)) !== path.resolve(configDir(), 'projects')) return null;
  const slug = (p) => p.replace(/[^a-zA-Z0-9]/g, '-');
  for (let dir = path.resolve(cwd); ; dir = path.dirname(dir)) {
    if (path.basename(path.dirname(file)) === slug(dir)) return file;
    if (path.dirname(dir) === dir) return null;
  }
}

// The runs a typed `/superdev:ship` binds to: a run at `submitted` whose slug, branch (`<type>/<slug>`), or anchor reference (the first word of
// its `**Anchor:**` line) is the argument, or, with no argument, every run at `submitted`. Empty where the prompt is no such command.
function typedRuns(prompt, runs) {
  const tokens = prompt.trim().split(/\s+/);
  if (tokens[0] !== '/superdev:ship' || tokens.length > 2 || tokens.some((t) => t === '--unattended' || t === '--conducted')) return [];
  const argument = tokens[1];
  return runs.filter((r) => getHeader(r.lines, 'Stage') === 'submitted' && (argument === undefined
    || r.slug === argument || getHeader(r.lines, 'Branch') === argument || (getHeader(r.lines, 'Anchor') || '').split(/\s+/)[0] === argument));
}

// The first line of a run's lock, lowercased, or null where there is none or it cannot be read.
function lockFirst(r) {
  try {
    const held = readLock(path.join(r.root, 'run.lock'), 'consent');
    return held === null ? null : held.first.toLowerCase();
  } catch {
    return null;
  }
}

// The runs whose run lock reads conducted for `session`.
function conductedRuns(session, runs) {
  if (typeof session !== 'string' || !SESSION_ID_RE.test(session)) return [];
  return runs.filter((r) => lockFirst(r) === `conducted ${session.toLowerCase()}`);
}

// The attended run a typed yes from `session` answers, with its pending record, or null: among the runs whose lock reads no conducted session, the one
// whose active pending record names `session` and is the newest such record. A pending record with no session, one an earlier release wrote, names none.
function attendedPending(session, runs) {
  if (typeof session !== 'string' || !SESSION_ID_RE.test(session)) return null;
  let newest = null;
  for (const r of runs) {
    const first = lockFirst(r);
    if (first !== null && first.startsWith('conducted ')) continue;
    const p = openPending(r);
    if (!p || p.session !== session.toLowerCase()) continue;
    if (newest === null || Date.parse(p.ts) > Date.parse(newest.p.ts)) newest = { r, p };
  }
  return newest;
}

const isPlain = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

// Decides what one hook input records: `{ root, source, show }` for the one run and consent kind it records, `show` the read of the transcript entry
// that proves it, or null.
function decide(input, runs) {
  const event = input.hook_event_name;
  if (event === 'PostToolUse' && input.tool_name === 'AskUserQuestion') {
    const answers = isPlain(input.tool_response) ? input.tool_response.answers : null;
    if (!isPlain(answers)) return null;
    const hits = runs.map((r) => ({ r, p: openPending(r) }))
      .filter(({ p }) => p && Object.prototype.hasOwnProperty.call(answers, p.question) && typeof answers[p.question] === 'string' && answers[p.question].trim() === p.yes.trim());
    if (hits.length !== 1) return null;
    const { r, p } = hits[0];
    return { root: r.root, source: 'yes', show: () => transcriptShowsAnswer(input.transcript_path, input.tool_use_id, p.question, p.yes, p.ts) };
  }
  if (event === 'UserPromptSubmit' && typeof input.prompt === 'string') {
    const prompt = input.prompt;
    const typed = typedRuns(prompt, runs);
    if (typed.length === 1) return { root: typed[0].root, source: 'typed', show: () => transcriptShowsPrompt(input.transcript_path, prompt) };
    if (typed.length > 1) return null;
    const hits = conductedRuns(input.session_id, runs).filter((r) => {
      const p = openPending(r);
      return p && prompt.trim() === p.yes.trim();
    });
    if (hits.length === 1) return { root: hits[0].root, source: 'yes', show: () => transcriptShowsPrompt(input.transcript_path, prompt) };
    const att = attendedPending(input.session_id, runs);
    if (att && prompt.trim() === att.p.yes.trim()) return { root: att.r.root, source: 'yes', show: () => transcriptShowsTypedSince(input.transcript_path, prompt, att.p.ts) };
  }
  return null;
}

// The longest `consent record --wait` may wait, in seconds.
const MAX_WAIT_S = 60;
const POLL_MS = 250;

// `consent record`: `raw` is the hook input. Writes one `record` under the run lock where `decide` and the transcript agree, and nothing otherwise.
// A `yes` is written only once its entry is listed as used, so a used-message memory that is damaged or cannot be written records no yes. A typed
// ship command is never quoted, so it needs no listing and records whatever the memory holds.
// Claude Code runs the hook before it writes the prompt, and may run it before it writes an answer, to the transcript, so `waitSeconds` lets the
// check look again until the transcript shows what the input says, for a `yes` in an entry not yet listed as used; the hook passes it and runs the verb
// detached, so the operator's prompt never waits.
function verbConsentRecord(raw, waitSeconds = 0) {
  try {
    const input = JSON.parse(raw);
    if (!isPlain(input) || typeof input.cwd !== 'string' || typeof input.transcript_path !== 'string') return;
    const cwd = drivePath(input.cwd);
    const own = ownTranscript(input, cwd);
    if (own === null) return;
    input.transcript_path = own;
    const decision = decide(input, runsOf(cwd));
    if (decision === null) return;
    const main = mainWorkTree(decision.root);
    if (main === null) return;
    const usedFile = usedPath(main);
    const proofOf = (e) => ({ id: typeof e.uuid === 'string' ? e.uuid : '', at: typeof e.timestamp === 'string' ? e.timestamp : '' });
    // Until the prompt is written, its newest match is an earlier yes. A used one shows nothing yet, and no older entry stands in
    // for it. This read takes no lock: it only keeps the wait going, and the check under the lock decides.
    const spent = (e) => decision.source !== 'typed' && isUsed(readUsed(usedFile), proofOf(e));
    const deadline = Date.now() + Math.min(Math.max(waitSeconds, 0), MAX_WAIT_S) * 1000;
    let shown;
    while (!(shown = decision.show()) || spent(shown)) {
      if (Date.now() >= deadline) return;
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, POLL_MS);
    }
    checkRun(decision.root);
    const write = () => withRunLock(decision.root, () => {
      // The pending question and the run's stage are read again under the lock, so a racing record writes one line. A message or answer older than
      // the last withdrawal, or one with no readable time after a withdrawal, gives no consent (INV-0271).
      const withdrawn = withdrawnAt(readRunTrace(decision.root));
      if (withdrawn !== null && !(Date.parse(shown.timestamp) > Date.parse(withdrawn))) return;
      const again = decide(input, runsOf(cwd));
      if (again === null || again.root !== decision.root || again.source !== decision.source) return;
      const append = () => appendTrace(decision.root, { kind: 'consent', op: 'record', source: decision.source });
      if (decision.source === 'typed') {
        append();
        return;
      }
      const used = readUsed(usedFile);
      const proof = proofOf(shown);
      if (isUsed(used, proof)) return;
      writeUsed(usedFile, [...used, proof]);
      if (!append()) writeUsed(usedFile, used);
    });
    if (decision.source === 'typed') {
      write();
      return;
    }
    // The lock order is `consent quote`'s: the used-message memory's, then the run's.
    fs.mkdirSync(path.dirname(usedFile), { recursive: true });
    withRunLock(path.dirname(usedFile), write);
  } catch {
    // simplicity: silent by design (a failed record fails closed at the merge, INV-0009); ceiling: an operator's answer lost to a fault is asked again; upgrade: a stderr line where that bites
  }
}

module.exports = { verbConsentPending, verbConsentRecord, runsOf, questionStoodAt, activePending };
