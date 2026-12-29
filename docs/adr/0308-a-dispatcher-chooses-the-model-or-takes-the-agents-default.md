# 0308: A dispatcher chooses the model, or takes the agent's default

**Status:** Accepted

**Supersedes:** [ADR 0245](0245-the-run-trace-hook-holds-the-model-guard.md)

**Amended by:** [ADR 0357](0357-a-dispatcher-sizes-model-and-effort-by-one-rule.md)

## Context

A model guard in `hooks/run-trace.js` denied a dispatch to a superdev agent that set no `model`, on the premise that
omitting it inherits the session model. Claude Code resolves a subagent's model in this order: the `Agent` call's
`model`, the definition's frontmatter `model`, `CLAUDE_CODE_SUBAGENT_MODEL`, then the parent's model
([sub-agents docs](https://code.claude.com/docs/en/sub-agents.md), section "Choose a model", checked 2026-12-06).
Every superdev agent sets a frontmatter `model`, so an omitted `model` runs that default, never the session model.

## Decision

The model guard is removed, with every model table and every per-dispatch model instruction in skills and references.
A dispatcher, the controller or a parent agent, passes a model it judges right for the work, or omits it to run the
agent's frontmatter default.

## Consequences

A mechanical slice runs on the implementer's default unless its dispatcher picks a cheaper model.
`CLAUDE_CODE_SUBAGENT_MODEL_FORCE` overrides every choice, the frontmatter default included.
