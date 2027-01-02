'use strict';

// suite-base-get.js: the ledger's `**Suite:**`, `**Waived:**`, and `**Base:**` records, their reuse and range-base reads, and the `get` read verb.

const path = require('path');
const { fail } = require('./refusal.js');
const { visible } = require('./printable.js');
const { underRunLock } = require('./run-digest.js');
const {
  SUITE_RESULTS, readLines, headerRe, getHeader, readBullets, insertHeader, writeLines, tableRowIndexes, splitRow,
} = require('./ledger.js');
const { isTestPath, completeSelector, verificationCommandsOf, prepareCommandOf, configuredTestPaths, namedChecksOf } = require('./verification.js');
const { gitSpawn, resolveCommit, fileAt, existsAt, literalEnv } = require('./git-spawn.js');
const { readEvidenceRuns } = require('./trace-log.js');
const { denialCount, withDate, insertBullet } = require('./ledger-records.js');
const { localPathScrubber } = require('./local-paths.js');
const { tierField } = require('./tier.js');
const { rootRelative, lazyToplevel } = require('./run-tree.js');
const { typedBase } = require('./remote-ref.js');

const VERIFICATION = 'docs/agents/verification.md';

// The run configuration of a `verification.md` text (ADR 0230): each part as the readers yield it, in a form that
// compares by string. Prose and every other section are no part of it.
function runConfiguration(raw) {
  const { full } = verificationCommandsOf(raw, true);
  const tests = configuredTestPaths(raw);
  const selector = completeSelector(raw);
  return [
    ['full command', JSON.stringify(full)],
    ['prepare command', JSON.stringify(prepareCommandOf(raw))],
    ['test paths', JSON.stringify(tests && tests.map((re) => re.source))],
    ['complete-selector command', JSON.stringify(selector && selector.command)],
    ['complete-selector files', JSON.stringify(selector && selector.files)],
  ];
}

// Whether `verification.md`'s run configuration differs between commits `from` and `to`: null where it agrees, or the
// reason the carry refuses. `toText` is `to`'s text where the caller already read it.
function configRefusal(g, from, to, toText) {
  const before = g.fileAt(from, VERIFICATION);
  if (before === null) return 'git could not read the recorded commit\'s verification configuration';
  const after = toText === undefined ? g.fileAt(to, VERIFICATION) : toText;
  if (after === null) return 'git could not read the tip\'s verification configuration';
  const a = runConfiguration(before);
  const b = runConfiguration(after);
  const part = a.find(([, v], i) => v !== b[i][1]);
  return part ? `${VERIFICATION} changed its ${part[0]}` : null;
}

// The run kinds whose failure stands against a reuse or a carry.
const RUN_KINDS = ['full', 'path', 'selector'];

// A `run` record's test files: its `files` array's strings, none where the record holds no array.
const filesOf = (e) => (Array.isArray(e.files) ? e.files.filter((p) => typeof p === 'string') : []);
// A `run` record's directory, or undefined where the record holds none.
const dirOf = (e) => (typeof e.dir === 'string' ? e.dir : undefined);

// The first failed full, path, or selector run recorded at commit `to`, or undefined: a failure there is never hidden by a later pass.
function failedRunAt(events, to) {
  return events.find((e) => RUN_KINDS.includes(e.run) && e.sha === to && e.outcome === 'fail');
}

// The first run after trace position `at` whose commit could not be read and whose outcome is no pass, or undefined. It could be a
// failed run at any commit, so it stands against the record the run at `at` backs (triage #265, INV-0009).
function unknownAfter(events, at) {
  return events.slice(at + 1).find((e) => RUN_KINDS.includes(e.run) && e.sha === 'unknown' && e.outcome !== 'pass');
}

// The trace position of the latest full run at commit `sha`, or -1.
const lastFullAt = (events, sha) => events.findLastIndex((e) => e.run === 'full' && e.sha === sha);

// Whether the latest full run at commit `tip` passed on a clean tree and no run of unreadable commit and no pass followed it.
function passedAtTip(events, tip) {
  const at = lastFullAt(events, tip);
  if (at < 0) return false;
  return events[at].outcome === 'pass' && events[at].state === 'clean' && !unknownAfter(events, at);
}

// The ledger's `**Suite:**` value as `{ result, sha, kind }` (`kind` `whole` for a record an earlier release wrote, else undefined), or null where it is absent or unreadable.
function parseSuiteRecord(raw) {
  const m = raw && raw.match(/^(\S+)\s+@\s+(\S+)(?:\s+(whole))?$/);
  return m ? { result: m[1], sha: m[2], kind: m[3] } : null;
}

// Whether `a` is an ancestor of `b`; refuses where git fails for any reason but "not an ancestor" (exit 1), so a git error
// is never read as a negative answer (INV-0009).
function ancestorOrRefuse(g, a, b) {
  const answer = g.ancestry(a, b);
  if (typeof answer === 'string') fail(answer);
  return answer;
}

// The reason a refusing caller gives where `a` is no ancestor of `b`: `why` for the negative answer, or the git error's own
// text where git could not tell. Null where `a` is an ancestor.
function notAncestorReason(g, a, b, why) {
  const answer = g.ancestry(a, b);
  if (answer === true) return null;
  return answer === false ? why : answer;
}

