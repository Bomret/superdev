'use strict';

// review-log.js: the review log (ADR 0359, ADR 0361, INV-0201), the run root's `findings.json` that `scope.js findings` alone writes: the
// scope review's findings, its fix cycles, and the state of its closing batch.
//
// The log is one JSON object: `id` names this log, so the ledger's record of a tip with findings open names the log that holds them;
// `findings` lists `{ id, grade, state, text }` with `source`, `check` and `sha`, `files`, `returns`, and `commit` where given; `cycles`
// counts the started cycles per kind; `answered` lists the first finding of each chain that had its cycle after an answer; `batch` is the
// batch state, null before one, and `batchBase` the scope tip right before the batch's first commit. The run's digest seals it under `findings`. A log that differs from its seal, or that the sidecar marks
// as edited (`run-check.js`), is damaged: every verb but `reset` refuses it, and no write seals it again.

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { fail } = require('./refusal.js');
const { REVIEW_LOG, readBytes, stateOf, sameState, readSide, writeSide, withRunLock, underRunLock, writeSealed } = require('./run-digest.js');
const { checkSliceId, readLines } = require('./ledger.js');
const { localPathScrubber } = require('./local-paths.js');
const { resolveCommit } = require('./git-spawn.js');
const { takeOption, takeOptions, takeSwitch } = require('./options.js');
const { printable, printableLines, visible } = require('./printable.js');

const GRADES = ['blocking', 'harmless'];
const STATES = ['open', 'fixed', 'reported', 'taken-back', 'accepted'];
const CYCLES = ['blocking', 'batch'];
const BATCH = ['open', 'done', 'none'];
const CYCLE_CAP = 3;
const FULL_COMMIT = /^([0-9a-f]{40}|[0-9a-f]{64})$/;

const emptyLog = () => ({ id: crypto.randomBytes(4).toString('hex'), findings: [], cycles: { blocking: 0, batch: 0 }, answered: [], batch: null });
const pathOf = (root) => path.join(root, REVIEW_LOG);
const present = (root) => fs.existsSync(pathOf(root));

// The run's log as `{ log }`, null where the run never had one, or `{ damage }`: `missing` for one deleted outside `scope.js`, else
// `damaged`. The log and its seal are read inside one hold of the run's lock, so no reader sees the one without the other.
function readLog(root) {
  return withRunLock(root, () => {
    const side = readSide(root);
    if (!present(root)) return side.findings || side.findingsEdited ? { damage: 'missing' } : { log: null };
    const bytes = readBytes(pathOf(root));
    if (side.findingsEdited || bytes === null || !sameState(side.findings, stateOf(bytes))) return { damage: 'damaged' };
    return { log: JSON.parse(bytes.toString('utf8')) };
  });
}

// The log a verb works on: an empty one where the run has none, a refusal on a damaged one.
function openLog(root, verb) {
  const { log, damage } = readLog(root);
  if (damage) {
    const what = damage === 'missing' ? 'is missing: it was removed outside scope.js' : 'is damaged: it was changed outside scope.js or cannot be read';
    fail(`${verb}: ${visible(pathOf(root))} ${what} — findings reset starts an empty one`);
  }
  return log || emptyLog();
}

const save = (root, log) => writeSealed(root, REVIEW_LOG, 'findings', JSON.stringify(log, null, 1) + '\n');

const isOpen = (f) => f.state === 'open';

// Whether the log leaves work for a later review: a blocking finding, a batch under way, or a harmless finding the run's one batch has not settled.
const holdsOpenWork = (log) => log.batch === 'open' || log.findings.some((f) => isOpen(f) && (f.grade === 'blocking' || log.batch !== 'done'));

const findingOf = (log, id, verb) => log.findings.find((f) => f.id === id) || fail(`${verb}: the review log holds no finding "${printable(id)}"`);

// The first finding of the chain `f` stands in, followed through `returns`, which names an earlier finding of the log.
function chainStart(log, f) {
  let at = f;
  while (at.returns) at = log.findings.find((e) => e.id === at.returns);
  return at.id;
}

function noMore(args, verb) {
  if (args.length) fail(`${verb}: unrecognized argument "${printable(args[0])}"`);
}

function oneOf(value, allowed, verb) {
  if (!allowed.includes(value)) fail(`${verb} takes ${allowed.join('|')}, not "${printable(value)}"`);
}

