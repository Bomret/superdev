#!/usr/bin/env node
'use strict';

// shell-write-note: deterministic PostToolUse and PostToolUseFailure hook on Bash (ADR 0297). It acts when the call's `cwd` lies in a
// run's scopetree or slicetree. It compares the tree with the snapshot stored after the tree's previous Bash call. It names each
// file whose content changed since to the agent as additional context, saying that file edits go through Edit and Write.
// It reads no word of the command (INV-0187) and denies and changes no call. It gives no note when it cannot judge. That covers
// unreadable input, a module that will not load, a git read that fails or passes its bound, and a snapshot it cannot read or store.
// Its only write is the tree's snapshot in the run root. `lib/tree-snapshot.js` owns the snapshot, the comparison, and the note.

// The same fail-silent require as run-trace: no module, no note.
let snapshotNote = null;
try {
  ({ snapshotNote } = require('../lib/tree-snapshot.js'));
} catch {
  // left null: no note
}

function main() {
  // A hook that cannot finish gives no note: exit 0 at the bound.
  setTimeout(() => process.exit(0), 5000).unref();
  let raw = '';
  process.stdin.setEncoding('utf8');
  process.stdin.on('data', (c) => (raw += c));
  process.stdin.on('end', () => {
    let out = null;
    try {
      out = snapshotNote(JSON.parse(raw));
    } catch {
      // no note
    }
    if (out) process.stdout.write(out);
  });
}

if (require.main === module) main();