// `**Suite:**` records the last full-suite run: its result, the commit it ran on, and its kind
// (`references/run-state.md` `## The ledger`, INV-0017, ADR 0105 — a later step reuses a green record
// whose commit is the scope branch's current tip instead of running the suite again). Set-only: the
// read half is `get suite`. `sha` must resolve to a commit in the caller's repository — a refusal here
// is what keeps a typo or a stale sha from being trusted as a real record later. The record carries the
// *resolved* full commit, never the literal argument: a ref like `HEAD` moves, and a short sha never
// string-matches the branch tip's full sha that a later reuse compares it against (INV-0017). The record carries no kind: a
// `whole` marker an earlier release wrote parses and backs nothing.
function verbSuite(cwd, root, sub, result, sha) {
  if (sub !== 'set') fail(`unknown suite subcommand "${sub}" — use set`);
  if (!SUITE_RESULTS.includes(result)) fail(`unknown suite result "${result}" (${SUITE_RESULTS.join('|')})`);
  if (!sha) fail('suite set needs a <sha>');
  const commit = resolveCommit(sha, cwd);
  if (!commit) fail(`sha "${sha}" does not resolve to a commit in this repository`);
  upsertHeader(root, 'Suite', `${result} @ ${commit}`);
}

// Writes `value` as the ledger's one `**<name>:**` record, in place or as a new header line.
const upsertHeader = underRunLock(function upsertHeader(root, name, value) {
  writeLines(root, withHeader(readLines(root), name, value));
});

// `lines` with `value` as the one `**<name>:**` record.
function withHeader(lines, name, value) {
  const at = lines.findIndex((l) => headerRe(name).test(l));
  if (at < 0) return insertHeader(lines, name, value);
  lines[at] = `**${name}:** ${value}`;
  return lines;
}

// `file` as typed (`./x`, relative to a subdirectory, absolute), reduced to a root-relative path that is a blob at `tip`;
// refuses a file the tip does not hold. The path is read literally: `:foo` is that file and never pathspec magic, and `a*` is
// that file and never a glob.
function tipBlob(cwd, file, tip) {
  const rel = rootRelative(path.resolve(cwd, file), lazyToplevel(cwd));
  const listed = rel ? gitSpawn(['--literal-pathspecs', 'ls-tree', '--full-tree', tip, '--', rel], cwd, { env: literalEnv() }) : null;
  if (!listed || listed.status !== 0 || !/^\d+ blob /.test(listed.stdout)) fail(`${file} is not a file at the tip ${tip}`);
  return rel;
}

// The **Suite waiver** (ADR 0349, INV-0274): its kinds, in the order the `**Waived:**` line holds them, and how the waived run ended.
const WAIVER_KINDS = ['ship', 'review'];
const WAIVER_ENDINGS = ['red', 'denied', 'unfinished'];

// The full commit each kind of waiver in `lines` names, as `{ ship?, review? }`. An entry in any other form waives nothing.
function readWaivers(lines) {
  const entries = (getHeader(lines, 'Waived') || '').split(', ').map((e) => e.match(/^(ship|review) ([0-9a-f]{40,64})$/));
  return Object.fromEntries(entries.filter(Boolean).map((m) => [m[1], m[2]]));
}

// `suite waive <ship|review> <commit>`: the ledger's one waiver of `kind`, beside the `**Degraded:**` bullet that tells people of it, in one
// ledger write. `words` are the operator's own, line breaks folded, and may be blank. The suite record stays as it is.
const verbSuiteWaive = underRunLock(function verbSuiteWaive(root, cwd, kind, sha, { ending, failed, words }) {
  if (!WAIVER_KINDS.includes(kind)) fail(`unknown waiver kind "${kind || ''}" — use ${WAIVER_KINDS.join('|')}`);
  if (!WAIVER_ENDINGS.includes(ending)) fail(`unknown ending "${ending || ''}" — --ending takes ${WAIVER_ENDINGS.join('|')}`);
  if (!sha) fail('suite waive needs a <commit>');
  if (failed.some((file) => /[\r\n]/.test(file))) fail('suite waive: a --failed file must not contain a line break');
  const commit = resolveCommit(sha, cwd);
  if (!commit) fail(`commit "${sha}" does not resolve to a commit in this repository`);
  const lines = readLines(root);
  const waivers = { ...readWaivers(lines), [kind]: commit };
  const value = WAIVER_KINDS.filter((k) => waivers[k]).map((k) => `${k} ${waivers[k]}`).join(', ');
  const said = words.trim().replace(/[\r\n]+/g, ' ');
  const bullet = `${kind} suite waiver for ${commit}: the local full suite ended ${ending}; failed test files: ${failed.join(', ') || 'none known'}; `
    + (said ? `the operator's words: "${said}"` : 'no reason given');
  writeLines(root, insertBullet(withHeader(lines, 'Waived', value), 'Degraded', withDate(localPathScrubber(root)(bullet))));
});

// The commit `branch` resolves to; refuses a branch that resolves to none.
function tipOf(g, branch) {
  const tip = g.commit(branch);
  if (!tip) fail(`branch "${branch}" does not resolve to a commit`);
  return tip;
}

