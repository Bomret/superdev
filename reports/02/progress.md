# Progress log — slice 02: The unattended-deploy opt-in line

dispatch: implementer
- Started: slice 02, config unattended-deploy key + seed opt-in rule. Survey of tests: only tests/scope-config.test.js covers `config`; extended it.
- Decision: key `unattended-deploy` added to KEYS in lib/config.js with UNATTENDED_RE (same form as POSTURE_RE), read via fromDoc so --at/refusals match posture. Usage text and help test updated.

Self-check — build
- Plain/backticked/placeholder-before/fenced/another-value/seed/no-doc: covered by test 'config unattended-deploy prints allowed...'; a wrong impl that matched any `Unattended deploy:` line fails the 'denied' and placeholder cases.
- --at: covered ('reads the line at that commit'): line added later reads absent at `old`; a wrong impl reading the working tree fails it.
- Refusals (unreadable doc, unheld commit): covered in the same --at test; shares readConfigDoc with posture.
- Seed reads absent: covered, test reads the real seed file.
- Trace: failing tests committed (5314daf8) before the implementation (39f48aa6); fail-to-pass outcome: fail-to-pass (control=0,put-back=1).

implementer: DONE, 5070a85f..39f48aa6 (2 commits), fail-to-pass control=0,put-back=1

dispatch: slice-reviewer

## Review — cycle 0

### Issues
#### Critical (must fix)
None.

#### Important (should fix)
- plugin/references/deployment.md:38-39 · The seed states "The line is read at the merge, so a scope branch cannot grant itself the opt-in." That is false. Ship reads the line with `config unattended-deploy --at <merge-commit-sha>` (INV-0228: "at the merged tip"), and a squash merge commit carries the scope branch's own edits to `docs/agents/deployment.md`. A scope branch that adds `Unattended deploy: allowed` therefore has the line at the merge commit, and the afk ship deploys. ADR 0306 and INV-0228 make no such claim; the sentence goes beyond the spec. · Why it matters: this is a safety rule (INV-0228, class safety) in shipped seed prose that `/superdev:setup` copies into adopters' documents. It tells the operator the opt-in is tamper-proof against the run's own branch, and under afk the merge runs with no operator present. An operator who trusts the sentence leaves that path unwatched. · How to fix: delete the sentence, or replace it with a true one, for example "The line is read at the merge commit, which includes the merged branch's own changes to this document." If the plan intends the opt-in to resist a self-grant, that is a design change for ADR 0306 and INV-0228 (for example, reading the line at the merge commit's first parent, the base before the merge). Raise it with the controller rather than build it in this slice.

#### Minor (nice to have)
None.

### Simplicity (first review only)
Lean already. Ship.

### After reading the progress log
- Added: none. The self-check's claims (each acceptance case covered by the two new tests in tests/scope-config.test.js, refusals shared through `readConfigDoc`, failing tests committed in 5314daf8 before the implementation in 39f48aa6) agree with the diff and the trace. The self-check does not mention the seed sentence flagged above. No dependency was added.
- Raised: none.

Blind-pass notes (no findings):
- Implementation: plugin/lib/config.js:32 `UNATTENDED_RE = /^Unattended deploy:\s*`?allowed`?\s*$/m` follows route.js:18's `POSTURE_RE` form. The key is read through `fromDoc('deployment.md', …)`, which goes through `readConfigDoc`, so `--at`, the unheld-commit refusal, the unreadable-document refusal and missing-document-as-absent behave as for `posture` (INV-0213). Fenced lines count, as for posture. A CRLF line still matches because `\s*` absorbs the `\r`.
- Acceptance: every listed case is pinned in tests/scope-config.test.js:227-262: plain, backticked, a placeholder line before the opt-in, a fenced line, another value, the placeholder alone, a trailing word, no line, no document, the real seed file read as absent, `--at` before and after the commit, an unheld commit, and an unreadable document (a directory).
- Seed: no seed line matches the regex (the template line carries `` `<allowed, or remove this line>` ``, and the prose names `allowed` mid-line only). The "no unattended run deploys" sentence carries the afk exception. The rule sits under `## Posture` as `### Unattended deploy`, which setup's seed-gap matching (setup SKILL.md §0 Seed gaps) picks up with no setup edit.
- Run trace: one `run path pass` at 39f48aa6, tree clean, `node tests/scope-config.test.js`. `fail-to-pass-check 5070a85fa70c7b28a02fa41653de35bf7df9e551..39f48aa67255bfa304a1ae76f9e6bd6c61be90ce --window toolu_01Dk7Q1o1ahqpv7pJEEYYAd9` → `fail-to-pass`, and its command covers the one test file the range changes. `untraced` over the same range and window lists no path. No implementer suite run.
- ⚠️ cannot verify from diff: INV-0228's ship half (plugin/skills/ship/SKILL.md) belongs to a later slice.

### Verdict: specification ✅   |   quality: changes-needed

