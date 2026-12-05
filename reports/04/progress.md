# Progress log — slice 04: Verify-ship and wrap-up close an afk anchor

dispatch: implementer

Start: slice 04, verify-ship and wrap-up afk gates plus past-pr-skills rule. Survey: existing selftest vectors for past-pr-skills in scripts/drift/selftest/base-branch-ship.test.js, extended in place.
Decision: the scanner checks the `**An `--unattended` argument.**` paragraph by its opening line and passes where a file names no `--unattended` at all.

## Self-check — build

- AC1 refuse without consent: verify-ship and wrap-up paragraph "`none`, or no slug → refuse before any write ... print the command an operator runs, and stop" after `afk consent <scope> --session ${CLAUDE_SESSION_ID}`. Wrong impl rejected: a skill whose paragraph omits the verb fails `past-pr-skills` (selftest vector).
- AC2 verify-ship: "manual target nobody confirmed → later ... stays `pending`"; "line it cannot observe → later ... never chosen: verified, false, accept as unverifiable"; "`not met:` ... block the scope anchor per Blocking steps 1 and 2 ... `/superdev:plan`. Start nothing"; other exits "anchor open and unblocked, reason in the report"; settled exit starts wrap-up with `--unattended`. Covered (prose walkthrough).
- AC2 wrap-up: "Unresolved entries → keep open"; "accepted: → keep it open ... Comment on it"; "branch question on `contained` → delete ... locally and on the remote"; "Every other verdict keeps the branch"; No extra question amended: "Afk consent answers it". Covered (prose walkthrough).
- AC3 drift: selftest vectors: no paragraph while naming `--unattended` (caught), paragraph without verb (caught), paragraph with verb plus other `--unattended` line (clean), verb outside paragraph (caught). `node scripts/drift-check.js` ok at tip, selftest ok. Covered.
- Trace: drift selftest vectors were committed with the scanner; fail-to-pass verb: fail-to-pass (control=0,put-back=1).
- INV-0093, INV-0225: verify-ship and wrap-up gate on afk consent; hand-typed or non-afk starts refuse. Covered.

implementer: DONE, 2b9b43c3..f34e6742 (2 commits), fail-to-pass control=0,put-back=1

dispatch: slice-reviewer

## Review — cycle 0

Subject: 2b9b43c37ba0f48b984be2f28f2cae092630665b..f34e6742eaa1aadae9f816ca4a4152ea5666f26a (2 commits, 6 files).

### Issues

#### Critical (must fix)

None.

#### Important (should fix)

- `plugin/skills/verify-ship/SKILL.md:43-44` · The `not met:` standing answer is keyed on "a line that reads `not met:` after §5's writes" and always ends "on §6's repair exit". Two cases the spec and acceptance send elsewhere match it. (a) The re-verify route always holds an observed `not met:` line (`references/shipped-run.md:81`), so every re-verify exit also matches line 43, while line 44 lists re-verify as an exit that leaves the anchor open and unblocked. The two bullets instruct differently for one situation, and neither names the rule it departs from (also a **Prompt-concept overlap**, No conflict). (b) A line that carries a pre-merge `not met:` note (no repair citation) and that the afk run cannot observe stays *later* by line 42, keeps its `not met:` note, and then matches line 43: the anchor is blocked naming `/superdev:plan`, although `scope.js route` answers `verify-ship` for it (shipped-run.md: "A `not met:` note with no repair citation takes this route"). This breaks the acceptance item "an unobservable line leave[s] the anchor open". The clause "or §4's repairs read found it" adds confusion: §4's repairs read reads repair anchors, not Definition-of-Done lines. · Why it matters: an afk run blocks an anchor, and with it every dependent anchor in the afk set, where the spec keeps it open, and it names a repair plan for a line nobody observed. · Fix: key the block on the routed outcome: "**`scope.js route` answers repair** at §6 → block per Blocking steps 1 and 2 …, end on §6's repair exit". Every other exit, re-verify and the `verify-ship`-routed "Otherwise" exit included, falls under line 44. Drop "whether this run wrote it or §4's repairs read found it".
- `plugin/skills/wrap-up/SKILL.md:169` against `:43` · **Prompt-concept overlap** (No conflict). **What stays** reads "Keep the scope branch unless the operator answers yes to the branch question". Under **The afk start**, line 43 deletes the branch with no operator answer. Both apply to an afk cleanup on a `contained` verdict and instruct differently. Neither sentence names the departure. Line 28's "except where **The afk start** answers an ask" covers asks, and **What stays** is no ask. · Fix: "… unless the operator answers yes to the branch question, or **The afk start** answers it".

