'use strict';

// consent-quote.js: `consent quote`, the verb that records a **Quoted consent** (CONTEXT.md, ADR 0345, INV-0271). The main loop hands it the operator's
// whole message in a file, and it writes one `consent` trace record only where the named session's transcript, which Claude Code writes, holds a message
// or an own-words card answer the operator typed that equals it. The record names the entry by its id and time, holds the terms the
// approval covers (consent-terms.js), and holds no message text and no hash.

const fs = require('fs');
const path = require('path');
const { fail, readPresent } = require('./refusal.js');
const { takeOption } = require('./options.js');
const { drivePath } = require('./drive-path.js');
const { writeFileAtomic } = require('./atomic-write.js');
const { SESSION_ID_RE, configDir, findTranscripts } = require('./session-transcript.js');
const { listWorktrees } = require('./git-spawn.js');
const { mainWorkTree } = require('./main-work-tree.js');
const { readLines, getHeader } = require('./ledger.js');
const { appendTrace, readRunTrace, jsonLine } = require('./trace-log.js');
const { withRunLock } = require('./run-digest.js');
const { checkRun } = require('./run-check.js');
const { conductorHolds, quotedState, sealedTrace } = require('./consent.js');
const { runsOf, questionStoodAt } = require('./consent-record.js');
const { takeDeploy, readTerms, termLines } = require('./consent-terms.js');

// The stages a run accepts a quote at.
const QUOTE_STAGES = ['implementing', 'merged', 'reviewed', 'documented-unreviewed', 'documented', 'submitted'];
// How long the verb looks again for a message the transcript does not show yet.
const WAIT_MS = 3000;
const POLL_MS = 250;

const REMINDER_OPEN = '<system-reminder>';
const REMINDER_CLOSE = '</system-reminder>';

// `text` without its `<system-reminder>` blocks, trimmed. An opener with no closer after it stays, so the text then equals no message.
function withoutReminders(text) {
  let out = '';
  let at = 0;
  for (;;) {
    const open = text.indexOf(REMINDER_OPEN, at);
    const close = open < 0 ? -1 : text.indexOf(REMINDER_CLOSE, open);
    if (close < 0) return (out + text.slice(at)).trim();
    out += text.slice(at, open);
    at = close + REMINDER_CLOSE.length;
  }
}

// The text of a message's content: a string, or a list of text blocks alone. Null for a content holding an image or any other block.
function contentText(content) {
  if (typeof content === 'string') return withoutReminders(content);
  if (!Array.isArray(content) || content.some((b) => !b || b.type !== 'text' || typeof b.text !== 'string')) return null;
  return content.map((b) => withoutReminders(b.text)).filter((t) => t !== '').join('\n');
}

const isHuman = (o) => Boolean(o.origin) && o.origin.kind === 'human';

// The own-words answers of a question card's result entry. An answer that is an option's label is a click. A multi-select answer counts only where it is
// one element, or a text, that holds none of the labels, so no typed part is cut out of a mixed answer.
function cardAnswers(result) {
  const out = [];
  for (const q of Array.isArray(result.questions) ? result.questions : []) {
    if (!q || !Array.isArray(q.options) || !Object.prototype.hasOwnProperty.call(result.answers, q.question)) continue;
    const given = result.answers[q.question];
    const answer = Array.isArray(given) && given.length === 1 ? given[0] : given;
    if (typeof answer !== 'string') continue;
    const labels = q.options.map((o) => String((o && o.label) || '').trim()).filter((l) => l !== '');
    if (labels.some((l) => (q.multiSelect ? answer.includes(l) : answer.trim() === l))) continue;
    out.push(answer.trim());
  }
  return out;
}

// The texts the operator typed in one transcript entry. `asked` holds the ids of the `AskUserQuestion` calls read so far, so another tool's result that
// is shaped like an answer counts for nothing.
function typedTexts(o, asked) {
  if (o.isSidechain === true || o.isMeta === true || o.isCompactSummary === true) return [];
  if (o.type === 'attachment') {
    const a = o.attachment;
    if (!a || a.type !== 'queued_command' || a.commandMode !== 'prompt' || a.isMeta === true || !isHuman(a)) return [];
    const text = contentText(a.prompt);
    return text === null ? [] : [text];
  }
  if (o.type !== 'user' || !o.message || o.message.role !== 'user') return [];
  const content = o.message.content;
  const results = Array.isArray(content) ? content.filter((b) => b && b.type === 'tool_result') : [];
  if (results.length) {
    const r = o.toolUseResult;
    if (!results.every((b) => asked.has(b.tool_use_id)) || !r || !r.answers || typeof r.answers !== 'object') return [];
    return cardAnswers(r);
  }
  const text = isHuman(o) ? contentText(content) : null;
  return text === null ? [] : [text];
}

// Claude Code's rendering of a typed slash command, whole.
const COMMAND_RE = /^(?:<command-message>[^<]*<\/command-message>\s*)?<command-name>(\/[^<]*)<\/command-name>\s*(?:<command-message>[^<]*<\/command-message>\s*)?(?:<command-args>([\s\S]*)<\/command-args>)?$/;