slice-reviewer: spec ✅ quality changes-needed, 1 Important
operator decision (2026-12-05): the opt-in is read at the base, the merge commit's first parent, never at the merged tip; DoD line 11 stands, INV-0228 and ADR 0306 are reworded to match.

dispatch: implementer

## Self-check — fix cycle 1
- Finding 1 (Important). Demand: the seed's "The line is read at the merge, so a scope branch cannot grant itself the opt-in" is false against INV-0228's "at the merged tip"; the operator decided the opt-in is read at the base, the merge commit's first parent, never at the merged tip. covered: b8d0f049 rewrites plugin/references/deployment.md to "document on the base before the merge (the merge commit's first parent)" and "Ship reads the line on the base before the merge, so a line the scope branch itself adds never counts for that branch's own ship"; INV-0228 now reads "on the base before the merge (the merge commit's first parent, never the merged tip)"; ADR 0306 line 30 names the same read point and that a scope branch cannot grant itself the opt-in. No RED test: a false prose claim, the verb is correct and unchanged (`config unattended-deploy --at <commit>` reads the commit it is handed).
- Sibling surfaces: grep of `Unattended deploy`, `unattended-deploy`, `merged tip`, `grant itself`, `opt-in` over CONTEXT.md, README.md, docs/agents, plugin found no other statement of the read point. plugin/skills/ship/SKILL.md names no opt-in read point (its deploy gate reads posture and targets at the branch tip and merged tip); slice 03's, unedited.
- Run: `run-tests.js --related` on the three prose paths stopped at the inherited INV-0226 invariant-check failure; no code or test changed.

implementer (fix cycle 1): DONE, 39f48aa6..b8d0f049 (1 commit), prose only, no fail-to-pass

dispatch: slice-reviewer

## Review — cycle 1

### Issues
#### Critical (must fix)
None.

#### Important (should fix)
None.

#### Minor (nice to have)
None.

Blind-pass notes (no findings):
- Range 39f48aa67255bfa304a1ae76f9e6bd6c61be90ce..b8d0f049bc3ea04c8cbb20dc94f521d35a99c73b is one commit, prose only: docs/adr/0306-afk-drives-each-anchor-through-its-close.md:30, docs/invariants.md:1837 (INV-0228 Statement), plugin/references/deployment.md:36-39. All three now state one read point, the base before the merge (the merge commit's first parent), matching the operator's 2026-12-05 decision. The seed's claim that a scope branch's own line never counts for its own ship is now true under that read point: a squash merge commit's sole parent, or a merge commit's first parent, is the base tip, which holds none of the branch's edits.
- Seed still reads `absent`: `UNATTENDED_RE` (plugin/lib/config.js:32) is line-anchored, and at b8d0f049 the only seed lines containing `Unattended deploy` are the heading (deployment.md:33), the mid-line prose mention (:36), and the placeholder template line (:43), none of which match.
- Sibling statements: grep over CONTEXT.md, plugin/skills, plugin/references, docs/invariants.md and ADR 0306 finds no other statement of the opt-in's read point. ship/SKILL.md's deploy gate reads posture and targets at the branch tip and merged tip; the opt-in read is slice 03's ship step (INV-0228 Paths names ship/SKILL.md; ⚠️ cannot verify from diff).
- Run trace: `fail-to-pass-check` slice range 5070a85fa70c7b28a02fa41653de35bf7df9e551..39f48aa67255bfa304a1ae76f9e6bd6c61be90ce (window toolu_01Dk7Q1o1ahqpv7pJEEYYAd9) → `fail-to-pass`; fix range 39f48aa67255bfa304a1ae76f9e6bd6c61be90ce..b8d0f049bc3ea04c8cbb20dc94f521d35a99c73b (window toolu_016mH8hWYXoKrrNJpeahCAVc) → `no-test-change`. `untraced` lists no path for either window. No implementer suite run.
- Gap (note): the reviewed tip b8d0f049 has no passing recorded run. The last passing `run path` is at its parent 39f48aa6 (clean, tests/scope-config.test.js). The range changes only Markdown, and the one changed file a test reads (the seed, read as a deployment document) still matches no line by the regex above.

### After reading the progress log
- Added: none. The fix self-check's claims (three prose paths rewritten to the first-parent read point, no sibling statement elsewhere, no RED test since the verb reads whatever commit it is handed) agree with the diff and the trace. Its `--related` run stopped at the expected INV-0226 invariant-check failure (global constraints).
- Raised: none.
- Earlier findings: plugin/references/deployment.md:38-39 false "read at the merge, so a scope branch cannot grant itself the opt-in" (Important) — closed (b8d0f049: seed :36-39, INV-0228 at docs/invariants.md:1837 and ADR 0306:30 all name the merge commit's first parent, so the self-grant claim is now true and consistent across the three owners).

### Verdict: specification ✅   |   quality: approved

slice-reviewer (cycle 1): spec ✅ quality approved, 0 findings
