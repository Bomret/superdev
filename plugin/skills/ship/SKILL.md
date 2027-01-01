---
name: ship
description: Start only when the operator typed it, asked for it, said yes to a ship question, submit-pr or a clean review or document pass at `submitted` started it under quoted or carried consent, or submit-pr started it under afk consent with `--unattended`: merge a superdev scope's pull request, pinned to the tested head, through the merge verb — apply the repository's deploy posture to the merge, then hand off to `/superdev:verify-ship`, to `/superdev:wrap-up` when nothing is left to verify, or to `/superdev:plan` when a criterion needs a repair. Run it once `/superdev:submit-pr` has opened the pull request and it has been reviewed.
argument-hint: "[<anchor reference> | <scope>  (empty = the only run in this repo)]  [--unattended | --conducted]"
---

# superdev ship

## Role and terms

Applies to every start. This command runs as the `superdev:ship-step` agent. You are the main loop: you resolve the scope, dispatch the agent through `${CLAUDE_PLUGIN_ROOT}/references/step-dispatch.md` with `step` `ship`, and act on its step marker. The agent's own body states the step: its consent check, its gates, its merge through `scope.js merge`, and its waits. Read no part of it here. The consent decides every merge, so a start with no recorded consent merges nothing.

**Cited store rules.** Applies to every store rule cited by its bold name. Resolve it as `${CLAUDE_PLUGIN_ROOT}/references/plan-contract.md`'s `## Cited store rules` states.

**Cited sections.** Applies to every cited `## <heading>` section of a document. Read it with `node "${CLAUDE_PLUGIN_ROOT}/scripts/scope.js" section <path>` and the heading on stdin through a quoted heredoc. A repository document an older seed wrote can lack a cited heading, and `section` then refuses: find the cited call by its bold name in that document, and name `/superdev:setup` in the run's report, whose re-run offers the missing section.

## The closing message

Applies to every message this command ends on. Close it per `${CLAUDE_PLUGIN_ROOT}/references/response-shapes.md`'s `## The Next block` and `## The chain start`, and per `step-dispatch.md`'s `## The marker`.

## 1. Scope + run root

**The postures.** Applies before anything else in this file. Take `--conducted` out of `$ARGUMENTS`, wherever it sits, per `${CLAUDE_PLUGIN_ROOT}/references/scope-mode.md`'s **Conducted** section, and `--unattended` per its **Unattended** section. Refuse the two together before any write, naming both. Neither is part of the scope slug. The session id is `${CLAUDE_SESSION_ID}`.

**The run root.** Applies to every start. Resolve `$ARGUMENTS` to one scope, a **run root**, per `${CLAUDE_PLUGIN_ROOT}/references/scope-mode.md`'s `## A live scope run` section.

- **An anchor reference or a scope slug given** → resolve it per `${CLAUDE_PLUGIN_ROOT}/references/scope-mode.md`'s `## Resolving an anchor reference`, whose refusal here names `/superdev:ship <anchor reference>`. No run root by that name → say so and stop.
- **Empty** → this command's **candidate set** is every run root whose stage is `submitted`, plus every run root at `shipped` that `${CLAUDE_PLUGIN_ROOT}/agents/ship-step.md`'s **A resumable run** names. Run `${CLAUDE_PLUGIN_ROOT}/references/scope-mode.md`'s `## Resolving an empty argument` cascade over that set.

## 2. Dispatch

**The dispatch.** Applies once one run root is resolved. Capture `<run-root>`, and dispatch `superdev:ship-step` per `step-dispatch.md`'s `## The dispatch`, with the scope reference as `arguments:`, the posture, and `start:`: `typed` where the operator typed `/superdev:ship`, `asked` where the operator asked for it in plain words or another session's brief started it, and `chained` for every other start. Pass no brief text on.

- **An `asked` start in the operator's plain words.** On an attended run, take `${CLAUDE_PLUGIN_ROOT}/references/merge-approval.md`'s **A ship start in plain words** before the dispatch.
- **The ship question.** The agent ends `step: ship-question <line>` where it holds no consent on an `asked` start, and on a conducted start. The step agent registers it before the marker, with the yes label `Yes, ship it`. `step-dispatch.md`'s `## The ship question` asks it, and its **The answer** states how the operator's yes, on its card, typed, or in their own words, reaches the merge.
- **The review start.** The agent ends `step: next review <range>` on an attended run whose tip holds commits no review covered, once per recorded consent (`scope.js consent review`). **A next** dispatches it, and a clean review starts ship again.
- **The routes.** The agent ends `step: next verify-ship <scope>` or `step: next wrap-up <scope>`, which **A next** dispatches, or prints `/superdev:plan` and ends `step: done shipped`.
