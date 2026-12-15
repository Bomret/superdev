# 0330: Plan states a checked structural verdict and offers the target on a new plan

**Status:** Accepted

**Amends:** [ADR 0323](0323-a-repository-holds-its-target-architecture-in-one-file-plan-writes.md), whose first write
fires for a **Structural feature** on any plan kind or on the operator's own request. Decision 4 limits the first write
to a new plan.

## Context

ADR 0323 has `/superdev:plan` state in one line whether a feature is a **Structural feature**, "once the solution shape
settles". That trigger names no step, and nothing checks the line. Between 2026-12-10 (v0.139.0) and 2026-12-15, 7 plan
sessions ran with the verdict prose loaded, and none wrote the line. All 7 were toolchain, chore, or fix plans, so the
right verdict was "not structural" each time, and a written line would still have produced no target. In a brownfield
repository the target's first write therefore happens only when the operator remembers to ask for it.

## Decision

1. **The Structural line.** Every scope anchor carries exactly one `**Structural:** yes — <reason>` or
   `**Structural:** no — <reason>` line, outside the Definition-of-Done checklist and never as a checklist item. Each
   store's plan document records it through its own **Record the Structural line** call. A plan document without that
   call writes no line, names `/superdev:setup`, and the plan goes on.
2. **A fixed step.** Plan states the verdict right after the deploy question, on every plan kind, and restates it when
   a later answer changes the feature. The breakdown shows it, so the operator corrects it at approval.
3. **The check at plan time only.** `scope.js dod-check --plan` refuses a drafted anchor without one valid Structural
   line. Plan's anchor check passes `--plan`. The scope review's anchor check does not, so an anchor planned before the
   line existed reviews unchanged.
4. **The bootstrap question.** On a new plan in a repository with no marked target, a not-structural verdict is
   followed by one question: derive a target now? A yes runs ADR 0323's first write in that plan. A no writes nothing,
   is remembered nowhere, and the next new plan asks again. A structural verdict runs the first write with no extra
   question. An append and a repair never ask it, and write no first target whatever their verdict. Where a marked
   target exists, a structural append or repair amends it as ADR 0323 states.
5. **A shared anchor** carries one plain Structural line, and the bootstrap question covers only the invoking
   repository.

## Why

A verdict a deterministic check requires cannot be skipped silently, and the breakdown makes it visible where the
operator already reads. Asking on every new plan keeps the target reachable in a brownfield repository without new
state. Holding the check at plan time keeps every scope planned before the change working through an upgrade.

## Considered options

- *The verdict delivered by the final-reviewer's derive dispatch, with no check*. **Deferred:** prose only, and prose
  alone was skipped in 7 of 7 plans.
- *The Structural line also required at the scope review*. **Deferred:** the review builds its check input from the
  Definition of Done and the Absorbs line, so every scope planned before the change would block until its anchor is
  patched.
- *The bootstrap question on an append and a repair too*. **Deferred:** a whole-repository target written mid-scope
  makes `final-reviewer` judge slices that already merged against it.
- *A remembered decline, one key in the operator's `.superdev/info.json`*. **Deferred:** it adds state kept per
  machine, and needs a way to ask again once the reason for the decline is gone.
- *A structural append or repair writing the first target, as ADR 0323 had it*. **Deferred:** the same mid-scope
  judgement of merged slices as the bootstrap question on an append.
- *One Structural line per repository on a shared anchor*. **Deferred:** a sibling's target would ride in a sibling
  slice's `spec`, which is more work than this goal needs.

## Consequences

The scope anchor gains a required line, and each store's plan seed gains a call an adopter's plan document receives
as a seed gap. A plan in a repository without a target asks one more question on every new plan until a target exists.
