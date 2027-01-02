---
name: document
description: Reconcile the project's docs and optional knowledge base with the current state of the code, removing stale text. Third step of the implement chain, after /superdev:review; also runs standalone.
argument-hint: "[BASE..HEAD | area/path | anchor reference | scope | audit [--chained] | (empty = full reconcile)]  [--unattended | --conducted]"
---

# superdev document

Bring the docs and the knowledge base into agreement with the code. Every start but `audit --chained` runs in the `superdev:document-step` agent, which the main loop dispatches per `${CLAUDE_PLUGIN_ROOT}/references/step-dispatch.md`. `${CLAUDE_PLUGIN_ROOT}/references/document-procedure.md` owns the procedure.

**An audit.** Applies to an `audit` start. It reads whole docs, and each live page a remote knowledge base's outline names, for wrong claims and for clarity defects, and a writer then fixes the findings. With `--chained` it only returns them.

**Cited store rules.** Applies to every store rule cited by its bold name. Resolve it as `${CLAUDE_PLUGIN_ROOT}/references/plan-contract.md`'s `## Cited store rules` states.

**Cited sections.** Applies to every cited `## <heading>` section of a document. Read it with `node "${CLAUDE_PLUGIN_ROOT}/scripts/scope.js" section <path>` and the heading on stdin through a quoted heredoc. A repository document an older seed wrote can lack a cited heading, and `section` then refuses: find the cited call by its bold name in that document, and name `/superdev:setup` in the run's report, whose re-run offers the missing section.

## The entry

Applies to every start of this command, typed or named by a predecessor's marker.

1. **The flags.** Take `--unattended`, `--conducted`, and `--chained` out of `$ARGUMENTS`, per `${CLAUDE_PLUGIN_ROOT}/references/scope-mode.md`'s **Unattended** and **Conducted** sections, and refuse `--conducted` together with `--unattended` before any write, naming both. The session id is `${CLAUDE_SESSION_ID}`.
2. **A reference.** An argument that is no range, no path on disk, and not `audit`, and that reads as a store reference or is the slug of a local run root, names a feature. Resolve it per `${CLAUDE_PLUGIN_ROOT}/references/scope-mode.md`'s `## Resolving an anchor reference`. No run root for its slug → say so and stop. Otherwise the argument becomes the range `<range-base>..<branch>`, `<branch>` per that file's `## The scope branch` and `<range-base>` per its `## The scope's range base`.
3. **The run.** Read `scope-mode.md`'s rule for a live run once, and resolve the run root and scopetree of that run. An ad-hoc start has none.
4. **`audit --chained`.** `/superdev:sweep`'s doc leg returns to its caller, so this invocation runs in the main loop and dispatches no step agent. Read `document-procedure.md`'s `## 1. Config`, `## 2. Range`, `## 4. Reader test`, `## 5. Report`, and ``## 6. Audit mode (`audit`)``, and run §1, §2's mode, §6 with §4's reader dispatch, and §5's Unread line. It prints no Next block.
5. **Every other start.** Dispatch with `step` `document`, `start:` `typed`, the range, area, `audit`, or nothing as `arguments:`, the posture, and the run root and scopetree of step 3 (`step-dispatch.md`'s **A start with no run** for an ad-hoc start). The dispatch ends this invocation, and the agent's marker decides what follows. Run no step of the procedure in the main loop.
