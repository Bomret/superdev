'use strict';

// red-evidence.js: the `red-evidence` verb, the scope review's red-evidence reading (`references/review-scope-mode.md`'s
// `### 4.2 Red evidence`): the ledger's red suite record and the check status of a pull-request head, read and judged without a
// write to the run, the ledger, or git.

const fs = require('fs');
const path = require('path');
const { ciJudgment } = require('./ci.js');
const { fail } = require('./refusal.js');
const { readLines, getHeader } = require('./ledger.js');
const { drivePath } = require('./drive-path.js');
const { traceFlags, readEvidenceRuns } = require('./trace-log.js');
const { gitSpawn } = require('./git-spawn.js');
const { printable, readBack, visible } = require('./printable.js');
const { readLog } = require('./review-log.js');
const { RUN_KINDS, gitReads, failedRuns, failedRecord, pathRunPassIndex, lastFullAt, unknownAfter, parseSuiteRecord, readWaivers, ancestorOrRefuse } = require('./suite-base-get.js');

// The check states that are a red finding of the review. Every other state but `success` is unknown to it, and the merge step judges
// by `ci.js`'s own verdicts (INV-0191).
const RED_STATES = new Set(['failure', 'error', 'timed_out', 'startup_failure']);
// The check name a red local suite result that names no test file has in the review log.
const LOCAL_SUITE = 'local suite';

// The review log's findings about the check `name` at commit `sha`. A damaged log yields none, so it never hides a red result.
function loggedFor(ctx, name, sha) {
  return ctx.logged.filter((f) => f.check === name && f.sha === sha);
}

// The ledger's suite record as `{ result, sha }`, or null where the ledger holds none; refuses an unreadable record.
function suiteRecord(root) {
  const raw = getHeader(readLines(root), 'Suite');
  if (!raw) return null;
  const record = parseSuiteRecord(raw);
  if (!record) fail(`red-evidence: unreadable suite record: ${raw}`);
  return record;
}

// Whether the runs recorded at commit `c` close a red record whose failed test files are `files` (ADR 0313): no failed run at `c`,
// then each failed file passed in a file run from the tree root on a clean tree there, or, for a record naming no file, a passing
// full run on a clean tree there. No run whose commit could not be read failed after that pass (triage #265). A pass the verb
// `scope.js test` reported by reuse is a `path` or `full` pass record like any other. A run whose outcome or tree state reads
// `unknown`, or is missing, is no pass and closes nothing (INV-0009).
function covers(g, events, c, files) {
  if (failedRuns(events, c, RUN_KINDS)) return false;
  if (files.length) {
    const passes = files.map((file) => pathRunPassIndex(g, events, c, file));
    return passes.every((at) => at >= 0) && !unknownAfter(events, Math.min(...passes));
  }
  const at = lastFullAt(events, c);
  if (at < 0) return false;
  return events[at].outcome === 'pass' && events[at].state === 'clean' && !unknownAfter(events, at);
}

// The lines the local suite record raises: `red <sha> files=<failed files>` where the record reads red at the tip or at an ancestor
// of it, or `covered <sha> by <commit>` where a later commit on the tip's ancestry holds the passing runs that close it. The
// `Failed` record names files only where it carries the record's own full SHA. Where it names none, the review log's finding of the
// local suite at that commit does, once the operator named the failing test there. A review waiver for the record's commit prints
// `waived <sha>` in place of the `red` line, which is no finding (ADR 0349, INV-0274).
function localLines(ctx, record) {
  const { g, root, tip } = ctx;
  if (record.result !== 'red') return [];
  if (record.sha !== tip && !ancestorOrRefuse(g, record.sha, tip)) return [];
  const failed = failedRecord(root);
  const recorded = failed && failed.sha === record.sha ? failed.files : [];
  const files = recorded.length ? recorded : [...new Set(loggedFor(ctx, LOCAL_SUITE, record.sha).flatMap((f) => f.files || []))];
  const closer = closerOf(ctx, record.sha, files);
  if (closer) return [coveredLine(record.sha, closer)];
  return [readWaivers(readLines(root)).review === record.sha ? `waived ${record.sha}` : `red ${record.sha} files=${files.map(readBack).join(' ')}`];
}

// `covered <sha> by <commit>`.
const coveredLine = (sha, commit) => `covered ${sha} by ${commit}`;

