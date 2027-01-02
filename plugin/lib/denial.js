'use strict';

// denial.js: the `denial` verb, the verdict for a denied dispatch the caller already recorded. It reads the ledger and writes nothing (INV-0196, ADR 0263).

const { fail } = require('./refusal.js');
const { tierOf } = require('./tier.js');
const { denialCount } = require('./ledger-records.js');

const AUTHORING = ['implementer', 'fix'];
const VERIFICATION = ['final-reviewer', 'test-reviewer', 'slice-reviewer', 'doc-reader'];
// The two reviewers of a scope's first full review: each counts its own denials alone, and its first leads to a fresh dispatch (ADR 0359).
const OWN_COUNT = ['final-reviewer', 'test-reviewer'];
// The recorded denial count at which an unattended verification denial blocks whoever authored the work.
const BLOCK_AT = 2;

// `--conducted` (refused with `--unattended`) applies the unattended rules and prints `relay` wherever `--unattended` prints a `block …` verdict.
// `denial <pass> [--unattended] --root` prints one verdict: `inline`, `dispatch-again`, `block implementer`, `block unknown-tier`, `block authored`, or
// `block second-denial`. A scope reviewer's first denial is `dispatch-again` in every posture. Attended, every other denial is `inline`. Unattended, a denied implementer or fix blocks; a verification pass
// blocks on an unknown tier (INV-0056), on work the controller authored (a lite run, or a full run with a `docs` or `mechanical`
// row or a slice built at lite; for a slice review only while a slice built at lite is not merged, because its review range can hold the controller's commits), and from the second denial since the last reset. A verification pass with no recorded denial since the last reset is refused.
function verbDenial(root, args) {
  const conducted = args.includes('--conducted');
  if (conducted && args.includes('--unattended')) fail('denial: --conducted and --unattended exclude each other');
  const unattended = args.includes('--unattended') || conducted;
  const blocks = (reason) => (conducted ? 'relay' : `block ${reason}`);
  const rest = args.filter((a) => a !== '--unattended' && a !== '--conducted');
  const [pass, ...extra] = rest;
  if (pass === undefined) fail(`denial needs a pass: ${[...AUTHORING, ...VERIFICATION].join(', ')}`);
  if (extra.length) fail(`denial: unrecognized argument "${extra[0]}"`);
  if (!AUTHORING.includes(pass) && !VERIFICATION.includes(pass)) {
    fail(`denial: "${pass}" is no known pass; the passes are ${[...AUTHORING, ...VERIFICATION].join(', ')}`);
  }
  if (AUTHORING.includes(pass)) {
    console.log(unattended ? blocks('implementer') : 'inline');
    return;
  }
  const own = OWN_COUNT.includes(pass);
  const count = denialCount(root, own ? pass : '');
  if (count === 0) fail(`denial: no ${own ? pass : 'verification'} denial recorded since the last reset; record it with degraded add-denial first${own ? `, its text opening with ${pass}` : ''}`);
  if (own && count === 1) {
    console.log('dispatch-again');
    return;
  }
  if (!unattended) {
    console.log('inline');
    return;
  }
  const t = tierOf(root);
  const verdict = t.tier === 'unknown' ? 'unknown-tier'
    : (pass === 'slice-reviewer' ? t.openAtLite : !t.reviewedPerSlice) ? 'authored'
      : count >= BLOCK_AT ? 'second-denial' : '';
  console.log(verdict ? blocks(verdict) : 'inline');
}

module.exports = { verbDenial };
