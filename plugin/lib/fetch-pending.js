'use strict';

// fetch-pending.js: the run root's record that an adopted run still has to get its branches from the remote (ADR 0354).
//
// `<run-root>/fetch-pending` is an empty file. `adopt` and `follow --apply` write it before the ledger, and a `fetch-run` that ended clean
// removes it, so a start after a failed or interrupted fetch fetches again although the ledger is already there. `init`
// over a closed ledger removes it too: the new run starts on this machine and has nothing to fetch. So does an adopt or a
// switch to a `shipped` run, and a `follow` on one, because its branches are deleted or about to be.

const fs = require('fs');
const path = require('path');

const FETCH_PENDING = 'fetch-pending';
const at = (root) => path.join(root, FETCH_PENDING);

const recordPending = (root) => fs.writeFileSync(at(root), '');
const clearPending = (root) => fs.rmSync(at(root), { force: true });

const isPending = (root) => fs.existsSync(at(root));

module.exports = { FETCH_PENDING, recordPending, clearPending, isPending };