// How many runs of `kinds` the trace `events` record as failed at `sha`.
const failedRuns = (events, sha, kinds) => events.filter((e) => kinds.includes(e.run) && e.sha === sha && e.outcome === 'fail').length;

// The refusal text of a red record, with each route's reason.
// A reason can name a changed path, which can hold a line break, so it is shown through `visible`.
const redRefusal = (why) => `suite record is red, not green (${visible(why)}) — not reusable`;

// INV-0017's reuse rule: a green suite record is reusable on the exact commit it was recorded on, and
// only where the run trace backs it (the latest full `run` line there reads `pass` and `clean`).
// No slice store commits its own records on the scope branch (ADR 0110), so a commit since the record
// can change what a suite run exercises. The exceptions are the carries of `carryRefusal`: a Markdown-only range (ADR 0128), a range of
// Markdown and test files a file run passed, and a range a passing selector run covered (ADR 0313). A red record at the tip, or at an
// ancestor of it followed by Markdown-only commits, is the rerun's (ADR 0172, ADR 0189): see `reusableOnRerun`. Every reader refuses where a
// failed run whose commit could not be read stands after the record (triage #265). Reads via `fail()` (a thrown refusal, exit 1) for
// "not reusable" — the same channel every other verb already uses to report a no — and prints `reusable` (exit 0) when it is.
// Where no route accepts, a ship **Suite waiver** for exactly the tip does (`shipWaiverHolds`): the printed line names it as the reason, and
// nothing is written. Where none of these accepts and the caller gives `base`, a **Markdown-only scope** does (`markdownOnlyRefusal`,
// ADR 0364): the line says that no full run is needed, and nothing is written. Returns whether it wrote the `Suite` header.
function verbSuiteReusable(cwd, root, branch, base) {
  const g = gitReads(cwd);
  try {
    return reusableEvidence(g, root, branch);
  } catch (e) {
    const tip = e.isRefusal ? g.commit(branch) : null;
    if (tip && shipWaiverHolds(root, tip)) {
      console.log(`reusable: ship suite waiver for ${tip}, no passing run`);
      return;
    }
    if (!tip || !base) throw e;
    const why = markdownOnlyRefusal(g, root, branch, tip, base);
    if (why) fail(`${e.message}; the scope is no scope that changed only Markdown: ${visible(why)}`);
    console.log('no full run needed: only Markdown changed');
  }
}

// ADR 0364: whether the scope needs no full run because its whole range, from its range base to `tip`, changed only Markdown. Null where
// it holds, or the first condition that fails. No named check stands at either end, the current suite record is absent, of the retired kind, or
// green at an ancestor of the tip, and no run stands against the tip: one recorded there, or one of unreadable commit after the
// last passing full run (INV-0009).
function markdownOnlyRefusal(g, root, branch, tip, base) {
  const from = rangeBase(g, root, branch, base);
  const paths = g.changed(from, tip);
  if (!paths) return `git could not list the paths changed since the range base ${from}`;
  if (!paths.length) return `the scope changed no path since its range base ${from}`;
  const changed = markdownPathsRefusal(g, from, tip, paths);
  if (changed) return changed;
  const [before, after] = [from, tip].map((commit) => g.fileAt(commit, VERIFICATION));
  if (before === null || after === null) return 'git could not read the verification configuration';
  if ([before, after].some((text) => namedChecksOf(text).state !== 'none')) return `${VERIFICATION} names CI checks`;
  const raw = getHeader(readLines(root), 'Suite');
  const m = parseSuiteRecord(raw);
  if (raw && !m) return 'the suite record is unreadable';
  if (m && !m.kind) {
    if (m.result !== 'green') return `the suite record @ ${m.sha} is ${m.result}`;
    const no = notAncestorReason(g, m.sha, tip, `the green suite record @ ${m.sha} is not an ancestor of the tip`);
    if (no) return no;
  }
  const events = readEvidenceRuns(root);
  const against = tipRunRefusal(events, tip);
  if (against) return against;
  const passed = events.findLastIndex((e) => e.run === 'full' && e.outcome === 'pass');
  return unknownAfter(events, passed) ? 'a run whose commit could not be read did not pass, and no full run passed after it' : null;
}

// Whether a ship waiver stands in for the evidence the suite record at `tip` lacks (ADR 0349, INV-0274): the waiver names exactly
// `tip`, the record is readable, and it is no record review invalidated for an unresolved defect that still stands.
function shipWaiverHolds(root, tip) {
  const lines = readLines(root);
  if (readWaivers(lines).ship !== tip) return false;
  const raw = getHeader(lines, 'Suite');
  if (!raw) return true;
  const m = parseSuiteRecord(raw);
  return Boolean(m) && !(m.result === 'none' && m.sha === tip && readBullets(lines, 'Unresolved').length);
}

