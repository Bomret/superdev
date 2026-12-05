# Progress log — slice 03: Submit-pr and ship carry an afk run past the pull request

dispatch: implementer

- start: slice 03, submit-pr afk ship start, ship afk start rules, scope-mode/response-shapes prose, past-pr-skills afk check.
- decision: selftest vectors for past-pr-skills live in scripts/drift/selftest/base-branch-ship.test.js; extended there.
- decision: opt-in read at `<merge-commit-sha>^1` per operator decision.
- decision: the scanner edit was written through a script rather than Edit, before its vectors; fail-to-pass shown by stashing the scanner (selftest failed) and restoring it (passed).
- decision: an afk ship without the opt-in blocks the anchor in the store (comment naming pending targets) and stops before hand-off.

## Self-check — build

- Submit-pr without consent: "`none` -> take No ship question"; No ship question now reads "an unattended run without afk consent". covered (prose).
- Ship `--unattended` without consent: ship section 1, "`none`, or no slug -> refuse before any write". covered (prose).
- Refusals: The afk start, "Every refusal blocks the anchor ... step clear where this file names step block ... Blocking steps 1 and 2"; "scope.js consent --root reads none"; CI wait step 2 "An afk start skips this step". covered (prose).
- Standing answers: "each take the answer decline, with no question asked". covered.
- Deploy gating: The afk deploy gate reads `config unattended-deploy --at <merge-commit-sha>^1`; absent -> targets pending, step clear, anchor blocked, stop before Hand off; allowed -> unshown-doc ask then targets. covered (prose).
- Hand merge: "An adopted hand merge follows every rule above". Routes: "An afk start passes --unattended" in The start. covered.
- scope-mode: new "Where it ends" and Blocking step 3 afk exception; response-shapes chain start edited. covered.
- past-pr-skills: selftest vectors catch an afk start lacking `scope.js afk consent` and pass with it; drift-check passes on shipped text. covered; a wrong scanner (no afk check) fails the selftest.
- TDD trace: the scanner preceded its vectors; red shown by stash.
- fail-to-pass (scope.js verb, command `node scripts/drift-check.js --selftest`): outcome: fail-to-pass (control=0,put-back=1)

implementer: DONE_WITH_CONCERNS, 2c173507..75ba7811 (1 commit), fail-to-pass control=0,put-back=1 (after send-back)

dispatch: slice-reviewer

## Review — cycle 0

### Issues

#### Critical (must fix)

- plugin/skills/ship/SKILL.md:44 with :156-157 · **The changed-posture refusal never fires for an afk start** (missing required behaviour; unchecked assumption). The afk start's standing answer turns the changed-posture ask into a decline, but the ask itself only arises on "A start under carried consent, with either print above" (:156) or "A `--conducted` start" (:157). An afk start is neither, so a pull request whose diff changes `docs/agents/deployment.md` (posture, target commands) or the `## CI` section (the named checks) gets the print and then merges with no ask and no decline. The acceptance lists "a changed posture" as a refusal that must merge nothing, block the anchor, and leave consent `none`. The safety effect: a scope branch can rewrite the target commands, base's first parent carries `Unattended deploy: allowed`, and §5 then runs the scope-authored commands unattended. A scope branch can also drop named checks so the CI gate waits on fewer checks. Fix: make the deploy gate's ask apply to an afk start as well (for example "A start under carried consent, an afk start, with either print above" at :156, or an afk bullet beside :157 that declines with no question, as **The relayed asks** reasons for `--conducted`: the consent that started the run named none of the changes). The afk start's decline then takes **Every refusal blocks the anchor**.

#### Important (should fix)

None.

#### Minor (nice to have)

