#!/usr/bin/env node
'use strict';

// steer: PreToolUse hook that delivers the operator's hints to a conducted session (ADR 0316). `/superdev:conduct` starts each
// participant with SUPERDEV_STEER_FILE naming that participant's steering file in the conductor's conduct directory; hooks.json
// registers this hook with no matcher behind a shell gate, so a session without the variable spawns no `node`. The hook reads the
// file, and for each pending hint whose target matches the call (`--agent` against agent_type in every prefix spelling of superdev's
// agent names; `controller` is a call without agent_id; no target is any call) it exclusive-creates the entry's taken marker, which
// records the agent and the time, and delivers the hint once as `hookSpecificOutput.additionalContext`, wrapped as data the operator
// relayed through the conductor. PreToolUse fires inside subagents too, so a subagent's own call takes a hint aimed at its type.
// While a stop entry is in force the hook denies instead (exit 2, the reason on stderr), before any hint is claimed, so a pending hint
// stays pending: every call carrying agent_id is told to stop and return at once, and the controller's Agent, SendMessage, Edit,
// Write, and NotebookEdit calls and every Bash call that is not `scope.js` with a verb a stopped step closes with (`steering.js`'s `STOP_VERBS`) are denied. Reading the Bash
// command for that is the one INV-0187 exception this hook's module records. No process signal, stdin write, or cross-session message
// is sent (INV-0239). A call a stop lets through, such as a controller Read or a `scope.js` call, is neither denied nor given a hint: it claims and delivers none. Otherwise the hook only adds context, and an unreadable or malformed file, an unloadable `lib/` module, or any
// error delivers nothing, denies nothing, and exits 0 (INV-0159). The env path is normalized before use (ADR 0150).

let deliver = null;
let stopReason = null;
try {
  ({ deliver, stopReason } = require('../lib/steering.js'));
} catch {
  // left null: no module, no delivery
}

function main() {
  // A hook that cannot finish lets the tool call through: exit 0 at the bound.
  setTimeout(() => process.exit(0), 5000).unref();
  let raw = '';
  process.stdin.setEncoding('utf8');
  process.stdin.on('data', (c) => (raw += c));
  process.stdin.on('end', () => {
    try {
      const input = JSON.parse(raw || '{}');
      if (input && input.hook_event_name === 'PreToolUse') {
        const reason = stopReason(input, process.env.SUPERDEV_STEER_FILE);
        if (reason) {
          process.stderr.write(reason);
          process.exit(2);
        }
        const additionalContext = deliver(input, process.env.SUPERDEV_STEER_FILE);
        if (additionalContext) process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: 'PreToolUse', additionalContext } }));
      }
    } catch {
      // nothing delivered, nothing denied
    }
    process.exit(0);
  });
}

if (require.main === module) main();
