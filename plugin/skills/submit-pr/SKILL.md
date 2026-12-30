---
name: submit-pr
description: Submit a pull request for a superdev scope — the stage gate, the Unresolved ask-once, and the pull request body. The last step of the implement chain; run it after /superdev:review and /superdev:document.
argument-hint: "[<anchor reference> | <scope>  (empty = the only run in this repo)]  [--unattended | --conducted]"
---

# superdev submit-pr

## Role and terms

Applies to every start. This command runs as the `superdev:submit-pr-step` agent (ADR 0333). You are the main loop: you resolve the scope, dispatch the agent through `${CLAUDE_PLUGIN_ROOT}/references/step-dispatch.md` with `step` `submit-pr`, and act on its step marker. The agent's own body states the step. Read no part of it here.

**Cited store rules.** Applies to every store rule cited by its bold name. Resolve it as `${CLAUDE_PLUGIN_ROOT}/references/plan-contract.md`'s `## Cited store rules` states.

**Cited sections.** Applies to every cited `## <heading>` section of a document. Read it with `node "${CLAUDE_PLUGIN_ROOT}/scripts/scope.js" section <path>` and the heading on stdin through a quoted heredoc. A repository document an older seed wrote can lack a cited heading, and `section` then refuses: find the cited call by its bold name in that document, and name `/superdev:setup` in the run's report, whose re-run offers the missing section.

## The closing message

Applies to every message this command ends on. Close it per `${CLAUDE_PLUGIN_ROOT}/references/response-shapes.md`'s `## The Next block` and `## The chain start`, and per `step-dispatch.md`'s `## The marker`.

## 1. Scope + run root

**The postures.** Applies before anything else in this file. Take `--unattended` out of `$ARGUMENTS` first, per `${CLAUDE_PLUGIN_ROOT}/references/scope-mode.md`'s **Unattended** section, and `--conducted` per its **Conducted** section. Refuse `--conducted` together with `--unattended` before any write, naming both. Neither is part of the scope slug. The session id is `${CLAUDE_SESSION_ID}`.

**The run root.** Applies to every start. Resolve `$ARGUMENTS` to one scope, a **run root**, per `${CLAUDE_PLUGIN_ROOT}/references/scope-mode.md`'s `## A live scope run` section.

- **An anchor reference or a scope slug given** → resolve it per `${CLAUDE_PLUGIN_ROOT}/references/scope-mode.md`'s `## Resolving an anchor reference`, whose refusal here names `/superdev:submit-pr <anchor reference>`. No run root by that name → say so and stop.
- **Empty** → this command's **candidate set** (CONTEXT.md) is every run root whose stage is neither `shipped` nor `closed`. Run `${CLAUDE_PLUGIN_ROOT}/references/scope-mode.md`'s `## Resolving an empty argument` cascade over that set. Create nothing before the cascade resolves one run root.

## 2. Dispatch

**The dispatch.** Applies once one run root is resolved. Capture `<run-root>`, and dispatch `superdev:submit-pr-step` per `step-dispatch.md`'s `## The dispatch`, with the scope reference as `arguments:` and the posture.

- **The draft open.** This command never passes `open: draft`. Run handoff and `/superdev:review` do, per `step-dispatch.md`'s **The early draft**, and this command takes that pull request over.
- **The ship question.** The agent ends `step: ship-question <line>` on an attended or conducted run that has a pull request, except an attended run whose consent reads `quoted`, which ends `step: next ship <scope>` on `scope.js consent`. The step agent registers it before the marker, with the yes label `Yes, ship it`. `step-dispatch.md`'s `## The ship question` asks it, and **The answer** there states how the operator's yes, on its card, typed, or in their own words, starts `superdev:ship-step` (INV-0221).
- **The afk ship start.** The agent ends `step: next ship <scope> --unattended` where `scope.js afk consent` covered the scope. `step-dispatch.md`'s **A next** dispatches the ship step unattended (INV-0225).