- plugin/references/response-shapes.md:59, :58, :79-80 and plugin/references/scope-mode.md:258; plugin/skills/ship/SKILL.md:50 and :352 · **Prompt-concept overlap** (same-instruction pairs). (a) response-shapes:59 "An unattended run carries `--unattended` to each start" and response-shapes **How it starts** step 2 ("plus `--unattended` when its own run is unattended"): same condition (a start from an unattended run), same instruction. (b) response-shapes:59 "ends at submit-pr unless afk consent covers it" and scope-mode:258 **Where it ends**, which submit-pr and ship both direct their reader to: same condition, same instruction. (c) ship:50 "The verify-ship and wrap-up starts carry `--unattended`" and ship:352 "An afk start passes `--unattended` to that command": same body, same condition, same instruction. Fix: keep one sentence of each pair (keep response-shapes step 2, scope-mode **Where it ends**, and one of the two ship sentences) and drop or reduce the other to a pointer.
- plugin/references/response-shapes.md:69 · "Under afk the loop prints too: it starts no `/superdev:plan`." states a non-action no rule could take: the repair loop at `submitted` starts only ship or document, never plan, and the bullet before it already makes an unattended run print. It names `/superdev:plan` where no rule reaches it (prompt the positive). Fix: drop the sentence, or, if the spec meant that the afk loop prints ship, fold it into "**`none`, or an unattended run (afk included)** → print ship instead of starting it."
- scripts/drift/scanners/base-branch-ship.js:196-197 · stale comment: "ship names it only to refuse it" no longer holds. Ship now names `--unattended` to run **The afk start** and to pass it to verify-ship and wrap-up. Fix: reword to "ship names it for the afk start" (slice 04 changes the `NO_UNATTENDED_SKILLS` half).
- plugin/skills/ship/SKILL.md:319 · `--at <merge-commit-sha>^1` is unquoted. Under zsh with `EXTENDED_GLOB` set, `^` is a glob operator, and the word fails with "no matches found". The afk deploy gate then reads as "a refused read" and never deploys, even with the opt-in. Fix: write `--at "<merge-commit-sha>^1"`.
- plugin/skills/ship/SKILL.md:49 with :319 · for an adopted hand merge done as a multi-commit rebase merge, the host's `merge_commit_sha` is the last rebased scope commit, and its first parent is a scope commit, so the first-parent read can see a scope-authored opt-in line. Ship's own merge is always a squash, so only the adopt path is exposed. Fix: on the adopt path, read the opt-in at the merge-base of the merge commit and the base before the merge, or name the rebase-merge case as a refused read.

### Simplicity

- plugin/references/response-shapes.md:L59: shrink: restates **How it starts** step 2 and scope-mode's **Where it ends**. Delete the line; both owners already state it.
- plugin/skills/ship/SKILL.md:L352: shrink: "An afk start passes `--unattended` to that command." repeats **The afk start**'s **The routes** bullet (:50). Keep one.
- plugin/references/response-shapes.md:L69: delete: "Under afk the loop prints too: it starts no `/superdev:plan`." governs a start no rule makes. Nothing replaces it.

net: -3 lines possible.

### After reading the progress log

- Added: none. The self-check marks "Standing answers" covered. That claim does not address the trigger gap in the Critical finding, and the finding stands as written. No new dependency is declared, so **Dependency verification** raises nothing. The log records `DONE_WITH_CONCERNS` but names no concern.
- Raised: none.

### Verdict: specification ❌   |   quality: changes-needed

slice-reviewer: spec ❌ quality changes-needed, 1 Critical, 5 Minors, 3 cuts (all warranted: each removes a restated or dead instruction, none breaks a rule)

dispatch: implementer

Self-check — fix cycle 1
- 1 Critical covered: ship deploy gate now has "**An afk start, with either print above** → decline with no question ... takes the declined branch above and **Every refusal blocks the anchor**" (SKILL.md after the --conducted bullet). Wrong impl rejected: afk start merging silently after a changed deployment.md. Rule: read by reading (no executable test).
- 2 covered: removed response-shapes "An unattended run carries --unattended..." line and ship "The routes" bullet; step 2, scope-mode Where it ends, ship "The start" kept.
- 3 covered: dropped "Under afk the loop prints too..." sentence.
- 4 covered: comment now "ship names it for the afk start".
- 5 covered: `--at "<merge-commit-sha>^1"` quoted; only other ^1 in shipped prose is final-reviewer.md:53 (outside slice files, an agent-dispatch range, observation only).
- 6 covered: adopted hand merge reads at `merge-base <tested-head> <merge-commit-sha>`; rule stated beside the read.

