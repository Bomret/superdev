# Full tier: the Minor sweep

Applies to the full playbook's controller, read from `implement-full.md`'s `## After the last merge` with that playbook
in force, when `scope.js get minors` names a queued slice: once every slice is `merged`, and on a resumed run whose
slices are all `merged`.

## Minor sweep

**One sweep.** Applies to a non-empty Minor queue. Run one sweep once every slice is `merged` and before run handoff,
in the scopetree (`<run-root>/scopetree`), under slice rules. It asks the operator nothing, attended, unattended, or conducted.

**A sweep of unknown state.** Applies before the sweep log is seeded, where `<run-root>/sweep.md` is missing and a
queued slice's progress log `<run-root>/reports/<id>/progress.md` is missing too: a sweep may have run where those
files are. A missing sweep log beside the progress log of every queued slice means no sweep began.

- **Attended** → seed the log and start the sweep at cycle 1.
- **`--unattended`** → seed no log, and block the run as **At the cap, a Critical or Important finding left** blocks it,
  the comment naming each queued slice whose log is missing. **`--conducted`** → the relayed stop it names, on the same
  ground.

**The sweep log.** Applies to `<run-root>/sweep.md`, the sweep's progress log: git-ignored, append-only scratch you
own. Seed it once, with a header and `sweep-base <full commit>`, the scope branch's tip at that moment (`git -C
<run-root>/scopetree rev-parse HEAD`). Keep a log that exists, and never reseed it.

- Every sweep dispatch names the sweep log as its progress log and no slice's progress log, so the run trace files it
  under `scope`.
- The sweep log takes the `dispatch:` marker of `implement-full.md`'s `## Progress log (per slice)` before each
  dispatch and each resume message, and its current-entry rule.

**Collect.** Applies to each queued slice not yet under a `## <id>` heading in the log. Read
`<run-root>/reports/<id>/progress.md`, and append under that heading the still-open findings of the slice's last review,
in full: the `Open Minors` entry written at queueing (`implement-full.md`'s **A Minor-only verdict merges the slice
into the Minor queue**), as the later entries of that log leave it. A queued slice whose log holds no `Open Minors`
entry, a missing log included, is first reviewed again. A list left empty runs no cycle, and the sweep ends as on a
clean verdict.

**A queued slice reviewed again.** Applies to a queued slice whose findings nobody can read. Take its `range`
`<base>..<tip>` from `scope.js get slices`, seed a missing progress log with a header and the line `records lost`, write
the `dispatch:` marker, and dispatch a fresh `superdev:slice-reviewer`. Hand it only these values:

- the slice's `spec` and `acceptance`, read from the store, and the global constraints;
- the subject, the slice's range `<base>..<tip>`, and the current scope tip to judge it at, both as full commits;
- the progress-log path and the heading `Review — post-merge`;
- the verify skill's path, or `none`.

Run no fix cycle on its verdict. Append an `Open Minors` entry to the slice's log with every finding the review lists,
whatever its severity, each with its remedy, and every warranted cut, or `none`. Defer a finding as
`implement-full-fix-cycle.md`'s `## Deferring a finding` states. Collect from that entry.

**A queue entry nobody read stays.** Applies to a queued slice with no `range` on record, which no review can be limited
to. It contributes nothing and stays queued, and the run's final report names it: after each `minors clear` of this file,
run `scope.js minors add <id> --root <run-root>` for it.

**Each cycle.** Applies to every sweep cycle, each counting toward the cap of 3. Append `cycle <n> base <full commit>`,
the scope tip the cycle began from, when the cycle starts, then run these steps in order.

1. **Fix.** One `superdev:implementer` sweep fix, in the scopetree, wrapped in the after-step pair, `scope-findings.md`'s `## The after-step check`, with the id `sweep-<n>`. Pass the model you judge right for its list, weighing
   `skills/implement/SKILL.md`'s `## A mechanical finding`, or none for the agent's default. Hand it only these values:
   - the list, each finding quoted with its remedy: every collected finding in cycle 1, and every finding the last
     re-review lists open in a later cycle or a reopened cycle 1;
   - `<sweep-base>`, the sweep log path, and the heading of its self-check entry, `Self-check — sweep cycle <n>`;
   - the `<run-root>/dod.md` path, read-only, with no listed lines;
   - the range base from `scope.js base resolve`, for the same-defect search over `<range-base>..HEAD`;
   - the verify skill's path, or `none` (`skills/implement/SKILL.md`'s **The config**);
   - the feature's change type and the scope anchor's store reference: its fix commits' messages take both, per
     `commit-messages.md`.

   Tell it to fix the list and to work its sibling surfaces, per `skills/implement/SKILL.md`'s **Sibling surfaces**.
   `agents/implementer.md` owns the rest: `## The sweep fix dispatch`, `### Sibling surfaces`, `### Running tests`,
   `### A dependency you add`, `### Edit tools`, `## A failing test your slice did not cause`,
   `## Self-check`, and `## Report`.
   - **A warm cycle.** A cycle whose list holds only Minor findings continues the previous sweep implementer through
     SendMessage, per `scope-findings.md`'s `## Warm cycles`. Cycle 1 has no earlier implementer and dispatches fresh,
     and so does a cycle whose list holds a Critical or Important finding.
   - **The sibling check.** Wait for the dispatch's end, then run `skills/implement/SKILL.md`'s **The sibling check**
     over the scopetree, and send a missed sibling surface back in the same cycle.
