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
const { RUN_KINDS, gitReads, failedRuns, failedRecord, pathRunPassIndex, lastFullAt, unknownAfter, parseSuiteRecord, readWaivers, ancestorOrRefuse } = require('./suite-base-get.js');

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
// `Failed` record names files only where it carries the record's own full SHA. A review waiver for the record's commit prints
// `waived <sha>` in place of the `red` line, which is no finding (ADR 0349, INV-0274).
function localLines(ctx, record) {
  const { g, root, tip } = ctx;
  if (record.result !== 'red') return [];
  if (record.sha !== tip && !ancestorOrRefuse(g, record.sha, tip)) return [];
  const failed = failedRecord(root);
  const files = failed && failed.sha === record.sha ? failed.files : [];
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

// The lines the check status raises: the verdict line `ci: <verdict> <sha>` and, only for a failed verdict on a head that is the
// tip or an ancestor of it (INV-0191), `ci-failed <check> <link> <sha>` per failed named check. A malformed `## CI` section prints
// `ci-malformed` and no verdict. A head that is no ancestor of the tip says so on its verdict line and raises nothing. A failed
// head's checks name no test file, so a later commit on the tip's ancestry whose recorded runs cover a red record with no failed
// file closes them: `covered <sha> by <commit>` replaces the `ci-failed` lines.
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
  const behind = judged.kind === 'failed' && !(judged.at === tip || ancestorOrRefuse(g, judged.at, tip));
  const lines = [printable(`ci: ${judged.kind} ${visible(judged.at)}${judged.reason ? ' ' + judged.reason : ''}${behind ? ' (head is no ancestor of the tip)' : ''}`)];
  if (judged.kind === 'failed' && !behind) {
    const closer = closerOf(ctx, judged.at, []);
    if (closer) lines.push(coveredLine(judged.at, closer));
    else for (const s of judged.standing.filter((x) => x.kind === 'failed')) lines.push(`ci-failed ${visible(s.name)} ${visible(s.link) || '-'} ${judged.at}`);
  }
  return lines;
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
  const ctx = { g, root, tip, events: readEvidenceRuns(root) };
  const lines = [
    ...(record ? localLines(ctx, record) : []),
    ...(flags['--ci-head'] ? ciLines(ctx, flags['--ci-head'], flags['--ci-file']) : []),
  ];
  if (!lines.some((l) => /^(red|ci-failed) /.test(l) || l === 'ci-malformed')) lines.push('none');
  console.log(lines.join('\n'));
}

module.exports = { verbRedEvidence };
