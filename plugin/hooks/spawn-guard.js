#!/usr/bin/env node
'use strict';

// spawn-guard: deterministic PreToolUse hook on Agent (ADR 0307, INV-0230, ADR 0309). A call carrying a non-empty agent_id whose
// agent_type names one of superdev's agents behind a `superdev:`, `superdev_`, or `superdev-` prefix may spawn only a
// subagent_type of exactly `Explore`, `Plan`, or its own agent name behind one of those prefixes, and never with an `isolation`
// key in tool_input, whatever its value. Claude Code reports a plugin agent's type prefixed, so a bare name is an adopter's own
// agent: a bare self-spawn, and a missing or empty subagent_type, are refused. A refusal exits 2 with one stderr line. A call
// without agent_id (the controller, a `claude --agent` main thread) and an agent that is not superdev's, a bare agent_type such as
// `implementer` included, pass, and no call is refused for naming no model. The hook requires no plugin module, so the refusal
// holds when a module fails to load. Any other input, an error included, exits 0 silently; the hook blocks nothing else.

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
  const allowed = type === 'Explore' || type === 'Plan' || (own !== null && own[1] && own[2] === caller[2]);
  if (allowed && !('isolation' in ti)) return { block: false };
  return {
    block: true,
    reason:
      `superdev: ${input.agent_type} may spawn only Explore, Plan, or ${input.agent_type}, with no isolation: a child works in its parent's checkout. (spawn-guard)`,
  };
}

function main() {
  // A hook that cannot finish lets the tool call through: exit 0 at the bound.
  setTimeout(() => process.exit(0), 5000).unref();
  let raw = '';
  process.stdin.setEncoding('utf8');
  process.stdin.on('data', (c) => (raw += c));
  process.stdin.on('end', () => {
    let verdict = { block: false };
    try {
      const input = JSON.parse(raw || '{}');
      if (input && input.hook_event_name === 'PreToolUse') verdict = decide(input);
    } catch {
      // a malformed input is no dispatch to deny
    }
    if (verdict.block) {
      process.stderr.write(verdict.reason + '\n');
      process.exit(2);
    }
    process.exit(0);
  });
}

if (require.main === module) main();

module.exports = { OURS, decide };
