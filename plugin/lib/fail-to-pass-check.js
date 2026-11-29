'use strict';

// fail-to-pass-check.js: the `fail-to-pass-check` verb, a commit range's mechanical fail-to-pass verdict read from the run trace and
// git, with no test run and no write (ADR 0261, INV-0117, INV-0195, INV-0196).

const fs = require('fs');
const path = require('path');
const { fail } = require('./refusal.js');
const { drivePath } = require('./drive-path.js');
const { gitSpawn, resolveCommit, fileAt } = require('./git-spawn.js');
const { isTestPath } = require('./verification.js');
const { readRunTrace, sliceOf, windowIndexes, traceFlags } = require('./trace-window.js');
const { netChanges } = require('./untraced.js');
const { outcomeOf } = require('./fail-to-pass.js');
const { traceField, encodePaths } = require('./trace-log.js');

// The verdicts, a closed set the reviewer prose reads (`references/fail-to-pass.md`):
//   fail-to-pass <range> <command>      the latest deciding outcome line covering the range reads fail-to-pass (settled-from-trace included)
//   pass-to-pass <range> <command>      it reads pass-to-pass, and no later fail-to-pass line closes it
//   closed <closing-range> <command>    it reads pass-to-pass, and a later overlay line (its reason ends `tests-from=<fix-base>..<fix-tip>`) over the same
//                                       resolved base and tip reads fail-to-pass; with --window the closing line may sit in a later window of the slice.
//                                       Overlay lines decide no other verdict and are never behind lines
//   unknown <reason> [<range> <command>]  only unknown lines cover the range, or a gap: `no-trace`, `no-change`
//   behind <outcome> <line-range> <files> <command>
//                                       no outcome line sits at the range's tip, and the latest fail-to-pass or pass-to-pass line whose tip is
//                                       an earlier commit of the range (the range's base or a descendant of it; the line's base the range's base
//                                       or an ancestor of it) has no test-path change
//                                       after it (a rename out of the test paths counts as one): <files> are the paths the first-parent,
//                                       non-merge commits after its tip change, one comma-separated token, `-` where none; an unknown
//                                       line never yields it.
//                                       It reads `behind closed <closing-range> <files> <command>` where a later overlay line over that line's own
//                                       range reads fail-to-pass
//   missing                             the range changes a test-path file, not only by deletion, and another file, and no outcome line covers it
//                                       and no line is behind it
//   test-only                           the range changes only test-path files, and no outcome line covers it and no line is behind it
//   no-test-change                      it changes other files and no test-path file, or deletes test-path files only, and no outcome line covers it and no line is behind it
// An outcome line covers the range when its tip is the range's tip and its base is the range's base or an ancestor of it, so an
// outcome from the slice's base covers a fix cycle's range.

