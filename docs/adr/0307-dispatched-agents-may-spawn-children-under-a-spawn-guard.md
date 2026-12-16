# 0307: Dispatched agents may spawn children under a spawn guard

**Status:** Accepted

**Amended by:** [ADR 0334](0334-the-merge-is-the-one-enforced-act-and-no-hook-reads-command-text.md), which removes the spawn guard of decision 2.

**Amended by:** [ADR 0309](0309-only-a-prefixed-agent-type-is-superdevs.md), whose spawn guard refuses a bare self-spawn.

**Amends:** [ADR 0157](0157-every-chain-command-offers-to-start-its-successor.md)'s reason "a subagent cannot
dispatch one", which no longer holds.

## Context

Every superdev agent was a leaf: no agent body listed `Agent` in `tools:`. Claude Code lets a subagent spawn
subagents of its own, up to three layers below the main conversation by default, and a subagent's frontmatter ignores
an `Agent(type)` allowlist, which applies only to a main thread started with `claude --agent`
([sub-agents docs](https://code.claude.com/docs/en/sub-agents.md), sections "Let subagents spawn their own
subagents" and "Restrict which subagents can be spawned", checked 2026-12-06). Implementers overloaded by an oversized
slice had no sanctioned way to delegate, and controllers improvised staged dispatches of one slice: three times in
local transcripts between 2026-11-03 and 2026-12-06, each split sequential and dependent.

## Decision

1. Every superdev agent lists `Agent` in `tools:` and judges itself when and how many child agents to spawn.
2. A spawn guard in `hooks/run-trace.js` at PreToolUse(Agent) restricts a superdev agent, a call carrying `agent_id`
   and a superdev `agent_type`, to `Explore`, `Plan`, or its own type, and refuses any such spawn that sets
   `isolation`. A superdev caller's `agent_type` carries a `superdev:`, `superdev_`, or `superdev-` prefix. A bare
   `agent_type` such as `implementer` is an adopter's own agent and passes, because Claude Code reports a plugin
   agent's type plugin-scoped ([hooks docs](https://code.claude.com/docs/en/hooks.md), section "SubagentStart",
   checked 2026-12-06; Claude Code 2.1.327 reported `superdev:doc-reader`). The child's `subagent_type` matches its
   caller's name bare or in any of those spellings. It sits where the model guard sat, so an `Agent` call keeps one hook process (ADR 0245's reason), and
   it requires no module, so it holds when a `plugin/lib/` module fails to load.
3. The run trace records no dispatch line for an `Agent` or `SendMessage` call a subagent makes, so a child opens and
   closes no slice window. A child's edits still land on the slice by their path.
4. `references/delegation.md` states the delegation rules once, and every agent body points to it. Writing children
   may run in parallel on disjoint file sets the parent names, and the parent alone stages and commits.

## Considered options

- *Plain removal: add `Agent` with no guard.* Lost: a read-only agent could spawn a writer, and a nested writer of
  another type escapes `tree-guard`, which fences only the implementer type.
- *Fence every subagent in `tree-guard` while a run exists.* Lost: a hook cannot tell a child from the operator's own
  subagent in an unrelated session, so it would fence those too.
- *Allow every agent type.* Lost: 3,716 subagent transcripts showed no agent needing a type other than a read-only
  helper or its own.
- *The spawn guard in a hook file of its own.* Lost: a second Node process on every `Agent` call, the cost ADR 0245
  removed.

## Consequences

A child is invisible to the controller: superdev-view and `/superdev:status` show only the dispatch it descends from.