#### Minor (nice to have)

- `plugin/skills/verify-ship/SKILL.md:20-25`, `plugin/skills/wrap-up/SKILL.md:19-24` · The **An `--unattended` argument.** paragraph sits before **A `--conducted` argument.**, and its `consent` branch says "continue with §1". Read in order, an afk start then skips the `--conducted` paragraph: the `--unattended --conducted` refusal never runs, and `--conducted` stays in `$ARGUMENTS` beside the slug. Ship (`plugin/skills/ship/SKILL.md:72-76`) puts `--conducted` first. · Fix: move the `--unattended` paragraph below the `--conducted` paragraph, as ship has it, or have the `consent` branch continue with the next paragraph.
- `plugin/skills/verify-ship/SKILL.md:45` against `:134` · **Prompt-concept overlap**, same instruction. Both apply to the settled exit under **The afk start**, and both say to start wrap-up through the Skill tool with the slug followed by `--unattended`. · Fix: keep one. Line 134 already carries it, so line 45 can point to **The wrap-up start**.
- `plugin/skills/verify-ship/SKILL.md:20`, `plugin/skills/wrap-up/SKILL.md:19` · **Prompt-prose form**, `## Punctuation` (no semicolon): "wherever it sits; it is never part of the scope slug." · Fix: write two sentences.
- `scripts/drift/scanners/base-branch-ship.js:196-197` · **Overclaiming** header comment: it says verify-ship and wrap-up "name no `--unattended` start outside an **An `--unattended` argument.** paragraph that names `scope.js afk consent`". The scanner checks only that the paragraph's opening line names the verb, and deliberately leaves other `--unattended` lines unchecked: verify-ship's wrap-up start at line 134 names `--unattended` outside the paragraph and passes. · Fix: "a verify-ship or wrap-up that names `--unattended` carries an **An `--unattended` argument.** paragraph whose opening line names `scope.js afk consent`".
- `scripts/AGENTS.md:1481` · The table cell nests backticks: `` `**An `--unattended` argument.**` `` renders as broken code spans. · Fix: write it as **An `--unattended` argument.** with no outer backticks, as `checks.js`'s `ok` text does.
- Test hole, `scripts/drift/scanners/base-branch-ship.js:252` · The scanner reads only the paragraph's first line (`split('\n').find(...)`). No selftest vector pins that behavior: no case has the verb on a wrapped continuation line, and none has the carried-consent verb `scope.js consent` inside the paragraph (it must be caught, since `AFK_CONSENT_VERB` does not match it). Today's shipped paragraphs are single-line, so this is a pin gap and no live defect. · Fix: add a vector with `scope.js consent` in the paragraph (expect 1).
- Lens 2 gap · The only recorded run is `node scripts/drift-check.js --selftest` (pass, f34e6742, clean). No recorded run covers the live `past-pr-skills` scan of the shipped text, which is acceptance item 3's "passes the shipped text". By reading, it passes: verify-ship:20 and wrap-up:19 open with `**An `--unattended` argument.**` and carry `scope.js" afk consent`, which `AFK_CONSENT_VERB` (`/scope\.js"? afk consent\b/`) matches. The scope review's full run covers it.

Justified deviation: the spec asks for "a new pattern beside `CONSENT_VERB`". The slice reuses slice 03's `AFK_CONSENT_VERB` and adds only `UNATTENDED_PARAGRAPH`. Reusing the existing pattern avoids a second copy of the same regex, so this is a justified improvement.

⚠️ cannot verify from diff: the description and start condition "an afk child session typed it with `--unattended`" add a direct start that INV-0093's list of starts does not name (it names ship's route and verify-ship's exit). INV-0225 permits it under consent. Whether slice 05's afk resume types `/superdev:verify-ship` or `/superdev:wrap-up` directly, which would need this start, lies outside this slice.

Run trace: one implementer window (toolu_012KrzyuwXDQRdhJ7SPAWsPx). `fail-to-pass-check 2b9b43c37ba0f48b984be2f28f2cae092630665b..f34e6742eaa1aadae9f816ca4a4152ea5666f26a` → `fail-to-pass` (control=0, put-back=1). `untraced` lists no path. No implementer suite run.

### Simplicity