// Whether a typed text is `message`: the same text, or the rendering of the slash command `message` is, its arguments included.
function isMessage(text, message) {
  if (text === message) return true;
  const rendered = COMMAND_RE.exec(text);
  const typed = /^(\/\S+)(?:\s+([\s\S]*))?$/.exec(message);
  return Boolean(rendered && typed) && rendered[1].trim() === typed[1] && (rendered[2] || '').trim() === (typed[2] || '').trim();
}

// The entries of the transcript `file`, oldest first. A torn line is skipped.
function* transcriptEntries(file) {
  let buf;
  try { buf = fs.readFileSync(file); } catch (e) { fail(`consent quote: the transcript ${file} cannot be read (${e.code || e.message}); nothing recorded`); }
  for (let from = 0; from < buf.length; ) {
    const end = buf.indexOf(10, from);
    const line = buf.toString('utf8', from, end < 0 ? buf.length : end);
    from = end < 0 ? buf.length : end + 1;
    let o;
    try { o = JSON.parse(line); } catch { continue; }
    if (o && typeof o === 'object') yield o;
  }
}

// Every typed entry of the transcript `file` that equals `message`, as `{ id, at, prompt }`, oldest first. `prompt` is true for a user entry holding
// the typed text itself, the one form the consent hook reads a typed yes from.
function equalEntries(file, message) {
  const asked = new Set();
  const out = [];
  for (const o of transcriptEntries(file)) {
    if (o.type === 'assistant' && o.message && Array.isArray(o.message.content)) {
      for (const b of o.message.content) if (b && b.type === 'tool_use' && b.name === 'AskUserQuestion') asked.add(b.id);
    } else if (typeof o.uuid === 'string' && typedTexts(o, asked).some((t) => isMessage(t, message))) {
      out.push({ id: o.uuid, at: typeof o.timestamp === 'string' ? o.timestamp : '', prompt: o.type === 'user' && !o.toolUseResult });
    }
  }
  return out;
}

const projectName = (dir) => dir.replace(/[^a-zA-Z0-9]/g, '-');

// Whether the session of the transcript `file` was started inside a checkout of the repository at `main`: an entry's `cwd` that names the
// transcript's project directory is the directory the session was started in, and git places it in this repository.
function startedIn(main, file) {
  const name = path.basename(path.dirname(file));
  for (const o of transcriptEntries(file)) {
    if (typeof o.cwd !== 'string' || projectName(o.cwd) !== name) continue;
    const tree = fs.existsSync(o.cwd) ? mainWorkTree(o.cwd) : null;
    return tree !== null && fs.realpathSync(tree) === fs.realpathSync(main);
  }
  return false;
}

// The transcripts of `session` that belong to this repository: those under the project of its main working tree, of an ancestor of it, or of one of
// its checkouts, and else those of a session started in a subdirectory of a checkout. A project directory is named by its path with every character
// outside `[A-Za-z0-9]` written as `-`. Refuses where none exists.
function sessionTranscripts(main, session) {
  const listed = listWorktrees(main);
  if (listed.failure) fail(`consent quote: ${listed.failure}; nothing recorded`);
  const projects = listed.trees.map((t) => t.path);
  for (let dir = path.resolve(main); ; dir = path.dirname(dir)) {
    projects.push(dir);
    if (path.dirname(dir) === dir) break;
  }
  const names = new Set(projects.map(projectName));
  const files = [...names].map((name) => path.join(configDir(), 'projects', name, `${session}.jsonl`)).filter((f) => fs.existsSync(f));
  if (files.length) return files;
  const started = findTranscripts(session).filter((f) => startedIn(main, f));
  if (!started.length) fail(`consent quote: session ${session} has no transcript in a project of this repository; nothing recorded`);
  return started;
}

// The memory of used messages, `<main working tree>/.superdev/consent/used.json`: `{ "used": [{ id, at }] }`. It stands outside the run roots, so it
// outlives a run. A forked session copies an entry with its time, so an entry whose id or whose time is listed is used.
function readUsed(file) {
  const text = readPresent(file, 'utf8');
  if (text === null) return [];
  let parsed;
  try { parsed = JSON.parse(text); } catch { parsed = null; }
  if (!parsed || !Array.isArray(parsed.used) || parsed.used.some((u) => !u || typeof u.id !== 'string' || typeof u.at !== 'string')) {
    fail(`consent quote: ${file} is damaged; inspect it before any approval is quoted. Nothing recorded`);
  }
  return parsed.used;
}

// Refuses a run that takes no quote: one a conductor holds, or one outside the stages from implement's start to the open pull request.
function checkTakesQuote(root) {
  if (conductorHolds(root)) fail('consent quote: a conductor holds this run, and it merges only on the relayed yes to its ship question; nothing recorded');
  const stage = getHeader(readLines(root), 'Stage');
  if (!QUOTE_STAGES.includes(stage)) fail(`consent quote: the run is at stage ${stage || 'none'}, and a quote counts from implementing to submitted; nothing recorded`);
}

