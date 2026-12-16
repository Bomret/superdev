# 0333: Chain steps run as step agents in fresh contexts

**Status:** Accepted

**Amends:** [ADR 0253](0253-the-chain-starts-its-successor-and-the-offer-is-removed.md), whose chain start through the
Skill tool becomes a dispatch of the successor's step agent by the main loop. The rest of its decisions stand: no operator
step between chain steps, the ship question, a stop ending the chain.

## Context

A run from `/superdev:implement` to `/superdev:wrap-up` runs in one conversation (ADR 0253), and every main-loop turn
re-reads all of it. In 226 sessions since 2026-12-01 the main loop read 5.9 B cache tokens against 2.2 B in all
subagents, at about 212k context per turn. The steps after implement each start at about 150k to 210k. A second machine's 763 main transcripts show the same
shape: there the steps after implement start at a median of 177k to 259k and run 5 to 31 turns, review the longest,
and implement is the largest single cost. A stop between
steps for a fresh session was tried (ADR 0176 to ADR 0253): it saved no significant tokens and made the operator react
at every step.

## Decision

1. **One agent per step.** `/superdev:review` (scope mode), `/superdev:document`, `/superdev:submit-pr`,
   `/superdev:ship`, `/superdev:verify-ship`, and `/superdev:wrap-up` each run as their own plugin agent in a fresh
   context, on the inherited model. Each skill is a thin entry that dispatches its agent, in the foreground, whether the
   chain or the operator starts it. Ad-hoc `/superdev:review <range>` stays in the main loop.
2. **Nested dispatch.** A step agent dispatches its own reviewers, implementers, and doc agents, one layer below it.
   Their children sit at the third layer, Claude Code's default depth limit.
3. **The step marker.** A step agent ends on one `step:` line: `next <step> <args>`, `question <line>`,
   `ship-question <line>`, `stopped`, or `done <stage>`. The step names its successor, the default one or another chain
   step with a reason the main loop prints. Each successor still checks its own stage gate, and the merge verb checks
   consent, so no marker merges anything.
4. **The relay.** A subagent cannot ask the operator. The main loop asks each relayed question and returns the answer to
   the same step agent through `SendMessage`. Where that fails, a fresh step agent resumes from the run root with the
   answer in its dispatch.
5. **Conducted runs.** Under `--conducted` the main loop maps a step's question, ship question, stop, and the chain's
   last `done` onto the `conducted:` lines byte for byte, so a conductor reads every session as before.

```mermaid
flowchart LR
  O[operator] -- types a step / answers --> M[main loop]
  M -- dispatches, SendMessage --> S[step agent]
  S -- "step: next | question | done" --> M
  S -- dispatches --> C[reviewer / implementer / doc agent]
  S -- verbs --> J[scope.js]
  M -- verbs --> J
```

## Considered options

- **A stop between steps for a fresh session.** Rejected: tried from ADR 0176 to ADR 0253, it saved no significant
  tokens, linked sessions woke the parent on every turn, and the operator had to react at every step.
- **Flat dispatch**, where the step returns `dispatch <child>` and the main loop dispatches it. Lost: every child
  becomes a main-loop round trip carrying findings, the growth this decision removes.
- **A `scope.js next` verb** computing the successor from the run root. Lost: each step already decides its successor,
  ship's route needs the anchor's Definition of Done from the store, and the gates and the merge verb keep a wrong
  successor harmless.
- **A step-agent record in the run root** for resume. Lost: `SendMessage` reaches a subagent only within its own
  session, whose conversation already holds the agent's id.

## Consequences

- Per step, the main loop gains only the step's result and its relayed questions.
- A step agent works through paths its dispatch names, the run's trees, the pull request number, and the session id,
  because it starts in the main conversation's directory and its shell directory resets on every call.
- An operator who lowers `CLAUDE_CODE_MAX_SUBAGENT_SPAWN_DEPTH` below 3 leaves a step agent that dispatches workers, or an
  implementer, without its children. That step then stops on a `Blocked:` line naming the variable.