const mergedFiles = (scrub, ...lists) => [...new Set(lists.flat().map(scrub))];

// A finding is one the log already holds when its fields named here are the same: a failed check is one finding per check and
// commit, however its text is worded.
const identityOf = (given) => (given.check ? ['check', 'sha'] : ['source', 'check', 'returns', 'text']);

function add(root, args, input) {
  const verb = 'findings add';
  const take = (flag) => takeOption(args, flag, `${verb}: `);
  const [source, check, sha, returns] = ['--source', '--check', '--sha', '--returns'].map(take);
  const files = takeOptions(args, '--file', `${verb}: `);
  const grade = args.shift();
  oneOf(grade, GRADES, verb);
  noMore(args, verb);
  if (source !== undefined) checkSliceId(source);
  if ((check === undefined) !== (sha === undefined)) fail(`${verb}: --check and --sha are given together`);
  if (sha !== undefined && !FULL_COMMIT.test(sha)) fail(`${verb}: --sha takes a full commit id in lowercase hex, not "${printable(sha)}"`);
  const scrub = localPathScrubber(root);
  const text = scrub(input.trim());
  if (!text) fail(`${verb} needs the finding's text on stdin`);
  const log = openLog(root, verb);
  if (returns !== undefined) findingOf(log, returns, verb);
  const given = { source, check, sha, returns, text };
  const known = log.findings.find((f) => identityOf(given).every((k) => f[k] === given[k]));
  // A blocking report of a known finding raises its grade and opens it again, except one the operator accepted.
  if (known) {
    if (grade === 'blocking' && known.state !== 'accepted' && (known.grade !== grade || !isOpen(known))) {
      Object.assign(known, { grade, state: 'open' });
      save(root, log);
    }
    return known.id;
  }
  const id = `F${log.findings.length + 1}`;
  log.findings.push({ id, grade, state: 'open', ...given, ...(files.length ? { files: mergedFiles(scrub, files) } : {}) });
  save(root, log);
  return id;
}

function set(root, args, cwd) {
  const verb = 'findings set';
  const [commit, grade] = ['--commit', '--grade'].map((flag) => takeOption(args, flag, `${verb}: `));
  if (grade !== undefined) oneOf(grade, GRADES, `${verb} --grade`);
  const files = takeOptions(args, '--file', `${verb}: `);
  const [id, state] = args.splice(0, 2);
  if (id === undefined) fail(`${verb} needs <id> ${STATES.join('|')}`);
  oneOf(state, STATES, verb);
  noMore(args, verb);
  if (state === 'fixed' && commit === undefined) fail(`${verb}: fixed needs --commit <sha>`);
  const log = openLog(root, verb);
  const finding = findingOf(log, id, verb);
  if (commit !== undefined) {
    finding.commit = resolveCommit(commit, cwd) || fail(`${verb}: --commit "${printable(commit)}" does not resolve to a commit`);
  }
  finding.state = state;
  if (grade !== undefined) finding.grade = grade;
  if (files.length) finding.files = mergedFiles(localPathScrubber(root), finding.files || [], files);
  save(root, log);
}

// Counts one started cycle and returns the count of its kind. A cycle after an answer spends none of the three, and a finding chain has one.
function cycle(root, args) {
  const verb = 'findings cycle';
  const restart = takeSwitch(args, '--restart');
  const answer = takeOption(args, '--after-answer', `${verb}: `);
  const kind = args.shift();
  oneOf(kind, CYCLES, verb);
  noMore(args, verb);
  if (kind !== 'blocking' && (restart || answer !== undefined)) fail(`${verb}: --restart and --after-answer are options only of findings cycle blocking`);
  if (restart && answer !== undefined) fail(`${verb}: --restart and --after-answer exclude each other`);
  const log = openLog(root, verb);
  if (restart) log.cycles.blocking = 0;
  else if (answer !== undefined) {
    const finding = findingOf(log, answer, verb);
    if (!finding.returns) fail(`${verb}: ${finding.id} is no returned finding: findings add --returns records one`);
    const start = chainStart(log, finding);
    if (log.answered.includes(start)) fail(`${verb}: the chain of ${start} already had its cycle after an answer`);
    log.answered.push(start);
  } else if (log.cycles[kind] >= CYCLE_CAP) fail(`${verb} ${kind}: ${CYCLE_CAP} cycles are counted, and no further one starts`);
  else log.cycles[kind]++;
  save(root, log);
  return log.cycles[kind];
}

