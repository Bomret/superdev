#!/usr/bin/env node
'use strict';

// consent: the hook that hands the operator's own words to the consent record (ADR 0334, ADR 0341, INV-0254, INV-0266). hooks.json registers it
// on PostToolUse for `AskUserQuestion` and on UserPromptSubmit. It passes its stdin, exactly as Claude Code gave it, to `scope.js consent record
// --wait 30`, which writes the record under the run lock only for an answer or typed command the session's transcript shows: a card answer, a
// typed `/superdev:ship`, or the typed yes label, on an attended run only from the session the pending ship question names. Claude Code runs a
// UserPromptSubmit hook before it writes the prompt to the transcript, so the verb looks again for up to 30 s, and the hook starts it detached
// and exits at once: the operator's prompt never waits. The hook writes no file, prints nothing on stdout, and exits 0 on every input:
// malformed input, a directory holding no superdev run (it starts no `scope.js` there), a missing `scope.js`, a `scope.js` that fails or hangs,
// and a module that fails to load all record nothing and let the call or prompt through (INV-0068, INV-0159). The process exits at 5 s, as
// `steer.js` does, and the verb bounds its own wait.

const path = require('path');
const cp = require('child_process');

let holdsRun = null;
try {
  ({ holdsRun } = require('../lib/consent-hook.js'));
} catch {
  // left null: no module, no record
}

function main() {
  setTimeout(() => process.exit(0), 5000).unref();
  let raw = '';
  process.stdin.setEncoding('utf8');
  process.stdin.on('data', (c) => (raw += c));
  process.stdin.on('end', () => {
    try {
      const input = JSON.parse(raw || '{}');
      const mine = input && (input.hook_event_name === 'UserPromptSubmit' || (input.hook_event_name === 'PostToolUse' && input.tool_name === 'AskUserQuestion'));
      if (mine && holdsRun && holdsRun(input.cwd)) {
        const child = cp.spawn(process.execPath, [path.join(__dirname, '..', 'scripts', 'scope.js'), 'consent', 'record', '--wait', '30'], {
          detached: true,
          windowsHide: true,
          stdio: ['pipe', 'ignore', 'ignore'],
        });
        child.on('error', () => process.exit(0));
        child.stdin.on('error', () => process.exit(0));
        child.stdin.end(raw, () => {
          child.unref();
          process.exit(0);
        });
        return;
      }
    } catch {
      // nothing recorded
    }
    process.exit(0);
  });
}

if (require.main === module) main();