// The routes a passing run takes to `reusable`, as `verbSuiteReusable` states them.
function reusableEvidence(g, root, branch) {
  const raw = getHeader(readLines(root), 'Suite');
  const m = parseSuiteRecord(raw);
  if (raw && !m) fail(`unreadable suite record: ${raw}`);
  // ADR 0182: a passing full-suite run at the exact tip meets the gate, whoever wrote it. A record at the tip that is not
  // green decides on its own below, so a red record there stays the rerun's (ADR 0172). An accepted run becomes the record,
  // so `get suite` names the commit the gate passed on (ADR 0186).
  const exactTip = g.commit(branch);
  if (exactTip && (!m || m.sha !== exactTip || m.result === 'green')) {
    if (passedAtTip(readEvidenceRuns(root), exactTip)) {
      const value = `green @ ${exactTip}`;
      if (raw !== value) upsertHeader(root, 'Suite', value);
      console.log('reusable');
      return raw !== value;
    }
  }
  if (!raw) fail('no suite record to reuse');
  const { result, sha: recordedSha, kind } = m;
  if (kind) fail(`suite record carries the kind "${kind}", which this release no longer makes and which backs nothing — not reusable`);
  if (result === 'red') {
    const why = reusableOnRerun(g, root, branch, recordedSha);
    if (why) fail(redRefusal(why));
    console.log('reusable');
    return;
  }
  if (result !== 'green') fail(`suite record is ${result}, not green — not reusable`);
  const tip = tipOf(g, branch);
  // The run trace backs the record (ADR 0117, INV-0017): the latest full `run` record at the recorded commit, compared
  // against the full sha, must read `pass` and `clean`.
  // simplicity: exact full-sha match, so an abbreviated sha in a trace record never backs reuse; upgrade: prefix match if a writer abbreviates
  const events = readEvidenceRuns(root);
  const backing = lastFullAt(events, recordedSha);
  if (backing < 0) fail(`no full run recorded at ${recordedSha} in the run trace — not reusable`);
  const { outcome: result2, state: tree } = events[backing];
  if (result2 !== 'pass' || tree !== 'clean') fail(`latest full run at ${recordedSha} is ${result2} on a ${tree} tree — not reusable`);
  if (unknownAfter(events, backing)) fail(`a run whose commit could not be read failed after the record @ ${recordedSha} — not reusable`);
  if (tip !== recordedSha) {
    const why = carryRefusal(g, recordedSha, tip, events);
    if (why) fail(`suite record @ ${recordedSha} predates tip ${tip}: ${visible(why)} — not reusable`);
  }
  console.log('reusable');
}

// ADR 0172, ADR 0313: a red record at commit R is reusable once the ledger's `Failed` record names exactly one failing test file for
// R, the ledger records one rerun of that file for R, exactly one full run at R failed, and the file alone passed (and never failed)
// on a clean tree there after the failed full run. A full run that names no failing file stays red. No run of a
// whole or wider kind is needed.
// R is the tip, or (ADR 0189) an ancestor of it where every path changed since R passes the Markdown-only rule at the tip.
// Returns the reason the route refuses, or null where it accepts.
function reusableOnRerun(g, root, branch, recordedSha) {
  const tip = tipOf(g, branch);
  const events = readEvidenceRuns(root);
  if (tip !== recordedSha) {
    const no = notAncestorReason(g, recordedSha, tip, 'the failed run is neither at the tip nor an ancestor of it');
    if (no) return no;
    const since = g.changed(recordedSha, tip);
    if (!since) return 'git could not list the paths changed since the failed run';
    const why = markdownRefusal(g, recordedSha, tip, events, since);
    if (why) return `the failed run predates the tip and ${why}`;
  }
  const raw = getHeader(readLines(root), 'Rerun');
  const rm = raw && raw.match(/^(\S+) @ (\S+) (\S+)$/);
  if (!rm || rm[2] !== recordedSha) return 'no rerun recorded for the failed run\'s commit';
  const named = failedRecord(root);
  if (!named || named.sha !== recordedSha) return 'the failed run names no failing test file: no failed record for its commit';
  if (named.files.length !== 1 || named.files[0] !== rm[1]) return `the failed run names ${named.files.length} failing test files, the rerun covers exactly the one it records`;
  const at = events.filter((e) => e.sha === recordedSha);
  const failed = failedRuns(at, recordedSha, ['full']);
  if (failed !== 1) return `${failed} failed full runs at the failed run's commit, the rerun covers exactly one`;
  const file = rootRelative(rm[1], g.top);
  const ofFile = (e) => {
    if (e.run !== 'path') return false;
    const files = pathRunFiles(g, e);
    return files.length === 1 && files[0] === file;
  };
  // Only a run at the tree root counts as the rerun (ADR 0232): a record with no directory reads as not at the root.
  const isAlone = (e) => ofFile(e) && dirOf(e) === '.';
  const other = at.find((e) => e.run === 'path' && e.outcome === 'fail' && !ofFile(e));
  if (other) return 'a file run of another test file at the failed run\'s commit failed';
  // The file then passed: only runs the trace records after the failed full run count.
  const failedFull = at.findIndex((e) => e.run === 'full' && e.outcome === 'fail');
  if (at[failedFull].beforeAdopt) return 'the failed full run was made before the adopt';
  const failedAt = events.indexOf(at[failedFull]);
  const after = at.slice(failedFull + 1);
  const alone = after.filter(isAlone);
  if (!alone.length) return `no run of ${rm[1]} alone recorded at the failed run's commit after the failed full run`;
  if (after.filter(ofFile).some((e) => e.outcome !== 'pass' || e.state !== 'clean')) return `a run of ${rm[1]} alone at the failed run's commit after the failed full run failed or ran on a dirty tree`;
  if (unknownAfter(events, failedAt)) return 'a run whose commit could not be read failed after the failed full run';
  return null;
}