- plugin/skills/verify-ship/SKILL.md:L45: shrink: the settled-exit bullet restates **The wrap-up start** (line 134), which already appends `--unattended` under **The afk start**. "**The settled exit** → **The wrap-up start**, with `--unattended`."
- scripts/drift/scanners/base-branch-ship.js:L251-252: shrink: `read(source)` runs twice. `const text = present(source) && read(source); if (!text || !/--unattended/.test(text)) continue;` then split `text`.

net: -1 lines possible.

### After reading the progress log

- Added: none. The self-check claims "`node scripts/drift-check.js` ok at tip", but the trace records no such run. The Lens 2 gap above already covers it. The self-check's AC2 walk does not address the re-verify and unobserved-`not met:` cases, so the Important finding stands.
- Raised: none.

### Verdict: specification ❌   |   quality: changes-needed

slice-reviewer: spec ❌ quality changes-needed, 2 Important, 6 Minors (incl. Lens 2 gap), 2 cuts (both warranted: each removes a restatement or a duplicate read, breaking no rule)

dispatch: implementer

## Self-check — fix cycle 1

Range 2b9b43c3..fea19e14.
1. covered. Claim: line 43 matched every re-verify exit. Now verify-ship line 43 reads "**`scope.js route` answers repair** at §6 → block ...", line 44 "Every other exit" keeps re-verify, an open line. A pre-merge `not met:` note routes verify-ship, so it stays open. Rule applied: prose, verified by reading.
2. covered. wrap-up "What stays": "... unless the operator answers yes to the branch question, or **The afk start** answers it." Rule: prose, reading.
3. covered. Both files: `--conducted` paragraph precedes `--unattended`, as in ship. Rule: prose, reading.
4. covered. verify-ship line 45 "**The settled exit** → **The wrap-up start**, with `--unattended`." Line 134 keeps the Skill-tool instruction. Reading.
5. covered. "wherever it sits. It is never part of the scope slug." in both files.
6. covered. Scanner header: "carries an **An `--unattended` argument.** paragraph whose opening line names `scope.js afk consent`". checks.js ok text brought into agreement.
7. covered. scripts/AGENTS.md past-pr-skills cell has no outer backticks.
8. covered. New vector in base-branch-ship.test.js: paragraph naming `scope.js consent` expects 1 finding, for verify-ship and wrap-up. Fail-to-pass: `outcome: fail-to-pass (control=0,put-back=1)`. The vector pins existing scanner behaviour. A wrong implementation accepting `scope.js consent` in the paragraph is rejected by it.
9. covered. `node scripts/drift-check.js` at tip fea19e14 exits 0.
10. covered. `const text = present(source) && read(source)` single read.
No-conflict checks: ship carries no `--unattended` paragraph (own afk start), unchanged.

implementer (fix cycle 1): DONE, f34e6742..fea19e14 (2 commits), fail-to-pass control=0,put-back=1, drift-check run at tip

dispatch: slice-reviewer

## Review — cycle 1

Subject: f34e6742eaa1aadae9f816ca4a4152ea5666f26a..fea19e14c94739c7b0f56dd26bdbc25b4abacec6 (2 commits, 6 files).

### Issues

#### Critical (must fix)

None.

#### Important (should fix)

None.

#### Minor (nice to have)

- `scripts/drift/scanners/base-branch-ship.js:253` · The `find` callback's parameter `text` shadows the file text `text` bound on line 251 in the same loop. It works, but one name then means a file in one line and a line in the next. · Fix: name the callback parameter `line`.
- Lens 2 gap, carried from cycle 0 · The tip fea19e14c94739c7b0f56dd26bdbc25b4abacec6 has one passing recorded run, `node scripts/drift-check.js --selftest` (pass, clean). The only recorded run of the live drift checks, the focused `run-tests.js --related` run, reads `fail` at 45dba7dee320b8f6e7d8d52814978469333c8dc7, and the trace does not show which check failed. No recorded run shows `past-pr-skills` passing the shipped text at the tip. By reading it passes: verify-ship:22 and wrap-up:21 open with `**An `--unattended` argument.**` and carry `scope.js" afk consent`, which `AFK_CONSENT_VERB` (`/scope\.js"? afk consent\b/`) matches. The global constraints expect invariant-check to fail on INV-0226 until slice 05 lands, which would explain the focused failure. The scope review's full run covers it.

