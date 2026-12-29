'use strict';

// handover-skip.js: the run root's record that a handover of the current step found the remote away, so the step's later
// handovers start no network call (ADR 0354).
//
// `<run-root>/handover-skipped` is an empty file. `handover.js` writes it after a timeout or an unreachable remote and
// clears it on the step's `--final` call, and `step set` clears it, so a new step starts without it.

const fs = require('fs');
const path = require('path');

const HANDOVER_SKIPPED = 'handover-skipped';
const at = (root) => path.join(root, HANDOVER_SKIPPED);

const skipped = (root) => fs.existsSync(at(root));

// Best effort, as the handover is: a record that cannot be written or removed costs one attempt too many or too few, and
// neither stops a step.
function recordSkip(root) {
  try {
    fs.writeFileSync(at(root), '');
  } catch { /* the next handover tries again */ }
}

function clearSkip(root) {
  try {
    fs.rmSync(at(root), { force: true });
  } catch { /* the step's `--final` call tries whatever the record says */ }
}

module.exports = { HANDOVER_SKIPPED, skipped, recordSkip, clearSkip };