// The ledger's `**Failed:**` record, `<file>... @ <sha>`, as `{ files, sha }`, or null where it is absent or unreadable.
function failedRecord(root) {
  const raw = getHeader(readLines(root), 'Failed');
  const m = raw && raw.match(/^(.+?) @ (\S+)$/);
  return m ? { files: m[1].split(' ').filter(Boolean), sha: m[2] } : null;
}

// Whether the trace `events` hold a passing `path` run of `file` on a clean tree at commit `at`, made from the tree root.
function pathRunPassed(g, events, at, file) {
  return pathRunPassIndex(g, events, at, file) >= 0;
}

// The trace position of the first such passing run of `file` at commit `at`, or -1.
function pathRunPassIndex(g, events, at, file) {
  return events.findIndex((e) => e.run === 'path' && e.sha === at && e.outcome === 'pass' && e.state === 'clean'
    && dirOf(e) === '.'
    && filesOf(e).map((p) => rootRelative(p, g.top)).includes(file));
}

// `suite failed <test-file>...` (ADR 0237, ADR 0313): the ledger's one `**Failed:**` record, `<file>... @ <tip>`, naming the test files
// a full run at the tip failed in, with the tip the checkout's HEAD. Each file is reduced to a root-relative path that is a
// blob at the tip. A record for another tip is replaced. Returns the recorded paths.
function verbSuiteFailed(cwd, root, files) {
  if (!files.length) fail('suite failed needs at least one <test-file>');
  if (files.some((f) => !f || /\s/.test(f))) fail('suite failed: each test file names one token');
  const tip = resolveCommit('HEAD', cwd);
  if (!tip) fail('HEAD does not resolve to a commit in this repository');
  const rels = [...new Set(files.map((file) => tipBlob(cwd, file, tip)))];
  upsertHeader(root, 'Failed', `${rels.join(' ')} @ ${tip}`);
  return rels;
}

// `suite rerun <test-file> <triage-ref>` (ADR 0172): the ledger's one `**Rerun:**` record, `<file> @ <tip> <ref>`, with the
// tip the checkout's HEAD. A tip that already carries a record refuses a second; a record for another tip is replaced.
function verbSuiteRerun(cwd, root, file, ref) {
  if (!file || !ref) fail('suite rerun needs a <test-file> and a <triage-ref>');
  if (/\s/.test(file) || /\s/.test(ref)) fail('suite rerun: the test file and the triage record each name one token');
  const tip = resolveCommit('HEAD', cwd);
  if (!tip) fail('HEAD does not resolve to a commit in this repository');
  file = tipBlob(cwd, file, tip);
  const raw = getHeader(readLines(root), 'Rerun');
  const rm = raw && raw.match(/^\S+ @ (\S+) \S+$/);
  if (rm && rm[1] === tip) fail(`the ledger already records a rerun for ${tip}: ${raw}`);
  upsertHeader(root, 'Rerun', `${file} @ ${tip} ${ref}`);
}

// The root-relative paths changed from `from` to `to`, renames split into both sides and deletions included, or
// null where git cannot list them. `diff.relative` is forced off so a subdirectory's cwd never narrows or rebases
// the list (triage #1004, #1015).
function changedPaths(cwd, from, to) {
  const diff = gitSpawn(['-c', 'diff.relative=false', 'diff', '--name-only', '--no-renames', '-z', from, to], cwd);
  return diff.status === 0 ? diff.stdout.split('\0').filter(Boolean) : null;
}

// The git reads of one `suite reusable` or `base resolve` call, each asked of git once per call: the commit a ref resolves to,
// a file's text at a commit, whether a file exists at a commit, the paths changed between two commits, whether one commit is an ancestor of another, and the tree
// root. No such call writes to the repository, so a repeated read has the first one's answer.
function gitReads(cwd) {
  const memo = new Map();
  const once = (key, read) => {
    if (!memo.has(key)) memo.set(key, read());
    return memo.get(key);
  };
  return {
    cwd,
    commit: (ref) => once(`commit ${ref}`, () => resolveCommit(ref, cwd)),
    fileAt: (commit, rel) => once(`file ${commit} ${rel}`, () => fileAt(commit, rel, cwd)),
    exists: (commit, rel) => once(`exists ${commit} ${rel}`, () => existsAt(commit, rel, cwd)),
    changed: (from, to) => once(`changed ${from} ${to}`, () => changedPaths(cwd, from, to)),
    // true or false for git's answer (exit 0 or 1); the git error's text, a string, for any other exit.
    ancestry: (a, b) => once(`ancestor ${a} ${b}`, () => {
      const r = gitSpawn(['merge-base', '--is-ancestor', a, b], cwd);
      if (r.status === 0) return true;
      if (r.status === 1) return false;
      return `could not tell whether ${a} is an ancestor of ${b}: ${(r.stderr || '').trim() || `git exited ${r.status}`}`;
    }),
    top: lazyToplevel(cwd),
  };
}