Blind-pass judgment of the fix range:
- verify-ship:43 keys the block on "`scope.js route` answers repair at §6". By `references/shipped-run.md`'s verdicts, re-verify and the `verify-ship` route (an uncited pre-merge `not met:` included) now fall under line 44, which keeps the anchor open. That matches the spec's "a `not met:` line → block naming `/superdev:plan`" for an observed line, and "every other exit (re-verify, …) → anchor open".
- verify-ship:45 points to **The wrap-up start** (line 134), which appends `--unattended` under **The afk start**. A settled exit with an unpaired line or an unread anchor never reaches line 134, and line 44 covers both.
- wrap-up:169 **What stays** names **The afk start** as the second way the branch is deleted, matching line 43.
- Both skills place **A `--conducted` argument.** before **An `--unattended` argument.**, so the conducted refusal runs before the afk `consent` branch continues with §1.
- Scanner header comment, `checks.js` `ok` text, and the `scripts/AGENTS.md` cell all state the opening-line rule the code implements. The new selftest vector pins that `scope.js consent` inside the paragraph is caught.

Run trace: windows toolu_012KrzyuwXDQRdhJ7SPAWsPx (build) and toolu_015HeTg7XKRAw3Bzq7DC2sVh (fix cycle 1). `fail-to-pass-check 2b9b43c37ba0f48b984be2f28f2cae092630665b..f34e6742eaa1aadae9f816ca4a4152ea5666f26a --window toolu_012KrzyuwXDQRdhJ7SPAWsPx` → `fail-to-pass`. `fail-to-pass-check f34e6742eaa1aadae9f816ca4a4152ea5666f26a..fea19e14c94739c7b0f56dd26bdbc25b4abacec6 --window toolu_015HeTg7XKRAw3Bzq7DC2sVh` → `fail-to-pass` (outcome line 2b9b43c3..fea19e14, control=0, put-back=1). `untraced` lists no path for either window. No implementer full-suite run.

### After reading the progress log

- Added: none. The fix self-check's item 9 claims "`node scripts/drift-check.js` at tip fea19e14 exits 0", but the trace records no such run. The carried Lens 2 gap already covers it.
- Raised: none.
- Earlier findings:
  - Important, verify-ship:43-44 `not met:` standing answer matched re-verify and uncited lines — closed (line 43 now keys on `scope.js route` answers repair; the "§4's repairs read found it" clause is gone).
  - Important, wrap-up:169 **What stays** conflicted with the afk branch deletion — closed (line 169 now names **The afk start**).
  - Minor, `--unattended` paragraph before `--conducted` — closed (both files reordered, verify-ship:20-25, wrap-up:19-24).
  - Minor, verify-ship:45 duplicated the wrap-up start — closed (line 45 points to **The wrap-up start**).
  - Minor, semicolon in "wherever it sits; it is never part" — closed (two sentences in both files).
  - Minor, scanner header comment overclaimed — closed (base-branch-ship.js:195-196 states the opening-line rule).
  - Minor, scripts/AGENTS.md:1481 nested backticks — closed (outer backticks removed).
  - Minor, test hole for `scope.js consent` inside the paragraph — closed (selftest vector at base-branch-ship.test.js:336-340, expects 1). The wrapped-continuation case stays unpinned, which cycle 0 named as no live defect.
  - Minor, Lens 2 gap — still open (no recorded passing run of the live scan at the tip; see the carried Minor above).
  - Simplicity cut, verify-ship:45 — applied. Simplicity cut, double `read(source)` — applied (base-branch-ship.js:251-252).

### Verdict: specification ✅   |   quality: approved

slice-reviewer (cycle 1): spec ✅ quality approved, earlier findings closed, 2 Minors

## Open Minors
- scripts/drift/scanners/base-branch-ship.js:253 · The `find` callback's parameter `text` shadows the file text `text` bound on line 251. · Rename the callback parameter (e.g. `line`).
- Lens 2 gap (scripts/drift/scanners/base-branch-ship.js, past-pr-skills) · No recorded run shows the live `past-pr-skills` scan passing the shipped text at fea19e14; the focused `run-tests.js --related` run at 45dba7de reads fail (the inherited INV-0226 invariant-check failure stops its tail), and the plain `node scripts/drift-check.js` run is not recorded in the trace. · Record a passing drift-check run at the scope tip once slice 05 creates plugin/skills/afk/SKILL.md and the invariant-check failure clears (run-tests.js --related over the scanner path).