function verbFailToPassCheck(cwd, args) {
  const { flags, positional } = traceFlags('fail-to-pass-check', args, ['--slice', '--window', '--root'], true);
  const root = flags['--root'] === undefined ? undefined : drivePath(flags['--root']);
  const slice = flags['--slice'];
  if (!root) fail('fail-to-pass-check needs --root <run-root>');
  if (!slice) fail('fail-to-pass-check needs --slice <id|scope>');
  if (positional.length !== 1) fail('fail-to-pass-check needs one <base>..<tip> range');
  const range = positional[0];
  if (range.includes('...')) fail(`fail-to-pass-check: "${range}" is a ... range; give <base>..<tip>`);
  const [baseRef, tipRef, ...more] = range.split('..');
  if (!baseRef || !tipRef || more.length) fail(`fail-to-pass-check: "${range}" is no <base>..<tip> range`);
  const base = resolveCommit(baseRef, cwd);
  if (!base) fail(`fail-to-pass-check: "${baseRef}" does not resolve to a commit`);
  const tip = resolveCommit(tipRef, cwd);
  if (!tip) fail(`fail-to-pass-check: "${tipRef}" does not resolve to a commit`);
  const ancestor = (a, b) => a === b || gitSpawn(['merge-base', '--is-ancestor', a, b], cwd).status === 0;
  if (!ancestor(base, tip)) fail(`fail-to-pass-check: "${baseRef}" is not an ancestor of "${tipRef}"`);
  if (!fs.existsSync(path.join(root, 'ledger.md'))) fail(`fail-to-pass-check: "${root}" holds no ledger.md, so it is no run root`);

  const { events } = readRunTrace(root);
  const inWindow = flags['--window'] === undefined ? null : windowIndexes(events, flags['--window'], slice, (m) => fail(`fail-to-pass-check: ${m}`));
  const ofSlice = events.map((e, at) => ({ e, at })).filter(({ e }) => sliceOf(e) === slice);
  const mine = ofSlice.filter(({ at }) => inWindow === null || inWindow.has(at));
  const changes = netChanges(`${base}..${tip}`, cwd, 'fail-to-pass-check');
  if (!mine.length) return console.log(`unknown no-trace: the run trace holds no line of slice ${slice}${inWindow ? ` in window ${flags['--window']}` : ''}`);
  if (!changes.length) return console.log('unknown no-change: the range\'s first-parent commits change no file');

  // Every outcome line of the slice, with its file position and resolved commits. The deciding line comes from the window; a
  // closing line may sit in any later window, so it is searched over the slice's whole trace after the deciding line.
  const resolved = ofSlice
    .map(({ e, at }) => ({ o: outcomeOf(e), at }))
    .filter(({ o }) => o !== null)
    .map(({ o, at }) => ({ ...o, at, b: resolveCommit(o.base, cwd), t: resolveCommit(o.tip, cwd) }));
  // An overlay line, the run that closes a Pass-to-pass finding, carries `tests-from=` in its reason and decides no verdict.
  const isOverlay = (o) => o.reason.split(',').some((r) => r.startsWith('tests-from='));
  const overlays = resolved.filter(isOverlay);
  const all = resolved.filter((o) => !isOverlay(o));
  const closingOf = (d) => overlays.find((o) => o.at > d.at && o.outcome === 'fail-to-pass' && o.b === d.b && o.t === d.t);
  const outcomes = inWindow === null ? all : all.filter((o) => inWindow.has(o.at));
  const covers = (o) => o.t === tip && o.b !== null && ancestor(o.b, base);
  const line = (verdict, o) => console.log(`${verdict} ${o.base}..${o.tip} ${o.command}`);

  const d = outcomes.findLast((o) => (o.outcome === 'fail-to-pass' || o.outcome === 'pass-to-pass') && covers(o));
  if (d) {
    if (d.outcome === 'fail-to-pass') return line('fail-to-pass', d);
    const closing = closingOf(d);
    return closing ? line('closed', closing) : line('pass-to-pass', d);
  }
  const unknown = outcomes.findLast((o) => o.outcome === 'unknown' && covers(o));
  if (unknown) return console.log(`unknown ${unknown.reason} ${unknown.base}..${unknown.tip} ${unknown.command}`);

  const config = fileAt(tip, 'docs/agents/verification.md', cwd);
  if (config === null) fail("fail-to-pass-check: git could not read the tip's verification configuration");
  const isTest = (c) => isTestPath(config, c.path);
  // A rename out of the test paths counts as a test-path change for `behind`: the old path was a test file.
  const touchesTest = (c) => isTest(c) || (c.status === 'renamed' && isTestPath(config, c.from));
  const behindEligible = outcomes.filter((o) => (o.outcome === 'fail-to-pass' || o.outcome === 'pass-to-pass')
    && o.t !== null && o.t !== tip && o.b !== null && ancestor(o.b, base) && ancestor(base, o.t) && ancestor(o.t, tip));
  // Walk from the latest candidate back and stop at the first with no test-path change after it.
  let behind;
  for (let i = behindEligible.length - 1; i >= 0 && !behind; i--) {
    const after = netChanges(`${behindEligible[i].t}..${tip}`, cwd, 'fail-to-pass-check');
    if (!after.some(touchesTest)) behind = { o: behindEligible[i], after };
  }
  if (behind) {
    const { o, after } = behind;
    const files = after.map((c) => c.path);
    const closing = o.outcome === 'pass-to-pass' ? closingOf(o) : undefined;
    const listed = files.length ? traceField(encodePaths(files)) : '-';
    if (closing) return console.log(`behind closed ${closing.base}..${closing.tip} ${listed} ${closing.command}`);
    return console.log(`behind ${o.outcome} ${o.base}..${o.tip} ${listed} ${o.command}`);
  }
  const tests = changes.filter(isTest);
  const others = changes.length - tests.length;
  if (!others) return console.log('test-only');
  if (!tests.length || tests.every((c) => c.status === 'deleted')) return console.log('no-test-change');
  return console.log('missing');
}

module.exports = { verbFailToPassCheck };