// Refuses an entry that is the typed yes to a ship question of `session`: the question's yes label, typed while the question stood on any run. The
// consent hook records that one, so a quote of it would give one message two consents.
function checkNoShipYes(main, session, message, entry) {
  if (!entry.prompt) return;
  const asked = runsOf(main).find((r) => questionStoodAt(readRunTrace(r.root), session, message, entry.at));
  if (asked) fail(`consent quote: "${message}" is the yes label of scope ${asked.slug}'s ship question, which the consent hook records; nothing recorded`);
}

// Records the consent for the newest entry of `equal` that may still give one, and returns null, or the reason none may. It runs under the lock of the
// used-message memory and then the run's lock, so two calls that claim one entry settle on one. Every equal entry is used up first and given back
// where the trace write fails or the record is voided.
function claim(main, root, usedFile, equal, terms) {
  return withRunLock(path.dirname(usedFile), () => withRunLock(root, () => {
    checkRun(root);
    checkTakesQuote(root);
    const records = readRunTrace(root);
    const used = readUsed(usedFile);
    const fresh = equal.entries.filter((e) => !used.some((u) => u.id === e.id || (e.at !== '' && u.at === e.at)));
    if (!fresh.length) return 'that message already gave a consent';
    const { endedAt } = quotedState(records);
    const current = fresh.filter((e) => Date.parse(e.at) > (endedAt === null ? -Infinity : Date.parse(endedAt)));
    if (!current.length) return 'that message is older than the last event that ended this run\'s consent, or has no readable time';
    const entry = current.reduce((a, b) => (Date.parse(b.at) >= Date.parse(a.at) ? b : a));
    checkNoShipYes(main, equal.session, equal.message, entry);
    writeFileAtomic(usedFile, JSON.stringify({ used: [...used, ...fresh] }) + '\n');
    if (!appendTrace(root, { kind: 'consent', op: 'record', source: 'quoted', entry: entry.id, at: entry.at, terms })) {
      writeFileAtomic(usedFile, JSON.stringify({ used }) + '\n');
      fail('consent quote: the run trace cannot be written; nothing recorded');
    }
    if (sealedTrace(root) === null) {
      // The line stands in the trace, and the next writing verb would seal it: a `void` record cancels this one record and no other consent.
      appendTrace(root, { kind: 'consent', op: 'void', entry: entry.id });
      writeFileAtomic(usedFile, JSON.stringify({ used }) + '\n');
      fail('consent quote: the run\'s digest cannot be written, so this approval is cancelled; nothing recorded');
    }
    return null;
  }));
}

// `consent quote --root <run-root> --session <uuid> --message-file <path> --deploy-file <path>`.
function verbConsentQuote(root, args) {
  const session = takeOption(args, '--session', 'consent quote: ');
  const file = takeOption(args, '--message-file', 'consent quote: ');
  const deploy = takeDeploy(args, 'consent quote');
  if (args.length) fail(`consent quote: unrecognized argument "${args[0]}"`);
  if (session === undefined || !SESSION_ID_RE.test(session)) fail('consent quote: --session needs the id of the session the operator typed the message in');
  if (file === undefined) fail('consent quote needs --message-file <path>');
  const text = readPresent(drivePath(file), 'utf8');
  if (text === null) fail(`consent quote: --message-file "${file}" does not exist`);
  const message = text.trim();
  if (message === '') fail('consent quote: the message file is empty');
  if (message.split(/\s/)[0] === '/superdev:ship') {
    fail(`consent quote: "${message}" is a typed ship command, which is never quoted: the consent hook records it only where, as it is typed, it names one run at stage submitted; nothing recorded`);
  }
  checkTakesQuote(root);
  const main = mainWorkTree(root);
  if (main === null) fail(`consent quote: ${root} stands in no git repository`);
  const terms = readTerms(main, root, deploy, 'consent quote');
  const usedFile = path.join(main, '.superdev', 'consent', 'used.json');

  const deadline = Date.now() + WAIT_MS;
  for (;;) {
    const entries = sessionTranscripts(main, session.toLowerCase()).flatMap((f) => equalEntries(f, message));
    let reason = `session ${session} holds no message the operator typed that equals the whole message`;
    if (entries.length) {
      try { fs.mkdirSync(path.dirname(usedFile), { recursive: true }); } catch (e) { fail(`consent quote: ${path.dirname(usedFile)} cannot be created (${e.code}); nothing recorded`); }
      reason = claim(main, root, usedFile, { entries, message, session: session.toLowerCase() }, terms);
      if (reason === null) break;
    }
    if (Date.now() >= deadline) fail(`consent quote: ${reason}; nothing recorded`);
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, POLL_MS);
  }
  console.log(`consent quote: recorded for scope ${path.basename(root)}: ${jsonLine(message)}`);
  for (const line of termLines(terms)) console.log(`  ${line}`);
}

module.exports = { verbConsentQuote };
