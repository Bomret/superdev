# 0357: A dispatcher sizes model and effort by one rule

**Status:** Accepted

**Amends:** [ADR 0308](0308-a-dispatcher-chooses-the-model-or-takes-the-agents-default.md), which lets a dispatcher choose
the model alone and states no floor.

## Context

A dispatch ran at the same model and effort however hard its work was. ADR 0308 lets a dispatcher choose the model, but
only the fix dispatches and the child-agent rule told it so, and no shipped prose named effort. Claude Code's `Agent` tool
restricts when a dispatcher sets `effort`, or a model costlier than its own. Only the user or instructions such as a
skill can ask for it (read in a session on Claude Code 2.1.358, 2026-12-29). Silence therefore meant no sizing.

The [sub-agents docs](https://code.claude.com/docs/en/sub-agents.md), section "Choose an effort level" (checked
2026-12-29), state that the call's `effort` overrides the definition's `effort` field and stays in effect when the
subagent is resumed. The call's parameter needs Claude Code v2.1.292 or later. A dispatch with neither takes
`CLAUDE_CODE_EFFORT_LEVEL`, then the effort set for the subagent that made it, then `CLAUDE_CODE_SUBAGENT_EFFORT`. An
agent sized low would pass its effort on to every agent it dispatches without one.

## Decision

1. One reference states the sizing rule, and every dispatch of a superdev agent cites it. The dispatcher passes the model
   and the effort it judges right for the work, up or down. A model costlier than its own is allowed. A value it omits
   takes the agent's default. A model or an effort the operator names for a dispatch holds over that judgment, within the
   floor of point 3. The rule carries no table that maps work to a model or an effort.
2. Every agent definition carries `effort: medium` beside its `model`. An omitted effort then means the agent's own
   default, and no effort passes from a sized agent to the agents it dispatches. `medium` is the default level of the
   current models ([model configuration docs](https://code.claude.com/docs/en/model-config.md), "Adjust effort level",
   checked 2026-12-29). A change to a default cites a measurement, as ADR 0118 requires for a model tier.
3. `final-reviewer` has a floor. No dispatch of it passes a model or an effort below its default. It is the gate,
   and its clean verdict is recorded as the reviewed tip ([ADR 0273](0273-every-scope-re-review-continues-warm-and-a-repeat-review-reads-the-delta.md)).
   The floor is `opus` at `medium`: `haiku` and `sonnet` are below it, and a higher effort never buys a weaker model.
   Every other agent may be sized below its default, step agents and the other reviewers included.
4. A resumed agent keeps its model and its effort. A different effort alone never ends a warm cycle.
5. A dispatcher that sized a dispatch off the agent's default says so in one short note where it reports the result.
   The note names both the model and the effort, a value left at its default included.

## Consequences

A review sized too weak can report a clean verdict. The note shows what produced it, and nothing prevents it.

A superdev agent runs at its own default effort. The level the operator picks for the session therefore does not reach a
step agent. An operator who runs sessions above `medium` gets step agents and a final review at `medium`, unless a
dispatcher sizes them up. `CLAUDE_CODE_EFFORT_LEVEL` still overrides every choice, and an organization's cap still limits it.

No measurement shows yet that sizing lowers cost or fix cycles.