implementer (fix cycle 1): DONE, 75ba7811..e2b3d245 (1 commit), prose and a comment, no test-path change

dispatch: slice-reviewer

## Review — cycle 1

### Issues

#### Critical (must fix)

- plugin/skills/ship/SKILL.md:319 · **The adopted-hand-merge opt-in read lands on the scope's own tip for a merge-commit hand merge** (unchecked assumption; introduced by this fix cycle). The new rule reads the opt-in at `git merge-base <tested-head> <merge-commit-sha>` for every adopted hand merge. When the operator hand-merges with the host's merge-commit method, `<tested-head>` is an ancestor of the merge commit, so the merge-base is `<tested-head>` itself: the scope branch's tip. A scope branch that adds the `unattended-deploy` opt-in line then grants itself the opt-in, and §5 runs the targets unattended. That contradicts the operator decision (2026-12-05), INV-0228, the spec's "an adopted hand merge follows the same rules", and the same sentence's own "Never read it at the merge commit or the tip". For that merge method `<merge-commit-sha>^1` was the correct read, and the fix replaced it. A squash hand merge is safe but reads at the fork point instead of the base before the merge, so an opt-in base gained after the fork reads `absent` (fail-safe, not the spec's commit). Fix: on the adopt path, read the opt-in both at `"<merge-commit-sha>^1"` and at the merge-base, and run targets only when both print `allowed`. Squash: both reads are base commits. Merge commit: `^1` is the base side and refuses a base without the line. Rebase: the merge-base is the fork point on base and refuses a scope-only line. A merge-base equal to `<tested-head>` alone may instead be named a refused read.

#### Important (should fix)

None.

#### Minor (nice to have)

None.

Range-level: fail-to-pass-check 2c173507df4fb18504e4e2b93fb2a0c65acdf0fc..75ba7811cac63e09a67e09ceebef1988a89017a5 (window toolu_014MfmB1BEDeSWwjhANx198Z) reads `fail-to-pass`, command `node scripts/drift-check.js --selftest`, covering the selftest file. No finding. Fix range 75ba7811cac63e09a67e09ceebef1988a89017a5..e2b3d24514a8f49682408afd48a03e572e260664 (window toolu_01KeNvfYrdPsWXp82zkcq5qD) reads `no-test-change`. Behaviour judgment: the range changes prompt prose and one code comment (base-branch-ship.js:196-197). No scanner logic changed, so no **Missing fail-to-pass run**. `scope.js untraced` lists nothing for the fix window. For the build window it lists `scripts/drift/scanners/base-branch-ship.js` modified, which the implementer log records as written through a script. Its vectors and the fail-to-pass run cover it, and cycle 0 already read that window, so it is no new finding.

Lens 2 gap: the reviewed tip e2b3d24514a8f49682408afd48a03e572e260664 has no passing recorded run. The last `run` line is at 75ba7811. The fix range changes only prose and a comment, so drift-check (links, the past-pr-skills form) at the tip is unverified by a recorded run.

Other fix-cycle changes checked against the spec: ship:157 adds the afk decline of the changed-posture/named-checks ask, taking the declined branch and **Every refusal blocks the anchor**. That meets the acceptance's "a changed posture" refusal. The removed ship **The routes** bullet leaves ship:352 ("An afk start passes `--unattended` to that command"), which still meets the spec's routes item. The removed response-shapes line leaves **How it starts** step 2 and scope-mode **Where it ends**, which still meet the spec's chain-start item. The dropped repair-loop sentence leaves "`none`, or an unattended run → print ship". That still meets the spec's "prints instead of starting plan", since the loop starts no plan. Quoting `"<merge-commit-sha>^1"` is correct.

### After reading the progress log

- Added: none. The fix self-check's item 6 marks the hand-merge read "covered". That claim does not address the merge-commit method, and the Critical finding stands. No new dependency is declared, so **Dependency verification** raises nothing.
- Raised: none.
- Earlier findings:
  - Critical, changed-posture refusal never fires for an afk start: closed (ship:157 adds the afk bullet, which declines with no question and takes **Every refusal blocks the anchor**).
  - Minor, prompt-concept overlap (a)(b)(c): closed (response-shapes:59 removed, ship **The routes** bullet removed; step 2, **Where it ends**, and ship:352 remain).
  - Minor, response-shapes:69 "starts no `/superdev:plan`": closed (sentence removed).
  - Minor, base-branch-ship.js:196-197 stale comment: closed (now "ship names it for the afk start").
  - Minor, unquoted `^1` at ship:319: closed (quoted).
  - Minor, rebase hand merge reads a scope-commit first parent: closed for the rebase case. The replacement opens the merge-commit case, reported above as Critical.

