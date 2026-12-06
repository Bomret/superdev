#!/usr/bin/env node
'use strict';

// run-trace: deterministic PostToolUse hook that records every file edit of a superdev run into the
// run trace (ADR 0117), attributed to its run and slice and classified as test or implementation.
// Events: Edit/Write/NotebookEdit. The hook reads no Bash command: a test run is recorded by `scope.js test` and
// `scope.js fail-to-pass`, and a Bash write is no edit line (ADR 0227). After the edit line, it refreshes the edited file's entry in
// its tree's snapshot, so the shell-write note never names a file-tool edit (ADR 0297).
// And every subagent dispatch and its end with an outcome (ADR 0140): PreToolUse on Agent, then PostToolUse, PostToolUseFailure,
// or PermissionDenied on Agent, SubagentStop, PostToolUse on TaskStop, or the main session's Stop, UserPromptSubmit, or SessionEnd.
// PreToolUse on SendMessage reopens an ended dispatch (`dispatch-resume`), and the resumed run ends again the same ways.
// It also guards PreToolUse on Agent with the spawn guard (ADR 0307, INV-0230, ADR 0309): a call carrying a non-empty agent_id whose
// agent_type names one of superdev's agents behind a `superdev:`, `superdev_`, or `superdev-` prefix may spawn only a
// subagent_type of exactly `Explore`, `Plan`, or its own agent name behind one of those prefixes, and never with an `isolation`
// key in tool_input, whatever its value. Claude Code reports a plugin agent's type prefixed, so a bare name is an adopter's own
// agent: a bare self-spawn, and a missing or empty subagent_type, are refused. A refusal exits 2 with one stderr line. A call
// without agent_id (the controller, a `claude --agent` main thread) and an agent that is not superdev's, a bare agent_type such as
// `implementer` included, pass, and no call is refused for naming no model. decide() needs no module, so the refusal holds when a module fails to load.
// Apart from that refusal, any error exits 0 silently; the hook blocks nothing else.

// The modules in `lib/` own everything the hook records from: the trace writer, the run locator, and the dispatch lifecycle.
// The same fail-silent require as scope-prune: no module, no recording. One `try` covers all of them, so a module that will not
// load leaves its names null, and record() records nothing for any of them.
// The snapshot refresh has its own `try`: a tree-snapshot.js that will not load leaves `refreshPath` null, the edit line is still
// written, and the refresh is skipped.
// A name whose module did not load is null, so requiring the hook stays silent.
let appendTrace = null;
let locate = null;
let toolTarget = null;
let isTestPath = null;
let recordDispatch = null;
let findDispatch = null;
let endLine = null;
let bindAgentResult = null;
let recordAgentEnd = null;
let recordTaskStop = null;
let recordSendMessage = null;
let recordSendMessageEnd = null;
let closeSession = null;
let refreshPath = null;
try {
  ({ appendTrace } = require('../lib/trace-log.js'));
  ({ locate, toolTarget, isTestPath } = require('../lib/run-tree.js'));
  ({ recordDispatch, findDispatch, endLine, bindAgentResult, recordAgentEnd, recordTaskStop, recordSendMessage, recordSendMessageEnd, closeSession } = require('../lib/dispatch.js'));
} catch {
  // left null: record() records nothing
}
try {
  ({ refreshPath } = require('../lib/tree-snapshot.js'));
} catch {
  // left null: edits record, and no refresh runs
}

const OURS = /^(superdev[:_-])?(implementer|slice-reviewer|simplicity-reviewer|final-reviewer|doc-writer|doc-reader|test-auditor|test-gap-auditor|slice-readiness-reviewer|intent-challenger)$/;

function decide(input) {
  if (!input || input.tool_name !== 'Agent') return { block: false };
  // Only a subagent's own call carries a non-empty agent_id: the controller and a `claude --agent` main thread pass.
  if (typeof input.agent_id !== 'string' || !input.agent_id) return { block: false };
  // Claude Code reports a plugin agent's type prefixed, so a bare caller type is an adopter's own agent, not superdev's.
  const caller = typeof input.agent_type === 'string' ? OURS.exec(input.agent_type) : null;
  if (!caller || !caller[1]) return { block: false }; // not our agent → not our rule
  const ti = input.tool_input || {};
  const type = typeof ti.subagent_type === 'string' ? ti.subagent_type : '';
  const own = OURS.exec(type);
  // The child's own type is prefixed too: a bare name is an adopter's own agent (ADR 0309).
  const allowed = type === 'Explore' || type === 'Plan' || (own !== null && own[1] && own[2] === caller[2]);
  if (allowed && !('isolation' in ti)) return { block: false };
  return {
    block: true,
    reason:
      `superdev: ${input.agent_type} may spawn only Explore, Plan, or ${input.agent_type}, with no isolation: a child works in its parent's checkout. (spawn-guard)`,
  };
}

