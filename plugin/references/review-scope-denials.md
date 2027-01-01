# Review in scope mode: denials

Applies to a scope-mode `/superdev:review` when the permission classifier denies one of its dispatches. `${CLAUDE_PLUGIN_ROOT}/references/review-scope-mode.md` sends it here. Read the section for the denied call. `<run-root>` is the value `review-scope-mode.md` names, and a `§` number names that file's step. Each section departs locally from the record-and-continue default of `${CLAUDE_PLUGIN_ROOT}/references/scope-findings.md`'s `## Degraded passes` only where it says so.

## A denied final-reviewer or test-reviewer dispatch

**The entry.** Applies beside the skill's degraded-pass step, on a live run, to a denied `final-reviewer` or `test-reviewer`, `<kind>` below. Write the `**Degraded:**` entry per `## Degraded passes` with `scope.js degraded add-denial -`, its text opening with `<kind>`. Pipe the classifier's refusal through a quoted heredoc and never a shell argument.

- Ask `scope.js denial <kind> [--unattended | --conducted]` for the verdict, per that section's `**The verdict**`. It counts that kind's denials alone: `dispatch-again` → make one fresh dispatch of the same kind for the denied one's own files or subject, `inline` → review inline as §3's report says, a `block …` verdict blocks instead of reviewing inline again, and `relay` makes a relayed stop per `${CLAUDE_PLUGIN_ROOT}/references/scope-mode.md`'s `## Conducted`.
- **An inline review reads the denied dispatch's subject**, the open findings included. Beside the other kind's report on a first full review, that is this kind's files alone, and in place of `final-reviewer` it judges the criteria too. In place of the reader of a one-reader review it has that reader's duties, as §2's **The one-reader review** states for a replacement. It records its findings and the reviewed tip as §2's **The record after a verdict** states, and the covered tip per §4.10's **The covered tip**.

## A denied simplicity-reviewer dispatch

**No entry.** Applies to a denied `simplicity-reviewer` dispatch. It records no `**Degraded:**` entry.

## A denied fix implementer

**The entry.** Applies when the classifier denies §4.7's fix implementer dispatch. Follow `## Degraded passes`. Write the `**Degraded:**` entry either way with `scope.js degraded add`.

- The fix implementer is an authoring dispatch, none of the verification passes the denial cap counts
  (`final-reviewer`, `test-reviewer`, `slice-reviewer`, `doc-reader`).
- **Attended** → apply the fix inline yourself and say so in §3's report. Follow `${CLAUDE_PLUGIN_ROOT}/references/verify-skill.md`'s `## Following the skill` with the path §0 read, as the dispatched fixer would. Word a repository document you edit as `${CLAUDE_PLUGIN_ROOT}/references/neutral-text.md`'s `## The rule` states.
- **Unattended** → `scope.js denial fix --unattended` prints `block implementer`: **block there** instead of fixing the list §4.6 builds "attended and `--unattended` alike".
- **Conducted** → `scope.js denial fix --conducted` prints `relay`: make a relayed stop there, per `${CLAUDE_PLUGIN_ROOT}/references/scope-mode.md`'s `## Conducted`.
