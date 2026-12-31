# Review in scope mode: holds

Applies to a scope-mode `/superdev:review` at the moment `${CLAUDE_PLUGIN_ROOT}/references/review-scope-mode.md` sends it here: an anchor check that refuses or cannot read, a stop with a finding standing, or the fix cap. Read the section that fired. `<run-root>`, `<branch>`, and `<base>` are the values `review-scope-mode.md` names, and a `§` number names that file's step.

## The anchor check's refusals

**At review entry.** Applies to §4.1's anchor check when it does not pass.

- **A refusal at a stage before `shipped`** → a standing defect. Make the standing-defect writes below, one `**Unresolved:**` entry per problem line, worded `anchor Definition-of-Done check: <problem>`, for each problem line no entry `scope.js get unresolved --root <run-root>` prints already names. The stage stays where it is, and the review continues with its other steps.
- **A refusal at `shipped` or `closed`** → name each problem in the report, and write no entry.
- **A failed anchor read or Absorbs read** → skip the check and say so in one line of the report. It never blocks here. The re-sync's check below holds the stage write on a failed re-read while a standing `anchor Definition-of-Done check:` entry stands.
- **The hand fix.** The anchor text is the operator's to change, so the review dispatches no implementer for a refusal. The report names the fix: add the `(triage <reference>)` citation to the delivering criterion in both the anchor and `dod.md`, or drop the entry from the Absorbs line, then run `/superdev:review` again.

**Before a stage write.** Applies to the anchor check §4.10's anchor re-sync runs on the re-read lines, when it does not pass.

- **A refusal at a stage before `shipped`** → stop the stage write, make the standing-defect writes below, and end the review.
- **A failed anchor read or Absorbs read at a stage before `shipped`, while an entry worded `anchor Definition-of-Done check:` stands** (`scope.js get unresolved --root <run-root>`) → stop the stage write and end the review the same way, leaving the entries standing. With no such entry, the entry branch's failed-read skip applies.
- **A refusal at `shipped` or `closed`** → name each problem in the report, as the entry branch states, and continue.

## The standing-defect writes

**The writes.** Applies to a stop with a finding standing: the cap below and each anchor-check refusal above.

- Write the `**Unresolved:**` entry with a quoted heredoc (`<<'SUPERDEV_TEXT_EOF'`) piped to `node "${CLAUDE_PLUGIN_ROOT}/scripts/scope.js" unresolved add - --root <run-root>` (`${CLAUDE_PLUGIN_ROOT}/references/scope-findings.md`'s `## Unresolved defects`).
- **At a `submitted` stage**, also invalidate the tip's suite record with `node "${CLAUDE_PLUGIN_ROOT}/scripts/scope.js" suite set none <sha> --root <run-root>`, `<sha>` being the scope branch's current tip.
- The reviewed tip and the review log keep what this review judged, per `review-scope-mode.md`'s **The reviewed tip**, so the next invocation continues with the open findings (INV-0201).
- **At the cap and at the anchor check's refusal before a stage write**, a verdict judged the tip: record it with `node "${CLAUDE_PLUGIN_ROOT}/scripts/scope.js" covered set --root <run-root> --branch <branch> --tip <judged tip>`, `<judged tip>` as `review-scope-mode.md`'s **The reviewed tip** names it, and handle a refusal as §4.10's **The covered tip** states (INV-0215).
- **At the anchor check's refusal at review entry**, no verdict has judged a tip yet: leave the covered tip as it stands. The review continues, and its later exit records it.
- Leave the stage where it is.

## At the cap

**The cap's branches.** Applies when §4.7's re-review comes back after the third fix cycle with a finding in the fix list still standing, and to a returned finding that stands after its one fix or returns again (§4.7's **The returned finding**). The closing batch does not run on this exit. The review log keeps its harmless findings for the next review.

- **A Critical or Important finding, a broken criterion, a red-evidence finding, or a related item remains** → stop, say it is a wrong cut and no bug, name `/superdev:plan <anchor reference>` with **Revise** as what changes the cut (`${CLAUDE_PLUGIN_ROOT}/references/scope-mode.md`'s **A plan that needs a revision**), and make the standing-defect writes above.
- **A related item remains** → before those writes, move each `**Related:**` bullet still standing to `**Unresolved:**`: pipe its exact `get related` text to `scope.js related resolve - --root <run-root>`, then write the entry as the fixed prefix `related defect standing at the cap: ` followed by that bullet text, through `unresolved add -`. A cap entry from an earlier invocation stays as it stands. `/superdev:submit-pr` surfaces each entry, and the next review re-lists it (§4.6, INV-0249).
- **`--unattended`, at that stop** → **block** per `${CLAUDE_PLUGIN_ROOT}/references/scope-mode.md`'s `## Unattended`, after the same writes.
- **`--conducted`, at that stop** → a relayed stop per `${CLAUDE_PLUGIN_ROOT}/references/scope-mode.md`'s `## Conducted`, after the same writes except the blocked status and block comment of the store.
