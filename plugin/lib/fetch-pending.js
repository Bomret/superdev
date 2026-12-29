'use strict';

// fetch-pending.js: the run root's record that an adopted run still has to get its branches from the remote (ADR 0354).
//
// `<run-root>/fetch-pending` is an empty file. `adopt` writes it before the ledger, and a `fetch-run` that ended clean
// removes it, so a start after a failed or interrupted fetch fetches again although the ledger is already there.

const fs = require('fs');
const path = require('path');

const at = (root) => path.join(root, 'fetch-pending');

const recordPending = (root) => fs.writeFileSync(at(root), '');
const clearPending = (root) => fs.rmSync(at(root), { force: true });

module.exports = { recordPending, clearPending };