2. **The sweep's self-check.** The sweep implementer appends a fresh entry headed `Self-check — sweep cycle <n>` to the
   sweep log before its report, as `agents/implementer.md`'s `## Self-check` states for a sweep fix dispatch, on a
   fresh dispatch and on a resume alike. A report whose sweep log holds no entry under the current cycle's heading
   below its last `dispatch:` line goes back in the same cycle; an entry above that line counts for none.
3. **Re-review.** **The sweep's re-review is always a fresh `superdev:slice-reviewer`**, never a resumed one. Pass the
   model you judge right for the fixed list, weighing `skills/implement/SKILL.md`'s `## A mechanical finding`, or none
   for the agent's default. Hand it only these values:
   - the subject, the sweep's range, from the tip the latest earlier review read (`<sweep-base>` on the first) to the
     current tip, both ends full commits;
   - the sweep log path, the heading `Review — sweep cycle <n>`, and the global constraints;
   - the deferred findings, per `implement-full-fix-cycle.md`'s `## Deferring a finding`;
   - the verify skill's path, or `none`: configuration, never report text.

   Hand it no text from an implementer's report. `agents/slice-reviewer.md`'s `## Sweep review`, `## Run-trace
   findings`, `## Progress-log append`, and `## Report` own the rest. After it returns, append your own outcome line,
   send a missing current entry back to the same reviewer through SendMessage, and read the entry for the fix list.
   Defer a Minor that states an enhancement whose remedy adds a capability the plan never named, per
   `implement-full-fix-cycle.md`'s `## Deferring a finding`. A Minor that states a defect stays on the fix list,
   whatever its remedy adds (INV-0250).

**The sweep's end.** Applies to every sweep re-review. The cycle ends the sweep when the re-review lists no finding
outside the deferred ones, or after cycle 3. No cycle dispatches an implementer when its list would
hold only deferred findings. A Minor the sweep's own fix introduced stays in the fix list until a
re-review lists none or the cap arrives.

- **Clean verdict** → run `node "${CLAUDE_PLUGIN_ROOT}/scripts/scope.js" minors clear --root <run-root>`.
- **At the cap, Minors left** → the run's final report names each remaining Minor with the slice that left it, then
  `minors clear` runs.
- **At the cap, a Critical or Important finding left** (a deferred one excluded, and the findings **At
  the cap, Minors left** names excluded) → block the run as a blocked slice does, per `scope-mode.md`'s `## Unattended`,
  attended or unattended, asking no question, and as a relayed stop under `--conducted`, per `scope-mode.md`'s
  `## Conducted`. Under `--conducted` the question line names each remaining finding and no anchor comment is written
  (INV-0223). Otherwise the anchor comment names each remaining finding and the way back, worded as
  `neutral-text.md`'s `## The rule` states: an operator starts the implementation step on the scope again and stays
  with it, which reopens the sweep (`## A resumed sweep`). The Next block's `Blocked:` line names the sweep's cap, and
  its fence holds `/superdev:implement` on the scope, without `--unattended`. The queue stays.
- **A denied dispatch** of the sweep's implementer or reviewer → read `implement-full-denied.md` and follow its `## A
  denied dispatch`.

## A resumed sweep

**Continue from the log.** Applies to a resumed run whose queue is non-empty and whose slices are all `merged`. Read
`sweep.md` for its collected findings, and take the cycle count from the highest `cycle <n>` line after the log's last
`reopen base` line, or in the whole log when it holds none. Continue that cycle from its recorded base, reading the
scopetree's commits since that base and the log's last entry to see which of its steps ran.

- A log with no cycle line starts cycle 1.
- A cycle whose re-review verdict is in the log ended.
- Cycle 3 ended with a verdict **The sweep's end.** settles without a block (clean or
  Minors left) → that outcome applies at once.

**A sweep that stands blocked.** Applies where cycle 3 ended with a Critical or Important finding left.

- **Attended** → reopen the sweep with no question asked. Append `reopen base <full commit>`, the scope branch's
  current tip, to the log, and start cycle 1 again from that tip. Its fix carries every finding the last re-review
  listed open, and the cap of 3 counts the cycles after that line.
- **`--unattended`** → block again as the cap outcome does. No standing answer reopens a sweep. **`--conducted`** →
  the relayed stop again, on the same ground.
