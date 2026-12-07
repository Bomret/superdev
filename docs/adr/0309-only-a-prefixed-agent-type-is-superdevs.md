# 0309: Only a prefixed agent type is superdev's

**Status:** Accepted

**Amends:** [ADR 0148](0148-a-dispatched-implementers-file-tool-writes-are-fenced-at-pretooluse.md)'s fence of a bare
`implementer`, and [ADR 0307](0307-dispatched-agents-may-spawn-children-under-a-spawn-guard.md) point 2's match of a
child's `subagent_type` in its bare spelling.

## Context

ADR 0148 fenced an agent type of `implementer` bare as well as after a `superdev:`, `superdev_`, or `superdev-` prefix,
because the hook input's `agent_type` had never been observed and the run trace counted a bare name as superdev's.
Claude Code reports a plugin agent's type plugin-scoped ([hooks docs](https://code.claude.com/docs/en/hooks.md),
section "SubagentStart", checked 2026-12-06; Claude Code 2.1.327 reported `superdev:doc-reader`,
`docs/known-issues.md`). A bare `implementer` is therefore an adopter's own project agent, and `tree-guard` refused
its writes into its own checkout whenever the repository held a superdev run ([triage #778](https://github.com/Bomret/superdev/issues/778)).

ADR 0307's spawn guard already reads only a prefixed caller as superdev's. It still let a superdev agent spawn its own
name bare. Where an adopter defines a project agent named `implementer`, that bare name can start the adopter's agent,
which `tree-guard` no longer fences once the bare spelling passes.

## Decision

1. `hooks/tree-guard.js` fences an agent type of `implementer` only behind a `superdev:`, `superdev_`, or `superdev-`
   prefix, matched case-sensitively. A bare `implementer` passes without a git call, as every other agent type does.
2. The spawn guard in `hooks/run-trace.js` lets a superdev agent spawn its own type only in a prefixed spelling. A
   bare `subagent_type` naming its own agent is refused. `Explore` and `Plan` stay allowed.
3. `references/delegation.md` tells an agent to spawn its own type under its `superdev:` prefix.
4. Both hooks treat as superdev's only an agent type whose prefix group is non-empty. `OURS` in `hooks/run-trace.js`
   still matches the bare name through its optional prefix, and the spawn guard passes a caller whose match has an
   empty prefix group and requires a non-empty prefix group on the child's own type. A test holds the two hooks to the
   same rule. Each hook keeps its own pattern.

## Considered options

- *Keep fencing a bare `implementer`.* Lost: it fences an adopter's own agent and protects no superdev agent, since
  Claude Code never reports superdev's implementer bare.
- *Leave the spawn guard as it is and record the bare child as a limit.* Lost: it leaves a superdev implementer a way
  to start an unfenced writer that this change itself opens.

## Consequences

The fence and the spawn guard rest on Claude Code reporting a plugin agent's type prefixed. A release that reports it
bare turns the fence off with no signal, and `docs/known-issues.md` carries the dated observation both hooks depend on.
