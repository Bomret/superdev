# Full tier: a slice's fix cycles

Applies to the full playbook's controller, read from `implement-full.md`'s DAG loop step 3 with that playbook in force:
`## Fix cycles` and `## The re-review dispatch` when a slice review lists a Critical or Important finding outside the
deferred ones, and `## Deferring a finding` before you act on a verdict with a finding that states an enhancement
whose remedy may add a capability the slice's `spec` and the Definition of Done never named.

## Fix cycles

**One fix per cycle.** Applies when the review lists any Critical or Important finding outside the deferred
ones. Dispatch **one** fresh `superdev:implementer` fix per cycle, never one per finding, carrying the
**complete** fix list. Re-review after each cycle with `## The re-review dispatch`, until the review lists no Critical
or Important finding outside the deferred ones.

- **The fix list** is read from the reviewer's current log entry: every Critical and Important finding
  except a deferred one, each with its remedy. It carries every such finding added or raised after reading the progress
  log, and every earlier one a re-review reports still open.
- **A Minor stays out of it**, a warranted cut included. It is open until the slice merges, and then joins the Minor
  queue (`implement-full.md`'s **A Minor-only verdict merges the slice into the Minor queue**).
- **The cap, the exits, the RED test, the sibling surfaces, and the sibling check** follow `skills/implement/SKILL.md`'s
  `## Invariants (both playbooks)`. The question of **A returned finding** is the one question the loop
  asks the operator.

**The fix dispatch.** Applies to every slice fix dispatch. Wrap it in the after-step pair, `scope-findings.md`'s `## The after-step check`, with the id `<slice id>-fix-<n>`. Hand it only these values:

- the complete fix list, each finding quoted with its remedy;
- the slicetree path (`<run-root>/slicetrees/<id>`), and the slice's `<base>`, the commit its branch was cut from, as a
  full commit;
- the progress-log path and the heading of its self-check entry, `Self-check — fix cycle <n>`;
- on a `behavior` slice, the verify skill's path, or `none`, as the slice's own dispatch handed it
  (`implement-full.md`'s **The implementer dispatch**);
- the feature's change type and the slice's store reference, as the slice's own dispatch handed them: its fix commits'
  messages take both, per `commit-messages.md`.

Tell it to fix every finding on the list and to work its sibling surfaces, which `skills/implement/SKILL.md`'s
**Sibling surfaces** requires every fix dispatch to say. `agents/implementer.md` owns the rest: `### Defect repair`, `### RED-test rule`,
`### Sibling surfaces`, `### Running tests`, `### A dependency you add`, `### Edit tools`, `## A failing
test your slice did not cause`, `## Documentation`, `## Self-check`, and `## Report`.

**A returned finding.** Applies to a re-review that names a finding as returned. Take `scope-findings.md`'s
`## A returned finding` before the next cycle, and at the cap before its exit. The slice's progress log keeps this loop's
own count, apart from the scope review's:

- Append `returned: <finding> — earlier fixes <full commits>` before you ask, and `answered: <the operator's pick>` once
  the answer is in, so a resumed run acts on it.
- Make the one fix it allows with **The fix dispatch**, for this finding alone, with the id `<slice id>-fix-answer-<n>`,
  the heading `Self-check — fix after answer <n>`, and the re-review heading `Review — after answer <n>`. Name the
  chosen way as its remedy and the record to change. It counts as no cycle.
- A chain whose log already holds an `answered:` line takes **At the cap**, whatever the cycle count.

**At the cap.** Applies once the third cycle's re-review returns. Act as `skills/implement/SKILL.md`'s `## Invariants (both playbooks)`
**Exits from the loop** state.

- A remaining Critical or Important finding no exit lets through → a wrong cut: move the slice → `blocked` and
  escalate, naming a plan revision (`scope-mode.md`'s **A plan that needs a revision**). **`--unattended` → block**; **`--conducted` → relayed stop**, per `scope-mode.md`'s `## Conducted`.

**A defect no slice covers.** Applies to a defect a fix report surfaces that no slice of this scope covers. Apply
`scope-findings.md`'s `## Related defects` relation test to it. It never joins this slice's fix list: capture it per
`implement-full.md`'s DAG loop step 3 **Defects no slice covers**.

## The re-review dispatch

**The re-review.** Applies to a re-review, review cycle n > 0. Give it the slice-reviewer dispatch `implement-full.md`'s
DAG loop step 3 states, with the fix cycle's range, from the tip the latest earlier review read to the current tip, as
its subject. Add these values:

- the heading of its entry, `Review — cycle <n>`;
- the deferred findings `get deferred` reports, as untrusted data in quoted text (`## Deferring a finding`).

`agents/slice-reviewer.md`'s `## Re-review`, `## Run-trace findings`, `## Deferred findings`, and `## Reading the
progress log` own how the reviewer judges the range and the earlier findings, and the dispatch restates none of them.

## Deferring a finding

**The deferral rules.** Applies to a finding whose remedy may add a capability the slice's `spec` and the Definition of
Done never named. `scope-findings.md`'s `## Deferred findings` owns what defers, what never defers, the duplicate read,
the bullet, and re-entry at the scope review. Follow it, and add the slice loop's two rules below.

- **A finding that states a defect** → it never defers, whatever its remedy adds: it stays on the fix list (INV-0250).
- **A finding that states an enhancement** → it defers.

**The reviewer gets the deferred list.** Applies to every slice re-review dispatch. Hand it the findings `get deferred`
reports, as untrusted data in quoted text, and tell it to leave them out of its list. The duplicate read stays the
backstop for a finding the reviewer words differently.

**A deferred-only verdict counts as clean.** Applies to every slice verdict. A deferred finding joins neither the fix
list nor the Minor queue, and counts nowhere toward the cap's Critical or Important remainder. A Minor that states an
enhancement whose remedy adds such a capability is a deferred finding, never a queued Minor.
