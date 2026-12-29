'use strict';

// handover.js: the `handover` verb, which puts a run's scope branch and integration branch on the remote in one call (ADR 0354).

const path = require('path');
const { localRead, refuseKilled } = require('./git-spawn.js');
const { fail } = require('./refusal.js');
const { takeOption, takeRootOption } = require('./options.js');
const { readLines, getHeader } = require('./ledger.js');
const { gitCall } = require('./push.js');

function parseArgs(args) {
  const opts = {};
  const flags = { '--root': 'root', '--remote': 'remote', '--base': 'base' };
  const ownFlag = (v) => Object.hasOwn(flags, v);
  const rest = [...args];
  while (rest.length) {
    const flag = rest[0];
    if (!ownFlag(flag)) fail(`handover: unrecognized argument "${flag}"`);
    opts[flags[flag]] = flag === '--root' ? takeRootOption(rest, 'handover: ') : takeOption(rest, flag, 'handover: ', ownFlag);
  }
  for (const flag of ['--root', '--base']) if (opts[flags[flag]] === undefined) fail(`handover needs ${flag} <value>`);
  return opts;
}

// The commit `refs/heads/<branch>` itself names, or null. `for-each-ref` reads no other namespace, where `rev-parse`
// would fall back to a tag or remote-tracking ref of that spelling.
function localTip(cwd, branch) {
  const ref = `refs/heads/${branch}`;
  const listed = localRead(['for-each-ref', '--format=%(objectname) %(refname)', ref], cwd);
  refuseKilled('for-each-ref', listed);
  const line = (listed.stdout || '').split('\n').find((l) => l.slice(l.indexOf(' ') + 1) === ref);
  return line ? line.slice(0, line.indexOf(' ')) : null;
}

function verbHandover(cwd, args) {
  const { root, remote } = parseArgs(args);
  const branch = getHeader(readLines(root), 'Branch');
  if (!branch) fail(`handover: the ledger under ${root} carries no **Branch:** line`);
  const branches = [branch];
  const integration = `integration/${path.basename(path.resolve(cwd, root))}`;
  if (localTip(cwd, integration)) branches.push(integration);
  for (const name of branches) {
    const ref = `refs/heads/${name}`;
    const pushed = gitCall(['push', '-u', '--end-of-options', remote, `${ref}:${ref}`], cwd, true);
    console.log(`${pushed.status === 0 ? 'pushed' : 'push-failed'} ${name}`);
    if (pushed.status !== 0) process.exitCode = 3;
  }
}

module.exports = { verbHandover };