// ADR 0175, ADR 0313: under the tip's complete-selector declaration, a green record at `from` carries to `to` when a passing
// clean selector run at the tip named every changed path itself (`test selector --since`). A directory the run named covers no file
// under it. `why` names the path the file carry could not take. Returns the reason it fails, or null where the carry holds. Judged
// from the record's own commit only; nothing is written.
function selectorRefusal(g, from, to, events, paths, config, why) {
  const declared = completeSelector(config);
  if (!declared) return `${why}, and ${VERIFICATION} carries no complete-selector declaration`;
  if (!declared.command || !declared.command.includes('{paths}')) return `${why}, and the verification configuration declares the selector complete but its selector command takes no {paths}`;
  // A listed path covers itself and every path under it, a trailing `/` being optional.
  const own = declared.files.map((f) => path.posix.normalize(f).replace(/\/$/, ''));
  const sel = paths.find((p) => own.some((f) => p === f || p.startsWith(`${f}/`)));
  if (sel) return `${sel} is a selector file`;
  const red = failedRunAt(events, to);
  if (red) return `a ${red.run} run at the tip failed`;
  const at = events.filter((e) => e.run === 'selector' && e.sha === to);
  if (!at.length) return `${why}, and no selector run is recorded at the tip`;
  const { outcome: result, state: tree } = at[at.length - 1];
  if (result !== 'pass' || tree !== 'clean') return `the latest selector run at the tip is ${result} on a ${tree} tree`;
  return coverageRefusal(g, paths, at);
}

// Whether one passing clean selector run among `at` (a tip's selector runs) covers every path in `paths`: null where one
// does, or the reason none does. Coverage counts only runs after the last failed selector run in `at`.
function coverageRefusal(g, paths, at) {
  const top = g.top;
  const lastFail = at.map((e) => e.outcome).lastIndexOf('fail');
  const good = at.slice(lastFail + 1).filter((e) => e.outcome === 'pass' && e.state === 'clean');
  let sawSet = false;
  for (const e of good) {
    const set = new Set(filesOf(e).map((p) => rootRelative(p, top)).filter((p) => p !== null));
    if (!set.size) continue;
    sawSet = true;
    // Only the path itself covers: a selector may reach fewer tests for a directory than for a file under it.
    if (paths.every((c) => set.has(c))) return null;
  }
  if (top.failed) return 'git could not find the repository root to resolve a recorded path';
  return sawSet ? 'the selector run at the tip covered fewer paths than changed since' : 'the selector run at the tip carries no recorded path set';
}

// The root-relative test files a `path` run record names, each resolved against the directory the run was made in: none where that
// directory lies outside the tree. A record with no directory reads root-relative.
function pathRunFiles(g, e) {
  const raw = dirOf(e);
  const dir = raw === undefined ? null : rootRelative(raw, g.top);
  if (raw !== undefined && dir === null) return [];
  return filesOf(e)
    .map((p) => rootRelative(dir && !/^([\\/]|[A-Za-z]:[\\/])/.test(p) ? path.posix.join(dir, p.replace(/\\/g, '/')) : p, g.top))
    .filter((p) => p !== null);
}

// ADR 0128, ADR 0189, ADR 0313: the carry ladder. A green record at `from` covers `to` when `from` is an ancestor of `to`, the run
// configuration agrees at both (ADR 0230), and the paths changed between them take one rung. Every path Markdown and none a test
// path: `markdownRefusal` (no run needed). Every path Markdown or a test-path file that exists at `to` and that a `path` run record of the
// trace names at an earlier commit (a file run ran it by name, which a helper is not, and a `--listed` record or an older release's `--since` record names no file): a passing clean `--listed` run of those test files at `to` (ADR 0358). Any
// other path (code, a deleted or renamed-away test file, a helper): a passing clean selector run over the paths at `to` under the
// declared complete selector (`selectorRefusal`). Returns the reason the carry fails, or null when it holds.
function carryRefusal(g, from, to, events) {
  const no = notAncestorReason(g, from, to, 'it is not an ancestor of the tip');
  if (no) return no;
  const paths = g.changed(from, to);
  if (!paths) return 'git could not list the paths changed since';
  const config = g.fileAt(to, VERIFICATION);
  if (config === null) return 'git could not read the tip\'s verification configuration';
  if (paths.includes(VERIFICATION)) {
    const changed = configRefusal(g, from, to, config);
    if (changed) return changed;
  }
  // The files a file run ran by name before the carry run: a record at the tip is the carry run itself, and a `--listed`
  // record, or an older release's `--since` record (each holds `since`), lists every changed test-path file, a helper included, so neither names a file.
  const named = new Set(events.filter((e) => e.run === 'path' && e.sha !== to && e.since === undefined).flatMap((e) => pathRunFiles(g, e)));
  const isFile = (p) => isTestPath(config, p) && g.exists(to, p) === true && named.has(p);
  const left = paths.find((p) => !(p.endsWith('.md') && !isTestPath(config, p)) && !isFile(p));
  if (left === undefined) {
    const files = paths.filter(isFile);
    return files.length ? fileCarryRefusal(g, to, events, files) : markdownRefusal(g, from, to, events, paths);
  }
  return selectorRefusal(g, from, to, events, paths, config, `${left} changed since and is not Markdown or a test file a file run named`);
}

