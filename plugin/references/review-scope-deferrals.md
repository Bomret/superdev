# Review in scope mode: deferred findings

Applies to a scope-mode `/superdev:review` that holds a finding §4.4 defers to a plan. `${CLAUDE_PLUGIN_ROOT}/references/review-scope-mode.md` sends it here. `<run-root>` is the value `review-scope-mode.md` names, and a `§` number names that file's step. `${CLAUDE_PLUGIN_ROOT}/references/scope-findings.md`'s `## Deferred findings` owns the boundary and the record.

## The deferral write

**The write.** Applies to each deferred finding. Make the two steps of `${CLAUDE_PLUGIN_ROOT}/references/scope-findings.md`'s `## Deferred findings` **Deferring a finding**: its duplicate read, which also guards a second `/superdev:review` invocation on the same run, and its bullet. It gets no triage record (INV-0061).

## Re-entry

**Re-entry.** Applies to a deferred finding that `final-reviewer` names a guard-rail remedy for at the scope review, attended, unattended, or conducted alike.

- **The remedy adds no capability** → the finding joins the next cycle's fix list. The dispatch asks the fix implementer for the fixing commit. Resolve the finding by `scope-findings.md`'s `## Deferred findings` procedure, in its order, once that report names the commit and a later re-review no longer lists the finding.
- **The remedy still adds a capability, and the finding states an enhancement** → the finding stays deferred.

**A deferred defect.** Applies at review entry, beside §4.6's read of the related items, to each bullet `scope.js get deferred` prints that states a defect by `scope-findings.md`'s `## Related defects` **A defect or an enhancement** (INV-0125, INV-0250). It re-enters, whatever its remedy adds. Grade it by `${CLAUDE_PLUGIN_ROOT}/references/review-checklist.md`'s `## The effect rule`. It joins the fix list with that grade, and the dispatch asks the fix implementer for the fixing commit. Resolve it by the same `## Deferred findings` procedure once that report names the commit and a later re-review no longer lists it.
