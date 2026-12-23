'use strict';

// consent-terms.js: the terms a quoted consent covers, read from the scope branch's tip, and `consent terms`, the read-only verb that compares them with
// those of the standing quoted consent (ADR 0345, INV-0196, INV-0271). The comparison is of terms, never of documents.

const { fail, readPresent } = require('./refusal.js');
const { takeOption } = require('./options.js');
const { drivePath } = require('./drive-path.js');
const { readConfigDoc } = require('./config-doc.js');
const { postureOf, targetsOf } = require('./deployment-doc.js');
const { namedChecksOf } = require('./verification.js');
const { resolveCommit } = require('./git-spawn.js');
const { readLines, getHeader } = require('./ledger.js');
const { jsonLine } = require('./trace-log.js');
const { quotedState, sealedTrace } = require('./consent.js');

// The anchor's deploy line from the file `--deploy-file` names, on one line: `none` for an anchor with no line, `missing` for a shared anchor that
// lacks this repository's own. The line is store text, so it arrives in a file and never on a command line.
function takeDeploy(args, verb) {
  const file = takeOption(args, '--deploy-file', `${verb}: `);
  if (file === undefined) fail(`${verb} needs --deploy-file <path>, a file holding the anchor's deploy line, none, or missing`);
  const value = readPresent(drivePath(file), 'utf8');
  if (value === null) fail(`${verb}: --deploy-file "${file}" does not exist`);
  if (value.trim() === '') fail(`${verb}: --deploy-file "${file}" is empty`);
  return value.trim().replace(/\s+/g, ' ');
}

// The terms at the tip of the run's scope branch: `{ posture, targets, deploy, checks }`, `targets` a list of `[name, command]`. An absent deployment
// document reads as posture `absent` and no target, and an absent `## CI` section as no named check. A document that cannot be read or
// compared refuses.
function readTerms(cwd, root, deploy, verb) {
  const branch = getHeader(readLines(root), 'Branch');
  const tip = branch ? resolveCommit(`refs/heads/${branch}`, cwd) : null;
  if (tip === null) fail(`${verb}: the scope branch ${branch || '(none in the ledger)'} resolves to no commit`);
  const deployment = readConfigDoc(cwd, 'deployment.md', tip, verb);
  const verification = readConfigDoc(cwd, 'verification.md', tip, verb);
  const ci = verification === null ? { state: 'none' } : namedChecksOf(verification);
  if (ci.state === 'malformed') fail(`${verb}: the \`## CI\` section of docs/agents/verification.md holds both none and a check name`);
  return {
    posture: (deployment !== null && postureOf(deployment)) || 'absent',
    targets: deployment === null ? [] : targetsOf(deployment, verb),
    deploy,
    checks: ci.names || [],
  };
}

const list = (values) => values.map(jsonLine).join(', ') || 'none';
const showTarget = ([name, command]) => `${jsonLine(name)}: ${jsonLine(command)}`;
const showDeploy = (deploy) => (deploy === 'none' || deploy === 'missing' ? deploy : jsonLine(deploy));

// The terms as the lines `consent quote` prints.
const termLines = (terms) => [
  `posture ${terms.posture}`,
  `targets ${terms.targets.map(showTarget).join(', ') || 'none'}`,
  `deploy ${showDeploy(terms.deploy)}`,
  `checks ${list(terms.checks)}`,
];

const isTerms = (t) => Boolean(t) && typeof t.posture === 'string' && typeof t.deploy === 'string'
  && Array.isArray(t.checks) && t.checks.every((c) => typeof c === 'string')
  && Array.isArray(t.targets) && t.targets.every((p) => Array.isArray(p) && p.length === 2 && p.every((v) => typeof v === 'string'));

// One line per term that differs, a line of its own per target. The order of the targets and of the checks is no term.
function changes(before, after) {
  const out = [];
  if (before.posture !== after.posture) out.push(`changed posture ${before.posture} -> ${after.posture}`);
  const [was, is] = [new Map(before.targets), new Map(after.targets)];
  for (const name of new Set([...was.keys(), ...is.keys()])) {
    if (was.get(name) === is.get(name)) continue;
    const show = (targets) => (targets.has(name) ? jsonLine(targets.get(name)) : 'none');
    out.push(`changed targets ${jsonLine(name)}: ${show(was)} -> ${show(is)}`);
  }
  if (before.deploy !== after.deploy) out.push(`changed deploy ${showDeploy(before.deploy)} -> ${showDeploy(after.deploy)}`);
  const checks = (t) => list([...t.checks].sort());
  if (checks(before) !== checks(after)) out.push(`changed checks ${checks(before)} -> ${checks(after)}`);
  return out;
}

// `consent terms --root <run-root> --deploy-file <path>`: `none` with no quoted consent standing, `same`, one `changed` line per difference, or
// `changed unreadable` where either side cannot be read.
function verbConsentTerms(cwd, root, args) {
  const deploy = takeDeploy(args, 'consent terms');
  if (args.length) fail(`consent terms: unrecognized argument "${args[0]}"`);
  const { standing, terms } = quotedState(sealedTrace(root) || []);
  if (!standing) {
    console.log('none');
    return;
  }
  let now = null;
  try {
    now = readTerms(cwd, root, deploy, 'consent terms');
  } catch (e) {
    if (!e.isRefusal) throw e;
  }
  console.log(now === null || !isTerms(terms) ? 'changed unreadable' : changes(terms, now).join('\n') || 'same');
}

module.exports = { takeDeploy, readTerms, termLines, verbConsentTerms };