// The carry of a delta of Markdown and named test files: null where a passing clean `--listed` run of each of `files` stands at `to` and
// no run there failed or reads unknown, else the reason. A `path` record without `since` can come from a run of single cases, so it
// backs no file here (ADR 0358).
function fileCarryRefusal(g, to, events, files) {
  const why = tipRunRefusal(events, to);
  if (why) return why;
  const listed = events.filter((e) => e.since !== undefined);
  const missing = files.find((f) => !pathRunPassed(g, listed, to, f));
  return missing ? `no passing clean \`--listed\` run of ${missing} from the tree root at the tip` : null;
}

// The Markdown-only rule over `paths`, changed from `from` to `to`: null where it holds, or the reason it fails.
function markdownRefusal(g, from, to, events, paths) {
  return markdownPathsRefusal(g, from, to, paths) || tipRunRefusal(events, to);
}

// The part of that rule the paths and the run configuration decide, whatever runs are recorded.
function markdownPathsRefusal(g, from, to, paths) {
  const other = paths.find((p) => !p.endsWith('.md'));
  if (other) return `${other} changed since and is not Markdown`;
  // The test paths come from the tip commit, never a working tree; no file there means the defaults.
  const config = g.fileAt(to, VERIFICATION);
  if (config === null) return 'git could not read the tip\'s verification configuration';
  if (paths.includes(VERIFICATION)) {
    const changed = configRefusal(g, from, to, config);
    if (changed) return changed;
  }
  const test = paths.find((p) => isTestPath(config, p));
  return test ? `${test} is a test path` : null;
}

// The reason the runs recorded at commit `to` refuse a carry, or null: a failed full, path, or selector run there is never hidden by
// a later pass, and a latest run reading unknown refuses. No recorded run, or a passing run on a dirty tree, refuses nothing.
function tipRunRefusal(events, to) {
  const red = failedRunAt(events, to);
  if (red) return `a ${red.run} run at the tip failed`;
  const at = events.filter((e) => RUN_KINDS.includes(e.run) && e.sha === to);
  if (at.length && at[at.length - 1].outcome === 'unknown') return `the latest ${at[at.length - 1].run} run at the tip is unknown`;
  return null;
}

// `**Base:**` records the remote base tip the base step merged into the scope branch
// (`references/scope-branch.md` `## Bringing the scope branch to base`). `base resolve` prints the scope's
// range base (`## The scope's range base`): the newer of `merge-base(base, branch)` and the recorded tip,
// where the recorded tip counts only when it resolves and is an ancestor of the branch. Two candidates
// where neither holds the other, or no usable record, print the merge-base. Like `suite set`, `base set`
// records the resolved full commit and refuses a value that resolves to none.
function verbBaseSet(cwd, root, sha) {
  if (!sha) fail('base set needs a <sha>');
  const commit = resolveCommit(sha, cwd);
  if (!commit) fail(`sha "${sha}" does not resolve to a commit in this repository`);
  upsertHeader(root, 'Base', commit);
}

// The scope's range base: what `base resolve` prints. Refuses where the branch or the merge-base does not resolve.
function rangeBase(g, root, branch, base) {
  const tip = g.commit(branch);
  if (!tip) fail(`branch "${branch}" does not resolve to a commit`);
  // Never the tag of the base branch's name, which git resolves first.
  const found = gitSpawn(['merge-base', '--end-of-options', typedBase(g.cwd, base, 'base resolve'), tip], g.cwd);
  const mb = found.status === 0 ? found.stdout.trim() : '';
  if (!mb) fail(`no merge-base of "${base}" and "${branch}"`);
  const raw = getHeader(readLines(root), 'Base');
  const rec = raw ? g.commit(raw) : null;
  let out = mb;
  if (rec && ancestorOrRefuse(g, rec, tip) && ancestorOrRefuse(g, mb, rec)) out = rec;
  return out;
}

function verbBaseResolve(cwd, root, branch, base) {
  console.log(rangeBase(gitReads(cwd), root, branch, base));
}