### Verdict: specification ❌   |   quality: changes-needed

slice-reviewer (cycle 1): spec ❌ quality changes-needed, earlier findings closed, 1 new Critical (hand-merge merge-commit read lands on scope tip)

dispatch: implementer

## Self-check — fix cycle 2

- Finding 1 (Critical, ship/SKILL.md:319). Claim: for a merge-commit hand merge the merge-base is the scope tip, so a scope branch grants itself the opt-in; the remedy reads at `<merge-commit-sha>^1` and at the merge-base and requires both `allowed`. Work in 66eea540: the gate now reads "at two commits: ... `--at "<merge-commit-sha>^1"`, and the same read `--at` the commit `git -C <run-root>/scopetree merge-base <tested-head> <merge-commit-sha>` prints ... Treat the opt-in as `allowed` only where both reads print `allowed`", one uniform rule for ship's squash and an adopted hand merge, with the `^1` quoted and one sentence on why two reads are needed. covered.
- Rule applied: no RED test, because it is skill prose no executable test reaches; verified by reading. The wrong implementation it rejects is a merge-base-only read, which lands on the scope tip for a merge-commit merge.
- Sibling places checked: ship/SKILL.md, references/deployment.md, docs/invariants.md INV-0228, ADR 0306, CONTEXT.md, README, other skills and references, lib/config.js, lib/usage.js, every file in 2c173507..HEAD. Changed: ship/SKILL.md:319, deployment.md (### Unattended deploy), INV-0228 statement, ADR 0306 line 30. No other same-defect instance in the slice's files.
- Test run: `node scripts/drift-check.js` at 66eea540, ok.

implementer (fix cycle 2): DONE, e2b3d245..66eea540 (1 commit), prose only, drift-check run at tip

dispatch: slice-reviewer

## Review — cycle 2

### Issues

#### Critical (must fix)

None.

#### Important (should fix)

None.

#### Minor (nice to have)

- plugin/skills/ship/SKILL.md:319 (also docs/adr/0306-afk-drives-each-anchor-through-its-close.md:30, plugin/references/deployment.md:36, docs/invariants.md INV-0228 Statement) · **The closing "Never read it at the merge commit or the tip" contradicts the procedure above it.** The sentence just before it says that a merge-commit merge "has ... the tested tip as its merge-base". So the second read lands on the scope tip, and the gate is safe only because both reads must print `allowed`. The ADR, deployment.md, and INV-0228 each call both reads "on the base before the merge", but for a merge-commit merge the merge-base read is no base commit. Why it matters: a later editor who trusts "never the tip" could drop the `^1` read as redundant and reopen the cycle-1 Critical. Fix: write "Never treat one read alone as the opt-in. The merge commit is never read" (or similar), and in the ADR, deployment.md, and INV-0228 replace "on the base before the merge (read at ...)" with wording that says both reads must carry the line, without claiming that both commits sit on base.
- plugin/skills/ship/SKILL.md:319-321 · **The two-read rule refuses an opt-in that base gained after the merge-base, and the block comment then names a "missing opt-in" that the base before the merge does carry** (an uncovered input, fail-safe). Two cases. (a) On an adopted hand merge, a line that reached base after the scope's fork point (or after its last base merge) reads `absent` at the merge-base for every merge method. (b) On ship's own squash, §4's base merge makes the merge-base the base sha merged in. So only a line that landed on base between that merge and the host squash is refused. In both cases the acceptance item "with the line, it deploys as an attended ship does" is not met for that input. Nothing deploys unsafely. Fix: accept this as fail-safe and have the block comment say that the opt-in was not found at both reads, naming both commits, so the operator is not told the line is missing. Alternatively, read `^1` alone for ship's own squash (its first parent is always base) and keep both reads for the adopt path only.

Range-level: fail-to-pass-check 2c173507df4fb18504e4e2b93fb2a0c65acdf0fc..75ba7811cac63e09a67e09ceebef1988a89017a5 (window toolu_014MfmB1BEDeSWwjhANx198Z) reads `fail-to-pass` (`node scripts/drift-check.js --selftest`). No finding. Fix range e2b3d24514a8f49682408afd48a03e572e260664..66eea540c866e3c7b54055fb00e80db65e1abaec (window toolu_01KGAeGUP7PUS9AHZjWj2GHu) reads `no-test-change`. The range changes only prose (ship SKILL.md, deployment.md, INV-0228, ADR 0306), and no code path changed, so there is no **Missing fail-to-pass run**. `scope.js untraced` lists nothing for the fix window, and the trace's edit lines account for all four files.

Lens 2 gap: the reviewed tip 66eea540c866e3c7b54055fb00e80db65e1abaec has no passing recorded run. The trace's last `run` line is at 75ba7811. The implementer's drift-check at the tip is unrecorded, and the scope review's runs cover it.

Fix-cycle check against the spec: the gate reads `--at "<merge-commit-sha>^1"` and `--at` the output of `merge-base <tested-head> <merge-commit-sha>`, and treats the opt-in as `allowed` only when both print `allowed`. Squash: both reads are base commits. Merge commit: `^1` is the base side, so a scope-only line fails it. Rebase: the merge-base is the fork point on base, so a scope-only line fails it. An empty merge-base output becomes `--at ""`, which config.js:61 refuses ("needs a commit"). That counts as a refused read, so no target runs (fail-closed). The rule applies uniformly to ship's own merge and an adopted hand merge, and it meets the operator decision (2026-12-05) and INV-0228 against self-granting.

### After reading the progress log

- Added: none. Self-check fix cycle 2 claims the finding is covered. The diff confirms the two-read rule. The two Minors above are outside that claim and stand. The log claims a drift-check run at 66eea540, but no `run` line records it, so the Lens 2 gap stands. No new dependency is declared, so **Dependency verification** raises nothing.
- Raised: none.
- Earlier findings:
  - Critical (cycle 1), the adopted-hand-merge opt-in read lands on the scope tip for a merge-commit hand merge: closed. ship:319 also reads at `"<merge-commit-sha>^1"` and requires both reads to print `allowed`, so the base side refuses a scope-only line.
  - Cycle 0 findings: closed at cycle 1, and none is reopened by this range. The cycle-0 rebase-merge Minor stays closed, because the merge-base read refuses a scope-commit first parent.

### Verdict: specification ✅   |   quality: approved

slice-reviewer (cycle 2): spec ✅ quality approved, 2 Minors, earlier findings closed

## Open Minors
- plugin/skills/ship/SKILL.md:319 (also docs/adr/0306-afk-drives-each-anchor-through-its-close.md:30, plugin/references/deployment.md:36, docs/invariants.md INV-0228 Statement) · The closing "Never read it at the merge commit or the tip" contradicts the procedure above it: for a merge-commit merge the merge-base read IS the tested tip, and the gate is safe only because both reads must print `allowed`; the ADR, deployment.md and INV-0228 call both reads "on the base before the merge", false for that merge method. A later editor trusting "never the tip" could drop the `^1` read and reopen the self-grant hole. · Write "Never treat one read alone as the opt-in. The merge commit is never read" (or similar), and in the ADR, deployment.md and INV-0228 replace "on the base before the merge (read at …)" with wording that both reads must carry the line, without claiming both commits sit on base.
- plugin/skills/ship/SKILL.md:319-321 · The two-read rule refuses an opt-in base gained after the merge-base (adopted hand merge: any line added after the fork or last base merge; ship's own squash: a line landing between §4's base merge and the host squash), and the block comment then names a "missing opt-in" the base before the merge does carry. Fail-safe, but "with the line, it deploys" is unmet for that input. · Accept as fail-safe and have the block comment say the opt-in was not found at both reads, naming both commits; or read `^1` alone for ship's own squash (its first parent is always base) and keep both reads for the adopt path only.