// Writes the lines an event built, skipping a line that is `undefined`: the caller builds every line first (INV-0159).
function writeLines(lines) {
  for (const line of lines) if (line) appendTrace(line[0], line[1]);
}

function record(input) {
  const loaded = [appendTrace, locate, toolTarget, isTestPath, recordDispatch, findDispatch,
    endLine, bindAgentResult, recordAgentEnd, recordTaskStop, recordSendMessage, recordSendMessageEnd, closeSession];
  if (!loaded.every(Boolean) || !input || typeof input !== 'object') return null;
  const ti = input.tool_input || {};
  const cwd = typeof input.cwd === 'string' && input.cwd ? input.cwd : process.cwd();
  if (input.tool_name === 'Agent') {
    if (input.hook_event_name === 'PreToolUse') writeLines([recordDispatch(input)]);
    else if (input.hook_event_name === 'PostToolUse') {
      const done = bindAgentResult(input, cwd);
      if (done) writeLines([done.bind, ...(done.completed ? [endLine(done.f.runRoot, done.f.events, done.f.d, 'completed')] : [])]);
    }
    else if (input.hook_event_name === 'PostToolUseFailure') writeLines([recordAgentEnd(input, cwd, 'failed')]);
    else if (input.hook_event_name === 'PermissionDenied') writeLines([recordAgentEnd(input, cwd, 'denied')]);
    return null;
  }
  if (input.tool_name === 'SendMessage') {
    if (input.hook_event_name === 'PreToolUse') {
      try { writeLines([recordSendMessage(input, cwd)]); } catch { /* no scopes dir or an unreadable run: nothing to reopen */ }
    } else if (input.hook_event_name === 'PostToolUseFailure' || input.hook_event_name === 'PermissionDenied') {
      try { writeLines([recordSendMessageEnd(input, cwd, input.hook_event_name === 'PermissionDenied' ? 'denied' : 'failed')]); } catch { /* no scopes dir or an unreadable run: nothing to end */ }
    }
    return null;
  }
  if (input.tool_name === 'TaskStop') {
    if (input.hook_event_name === 'PostToolUse') writeLines([recordTaskStop(input, cwd)]);
    return null;
  }
  if (input.hook_event_name === 'Stop' || input.hook_event_name === 'UserPromptSubmit' || input.hook_event_name === 'SessionEnd') {
    try { writeLines(closeSession(input, cwd)); } catch { /* no scopes dir or an unreadable run: nothing to end */ }
    return null;
  }
  if (input.hook_event_name === 'SubagentStop') {
    if (typeof input.agent_id === 'string' && input.agent_id) {
      // A stop another hook blocks fires again: endLine gives nothing for a dispatch already ended.
      const f = findDispatch(cwd, input.agent_id, true);
      if (f) writeLines([endLine(f.runRoot, f.events, f.d, 'completed')]);
    }
    return null;
  }
  if (input.hook_event_name === 'PostToolUseFailure') return null;
  const agent = typeof input.agent_id === 'string' && input.agent_id ? input.agent_id : 'main';
  // Every line this event produces is computed before any is written: a function that throws leaves no partial trace (INV-0159).
  const path = typeof ti.file_path === 'string' ? ti.file_path : ti.notebook_path;
  if (typeof path !== 'string') return null;
  const at = locate(toolTarget(cwd, path));
  if (!at) return null;
  const kind = isTestPath(at.tree, at.rel) ? 'test' : 'impl';
  writeLines([[at.runRoot, { slice: at.slice, agent, kind: 'edit', fields: [kind, at.rel] }]]);
  // Refresh the edited file's entry in its tree's snapshot, so the shell-write note never names a file-tool edit (ADR 0297). The
  // edit line is already written. A refresh that is missing or fails is skipped and changes nothing the hook records or prints.
  try { refreshPath(at.runRoot, at.tree, at.rel); } catch { /* the next Bash call may name the file */ }
  return null;
}

function main() {
  // A hook that cannot finish lets the tool call through: exit 0 at the bound.
  setTimeout(() => process.exit(0), 5000).unref();
  let raw = '';
  process.stdin.setEncoding('utf8');
  process.stdin.on('data', (c) => (raw += c));
  process.stdin.on('end', () => {
    let input;
    try {
      input = JSON.parse(raw || '{}');
    } catch {
      process.exit(0);
    }
    // The deny is decided first, and the dispatch is still recorded: a denied dispatch keeps its trace line.
    let verdict = { block: false };
    try {
      if (input && input.hook_event_name === 'PreToolUse') verdict = decide(input);
    } catch {
      // a malformed input is no dispatch to deny
    }
    try {
      record(input);
    } catch {
      // a recording error never blocks the tool call
    }
    if (verdict.block) {
      process.stderr.write(verdict.reason + '\n');
      process.exit(2);
    }
    process.exit(0);
  });
}

if (require.main === module) main();

module.exports = { OURS, decide, record };
