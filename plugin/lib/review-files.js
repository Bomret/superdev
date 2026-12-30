'use strict';

// review-files.js: the `review-files` verb, the split of a scope's changed files between its two reviewers (ADR 0359, INV-0143): one
// `code<TAB><path>` or `test<TAB><path>` line per path the range changes, or `none`. It reads git and writes nothing.

const fs = require('fs');
const path = require('path');
const { fail } = require('./refusal.js');
const { drivePath } = require('./drive-path.js');
const { traceFlags } = require('./trace-log.js');
const { localRead, refuseKilled, resolveCommit, fileAt } = require('./git-spawn.js');
const { testPathPatterns } = require('./verification.js');

const VERIFICATION = 'docs/agents/verification.md';

// `review-files --base <range base> --branch <branch> --root <run-root>`. The branch tip's own test paths decide the kind. A
// git read that fails is refused, so no caller takes part of the list for all of it.
function verbReviewFiles(cwd, args) {
  const { flags } = traceFlags('review-files', args, ['--base', '--branch', '--root']);
  for (const need of ['--base', '--branch', '--root']) if (!flags[need]) fail(`review-files needs ${need} <value>`);
  const root = path.resolve(cwd, drivePath(flags['--root']));
  if (!fs.existsSync(root) || !fs.statSync(root).isDirectory()) fail(`review-files: --root "${root}" is not a directory`);
  const commit = (flag) => resolveCommit(flags[flag], cwd) || fail(`review-files: ${flag.slice(2)} "${flags[flag]}" does not resolve to a commit`);
  const [base, tip] = [commit('--base'), commit('--branch')];
  // Without rename detection a renamed file is a deletion and an addition, so each of its paths has its own line.
  const diff = localRead(['diff', '--name-only', '--no-renames', '--no-relative', '--ignore-submodules=none', '-z', base, tip], cwd, { maxBuffer: Infinity });
  refuseKilled('diff', diff);
  if (diff.status !== 0) fail(`review-files: git cannot list the files ${base}..${tip} changes`);
  const config = fileAt(tip, VERIFICATION, cwd);
  if (config === null) fail(`review-files: git cannot read ${VERIFICATION} at ${tip}`);
  const files = diff.stdout.split('\0').filter(Boolean);
  const broken = files.find((f) => /[\n\r\t]/.test(f));
  if (broken !== undefined) fail(`review-files: the changed path ${JSON.stringify(broken)} holds a line break or a tab, which a line of the list cannot carry; rename it`);
  const patterns = testPathPatterns(config);
  console.log(files.map((f) => `${patterns.some((re) => re.test(f)) ? 'test' : 'code'}\t${f}`).join('\n') || 'none');
}

module.exports = { verbReviewFiles };