// Sets the batch's state. The first `open` records the batch's base, and a later one, after an interruption, keeps it.
function batch(root, args, cwd) {
  const verb = 'findings batch';
  const base = takeOption(args, '--base', `${verb}: `);
  const state = args.shift();
  oneOf(state, BATCH, verb);
  noMore(args, verb);
  if (state !== 'open' && base !== undefined) fail(`${verb}: --base is an option only of findings batch open`);
  if (state === 'open' && base === undefined) fail(`${verb}: open needs --base <commit>`);
  const commit = state === 'open' && (resolveCommit(base, cwd) || fail(`${verb}: --base "${printable(base)}" does not resolve to a commit`));
  const log = openLog(root, verb);
  if (commit && !log.batchBase) log.batchBase = commit;
  log.batch = state;
  save(root, log);
}

const describe = (f) => [
  `${f.id} ${f.grade} ${f.state}`,
  ...['source', 'returns'].filter((k) => f[k]).map((k) => `  ${k}: ${f[k]}`),
  ...(f.check ? [`  check: ${f.check} ${f.sha}`] : []),
  ...(f.commit ? [`  commit: ${f.commit}`] : []),
  ...(f.files || []).map((file) => `  file: ${file}`),
  `  text: ${f.text.split(/\r?\n/).join('\n    ')}`,
];

function list(root, args) {
  const verb = 'findings list';
  const openOnly = takeSwitch(args, '--open');
  noMore(args, verb);
  const log = openLog(root, verb);
  const answered = log.answered.length ? ` after-answer ${log.answered.join(' ')}` : '';
  return printableLines([
    ...log.findings.filter((f) => !openOnly || isOpen(f)).flatMap(describe),
    `cycles blocking ${log.cycles.blocking} batch ${log.cycles.batch}${answered}`,
    `batch ${log.batch || 'absent'}`,
    ...(log.batch === 'open' ? [`  base: ${log.batchBase}`] : []),
  ].join('\n'));
}

// Moves the run root's file `file`, where it stands, aside as `<name>-<why>-<stamp><ext>`.
function moveAside(root, file, why) {
  if (!fs.existsSync(path.join(root, file))) return;
  const { name, ext } = path.parse(file);
  const stem = `${name}-${why}-${new Date().toISOString().slice(0, 19).replace(/:/g, '')}`;
  let to = stem;
  for (let n = 2; fs.existsSync(path.join(root, to + ext)); n++) to = `${stem}-${n}`;
  try {
    fs.renameSync(path.join(root, file), path.join(root, to + ext));
  } catch (e) {
    fail(`cannot move ${file} in ${visible(root)} aside (${e.code || e.message})`);
  }
}

// Moves the run's log, damaged or whole, aside and drops its seal and its mark, so the run has none.
function setAside(root, why) {
  withRunLock(root, () => {
    moveAside(root, REVIEW_LOG, why);
    const { findings, findingsEdited, ...side } = readSide(root);
    if (findings || findingsEdited) writeSide(root, side);
  });
}

function reset(root, args) {
  noMore(args, 'findings reset');
  if (!readLog(root).damage) fail('findings reset: the review log is not damaged, and only a damaged one is reset');
  setAside(root, 'damaged');
  save(root, emptyLog());
}

// `findings list` reads and every other subcommand writes, each inside one hold of the run's lock, so of two writers neither loses the
// other's finding.
const verbFindings = underRunLock((root, args, cwd, input) => {
  const verbs = {
    add: () => add(root, args, input),
    set: () => set(root, args, cwd),
    cycle: () => cycle(root, args),
    batch: () => batch(root, args, cwd),
    list: () => list(root, args),
    reset: () => reset(root, args),
  };
  const sub = args.shift();
  if (!Object.hasOwn(verbs, String(sub))) fail(`unknown findings subcommand "${printable(sub)}" — use ${Object.keys(verbs).join('|')}`);
  // A root with no ledger is no run.
  readLines(root);
  const out = verbs[sub]();
  if (out !== undefined) console.log(out);
});

module.exports = { readLog, holdsOpenWork, moveAside, setAside, verbFindings };