// The first commit after `from` on the tip's ancestry (parents before children) whose recorded runs close the red commit `from`
// whose failed test files are `files`, or undefined where none does. Refuses where git cannot list the commits.
function closerOf(ctx, from, files) {
  const { g, tip, events } = ctx;
  const list = gitSpawn(['rev-list', '--reverse', '--topo-order', '--ancestry-path', `${from}..${tip}`], g.cwd);
  if (list.status !== 0) fail(`red-evidence: cannot list the commits from ${from} to ${tip}: ${(list.stderr || '').trim() || `git exited ${list.status}`}`);
  return list.stdout.split('\n').filter(Boolean).find((c) => covers(g, events, c, files));
}

// The lines the check status raises. The first is `ci: <red|unknown|green> <sha>`, with the reason where nothing was judged. Then,
// on a head that is the tip or an ancestor of it (INV-0191), each named check that is not green has a line: `ci-failed <check> <link>
// <sha>` for a red one, `ci-covered <check> by <finding> <sha>` for a red one whose finding at that commit the review log holds as
// `fixed` or `accepted`, and `ci-unknown <check> <state> <sha>` for every other. A malformed `## CI` section prints `ci-malformed`
// and no verdict. A head that is no ancestor of the tip says so on its first line and raises nothing.
function ciLines(ctx, head, file) {
  const { g, tip } = ctx;
  let input;
  try {
    input = fs.readFileSync(path.resolve(g.cwd, drivePath(file)), 'utf8');
  } catch (e) {
    fail(`red-evidence: cannot read --ci-file ${file}: ${e.code || e.message}`);
  }
  const judged = ciJudgment(g.cwd, head, input);
  if (judged.malformed) return ['ci-malformed'];
  const checks = judged.checks.map(({ name, reports }) => {
    const red = reports.find((r) => RED_STATES.has(r.state));
    if (red) return { name, kind: 'red', link: red.link };
    const other = reports.find((r) => r.state !== 'success');
    return other || !reports.length ? { name, kind: 'unknown', state: other ? other.state : 'missing' } : { name, kind: 'green' };
  });
  const of = (kind) => checks.filter((c) => c.kind === kind);
  const verdict = of('red').length ? 'red' : of('unknown').length || !checks.length ? 'unknown' : 'green';
  const off = checks.length > 0 && !(judged.at === tip || ancestorOrRefuse(g, judged.at, tip));
  const lines = [printable(`ci: ${verdict} ${visible(judged.at)}${judged.reason ? ' ' + judged.reason : ''}${off ? ' (head is no ancestor of the tip)' : ''}`)];
  if (off) return lines;
  for (const c of of('red')) {
    const closed = loggedFor(ctx, c.name, judged.at).find((f) => f.state === 'fixed' || f.state === 'accepted');
    lines.push(closed ? `ci-covered ${visible(c.name)} by ${closed.id} ${judged.at}` : `ci-failed ${visible(c.name)} ${visible(c.link) || '-'} ${judged.at}`);
  }
  return [...lines, ...of('unknown').map((c) => `ci-unknown ${visible(c.name)} ${visible(c.state)} ${judged.at}`)];
}

// `red-evidence --root <run-root> --branch <branch> [--ci-head <sha> --ci-file <path>]`, run in the scope
// checkout: prints the local suite record's line, the CI lines, and `none` where it read and found no finding: no `red` line, no
// `ci-failed` line, and no `ci-malformed` line (an unread source is never `none`). It prints only `nothing-to-read` where the ledger
// holds no suite record and no CI input is given.
function verbRedEvidence(cwd, args) {
  const { flags } = traceFlags('red-evidence', args, ['--root', '--branch', '--ci-head', '--ci-file']);
  for (const need of ['--root', '--branch']) if (!flags[need]) fail(`red-evidence needs ${need} <value>`);
  if (Boolean(flags['--ci-head']) !== Boolean(flags['--ci-file'])) fail('red-evidence takes --ci-head and --ci-file together or neither');
  const root = path.resolve(cwd, drivePath(flags['--root']));
  const g = gitReads(cwd);
  const tip = g.commit(flags['--branch']);
  if (!tip) fail(`red-evidence: branch "${flags['--branch']}" does not resolve to a commit`);
  const record = suiteRecord(root);
  if (!record && !flags['--ci-head']) {
    console.log('nothing-to-read');
    return;
  }
  const { log } = readLog(root);
  const ctx = { g, root, tip, events: readEvidenceRuns(root), logged: log ? log.findings : [] };
  const lines = [
    ...(record ? localLines(ctx, record) : []),
    ...(flags['--ci-head'] ? ciLines(ctx, flags['--ci-head'], flags['--ci-file']) : []),
  ];
  if (!lines.some((l) => /^(red|ci-failed) /.test(l) || l === 'ci-malformed')) lines.push('none');
  console.log(lines.join('\n'));
}

module.exports = { verbRedEvidence };