function verbGet(root, field) {
  if (field === 'slices') {
    // The read half of `slice`: every table row as tab-separated
    // id/issue/title/type/depends-on/status/range, one line per slice.
    const lines = readLines(root);
    for (const i of tableRowIndexes(lines)) {
      const cells = splitRow(lines[i]);
      if (cells.length !== 7) fail(`slice row does not carry the 7 ledger columns: ${lines[i].trim()}`);
      console.log(cells.join('\t'));
    }
    return;
  }
  const bulletFields = { unresolved: 'Unresolved', degraded: 'Degraded', deferred: 'Deferred', related: 'Related', minors: 'Minors' };
  if (bulletFields[field]) {
    // The read half of `unresolved add`/`degraded add`/`deferred add`/`related add`: every bullet, one per line, so a
    // caller (`/superdev:submit-pr`'s gate and its pull-request body step) never has to split a joined
    // string back apart — a bullet containing a comma stays intact this way, unlike `status`'s
    // `, `-joined line.
    const lines = readLines(root);
    for (const b of readBullets(lines, bulletFields[field])) console.log(b);
    return;
  }
  if (field === 'denials') {
    // The count half of `degraded add-denial`: how many denied verification dispatches this run has
    // absorbed, which is what an unattended run caps at two (ADR 0041). A ledger with no `**Degraded:**`
    // line, or one carrying only the other degraded shape, counts zero. The count starts after the last
    // `degraded reset-denials` marker, so a reset returns the budget without removing a bullet (ADR 0044).
    console.log(String(denialCount(root)));
    return;
  }
  if (field === 'suite') {
    // The read half of `suite set`: `<result> <sha>`, with a trailing ` whole` when the record carries
    // that kind, or nothing on a ledger with no record — never the "absent" token the other header
    // fields print, because a caller (`references/test-selection.md`'s carry run) tests for output at all rather than
    // parsing a sentinel value.
    const v = getHeader(readLines(root), 'Suite');
    if (v === null) return;
    const m = v.match(/^(\S+) @ (\S+)(?: (whole))?$/);
    console.log(m ? `${m[1]} ${m[2]}${m[3] ? ' whole' : ''}` : v);
    return;
  }
  if (field === 'failed') {
    // The read half of `suite failed`: `<file>... @ <sha>`, the test files a failed full run at `<sha>` failed in, or
    // nothing on a ledger with no record, as `get suite` prints (`references/test-selection.md`'s `## The carry run`).
    const rec = failedRecord(root);
    if (rec) console.log(`${rec.files.join(' ')} @ ${rec.sha}`);
    return;
  }
  if (field === 'waived') {
    // The read half of `suite waive`: the line's value, or nothing on a ledger with no waiver, as `get suite` prints.
    const v = getHeader(readLines(root), 'Waived');
    if (v !== null) console.log(v);
    return;
  }
  if (field === 'step') {
    console.log(getHeader(readLines(root), 'Step') || 'none');
    return;
  }
  if (field === 'tier') {
    console.log(tierField(readLines(root)));
    return;
  }
  const names = { stage: 'Stage', branch: 'Branch', anchor: 'Anchor', 'built-at-lite': 'Built at lite', docs: 'Docs', pr: 'PR', reviewed: 'Reviewed', covered: 'Covered', revision: 'Revision', revisions: 'Revisions', revised: 'Revised' };
  const name = names[field];
  if (!name) fail(`unknown field "${field}" — use ${GET_FIELDS.join('|')}`);
  const v = getHeader(readLines(root), name);
  console.log(v === null ? 'absent' : v);
}

// `state` prints every field `get` knows in one read: each value is what `get <field>` prints for it, captured from
// `verbGet` itself, so the two cannot drift. A slice row that does not carry the 7 columns is named under `malformed`
// and every other row and field still prints. List fields stay arrays in `--json`, `failed` as the failed test files; the others are one string.
// `GET_FIELDS` is the one field list: `get`'s refusal names it and `state` reads each member.
const GET_FIELDS = ['stage', 'step', 'branch', 'anchor', 'tier', 'built-at-lite', 'docs', 'pr', 'reviewed', 'covered', 'slices', 'unresolved', 'degraded', 'deferred', 'related', 'minors', 'denials', 'suite', 'failed', 'waived', 'revision', 'revisions', 'revised'];
const STATE_LISTS = ['unresolved', 'degraded', 'deferred', 'related', 'minors', 'failed'];
function verbState(root, json) {
  const read = (field) => {
    const out = [];
    const orig = console.log;
    console.log = (s) => out.push(String(s));
    try {
      verbGet(root, field);
    } finally {
      console.log = orig;
    }
    return out;
  };
  const state = {};
  const malformed = [];
  const lines = readLines(root);
  const rows = [];
  for (const i of tableRowIndexes(lines)) {
    const cells = splitRow(lines[i]);
    if (cells.length !== 7) malformed.push(lines[i].trim());
    else rows.push(cells.join('\t'));
  }
  for (const f of GET_FIELDS) {
    if (f === 'slices') state[f] = rows;
    else if (STATE_LISTS.includes(f)) state[f] = read(f);
    else state[f] = read(f).join('\n');
  }
  if (malformed.length) state.malformed = malformed;
  if (json) {
    // `failed` is the array of failed test files; the `@ <sha>` part stays in `get failed` and in the text `state` output, with no key of its own in the object.
    const failedFiles = (state.failed[0] || '').split(' @ ')[0].split(' ').filter(Boolean);
    console.log(JSON.stringify({ ...state, failed: failedFiles }, null, 2));
    return;
  }
  const text = [];
  for (const [f, v] of Object.entries(state)) {
    if (Array.isArray(v)) text.push(`${f}:`, ...v.map((x) => (f === 'malformed' ? `  malformed slice row: ${x}` : `  ${x}`)));
    else text.push(v === '' ? `${f}:` : `${f}: ${v}`);
  }
  console.log(text.join('\n'));
}

module.exports = {
  verbState, verbSuite, verbSuiteWaive, readWaivers, verbSuiteRerun, verbSuiteFailed, verbSuiteReusable, verbBaseSet, verbBaseResolve, verbGet,
  VERIFICATION, RUN_KINDS, gitReads, rangeBase, failedRuns, failedRecord, pathRunPassed, pathRunPassIndex, lastFullAt, unknownAfter, parseSuiteRecord, ancestorOrRefuse,
};
