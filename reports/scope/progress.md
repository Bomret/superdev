dispatch: implementer
scope review fix cycle 1 (feat/afk, cycle base 6029be47): fixing I1, M1, M3-M11.
- I1: the record gains `run` (a UUID init generates and prints as `run <id>`) and `started` (ISO time); `anchor` and `end` need `--run <id>` and refuse a mismatch; `anchor` refuses unless status running.
- M1: the no-opt-in path is a wait, not a refusal: no store comment is written (the afk report names the pending targets from `deploy get`); the child's closing message names them.
- M3: per-anchor survey reads that fail leave the anchor out, stated once in §2's opening (step 5's own sentence folded in); a failed pick re-read keeps the candidate pending and named; a failed ledger/store read in An end records `failed`.
- M8: removing `<dir>` after An end (kept `--output-format json` and the out file).
- M11: the linked-worktree consent case is coverage of existing behaviour, so it passes at its first run.
- Edit-tool breach: one python script edit to plugin/lib/afk-record.js (header comment + parseRecord run/started checks); every other edit went through Edit/Write.

dispatch: implementer
## Self-check — scope review fix cycle 1

- I1 "afk anchor writes to a record of any status" → `anchor` now refuses `the afk record is not running` (afk-record.js anchor()); test `anchor refuses on an ended record, writing nothing`. Wrong impl rejected: a check only on `init`.
- I1 "a stale driver's writes land on the new run's anchors" → record carries `run` (init prints `run <id>`), `anchor`/`end` need `--run` and refuse a mismatch (`run id ... is not the recorded run`); tests `anchor and end refuse a mismatched run id, a stale run after a fresh init included` and `anchor and end refuse a write with no run id`. Wrong impl rejected: an id compared only on `anchor`, or an optional `--run`.
- I1 "the §4 pick never re-checks status" → afk skill term **A lost run**: a refused write, or `afk get` without `status running` and `run <run>`, stops the loop, goes to §6, runs no `afk end`; the pick opens with that read. Resume/discard question names `started` and warns a live driver must stop first.
- I1 usage → usage.js afk init/get/anchor/end lines name `--run`, the `run`/`started` lines and the new refusals; no test asserts that text (grep of tests/ and scripts/ found none).
- M1 "ship blocks the anchor" → ship §5 afk deploy gate: "Leave the scope anchor open and unblocked: this is a wait, not a refusal"; INV-0228 adds "leaves the scope anchor open and unblocked"; afk §4 An end maps `shipped` + open + unblocked to `waiting`, §6 prints pending targets (unchanged, now agreeing).
- M3 → §2 opening sentence names each per-anchor read; §4 pick names a failed re-read; §6 report names it.
- M4 → ship, verify-ship, wrap-up bullets read "`none`, a refusal of the call (read as `none`), or no slug"; submit-pr "`none`, or a refusal of the call (read as `none`)". Pinned opening lines untouched; drift-check passed in the focused run.
- M5 → verify-ship description "an afk ship's route passing `--unattended`"; wrap-up "an afk ship or verify-ship passing `--unattended`"; both start-condition bullets name the route.
- M6 → wrap-up: "it holds on every start except **The afk start**, which answers it, and no carried consent answers it."
- M7 → "one at a time" dropped from Role; §4's "The loop is serial" kept.
- M8 → An end: "remove the anchor's directory with `rm -rf '<dir>'`"; A lost run removes the current `<dir>`.
- M9 → INV-0225 "refuses before any write." 
- M10 → README lists `/superdev:afk`; docs/agents/deployment.md carries the afk exception, no opt-in line.
- M11 → test `consent from a linked worktree reads the main working tree's record` (worktree under `.superdev/scopes/alpha/scopetree`, prints `consent`, no record in the worktree).
- Run trace: RED runs of scope-afk.test.js came before the afk-record.js edits of both increments.
- M10 sibling (coordinator follow-up) → INV-0098 (docs/invariants.md:815) now reads "No other command deploys, and no unattended run deploys, except a ship that afk consent started where the deployment document carries the unattended-deploy opt-in (ADR 0101, ADR 0306, INV-0228)."; `node scripts/run-tests.js --related docs/invariants.md` passed.

dispatch: implementer
scope review fix cycle 2 (cycle base 85b3a75f): m1 (`afk resume`), m2 (`--run` in VALUE_FLAGS).
- m2: RED through `afk end --run -h`, which asksForHelp reads as a help request while `--run` is outside VALUE_FLAGS.
- m1: `afk resume --run <old>` refuses a mismatched id, a record not running, no record, and a damaged record; it writes a fresh run id under the lock and prints `run <new>`. `started` stays the run's first start.

## Self-check — scope review fix cycle 2

- m1 "Resume keeps the recorded run id, so a live first driver passes every check" → `afk resume --run <old>` (afk-record.js resume()) writes a fresh `crypto.randomUUID()` under the lock and prints `run <new>`; the skill's Resume runs it and takes `<run>` from its output. Tests: `resume prints a fresh run id that get prints, and the old id's anchor and end writes refuse`; `resume refuses a mismatched id, an ended record, no record, and a damaged record, writing nothing`. Wrong impl rejected: a resume that reprints the old id, or rotates the id without checking `--run` or status.
- m1 siblings → usage.js `afk resume` line; CONTEXT.md **Afk record** ("fresh at each resume"); ADR 0306 Decision sentence; afk skill `<run>` and **A lost run** terms and §1 Resume branch; afk-record.js header comment. No invariant states the run-id rule (grep of docs/invariants.md).
- m2 "`--run` is missing from `VALUE_FLAGS`" → `--run` added in plugin/scripts/scope.js:648. Test `a --run value that reads like a help flag is a run id, refused as a mismatch, not a help request` spawns `scope.js afk end --run -h` and expects a non-zero exit naming the run id. Wrong impl rejected: leaving `--run` out, which prints help and exits 0.
- Run trace: each RED run of scope-afk.test.js came before the scope.js and afk-record.js edits it covers. Every edit this cycle went through Edit/Write.

dispatch: implementer
- Review fix cycle 1 (scope review, 2nd): C1 ADR 0306/0101 pairing, M2 lock test, M4 ship skill overlap.
- C1: added ADR 0101 to ADR 0306's `**Amends:**` header; the other `**Amended by:** ADR 0306` headers in the range (0096, 0108, 0268) already pair.
- M2: the wait before the "not exited" check is ten times this run's own `afk get` spawn (floor 500 ms, ceiling 15 s, under the lock's 30 s staleness), and the check also asserts the record bytes unchanged.
- M4: the afk section owns both rules; the deploy gate's afk bullet and the CI wait's step 2 are bare cross-references. The deploy-gate bullet's reason moved into **The standing answers**.

## Self-check — scope review (2nd) fix cycle 1
- C1 "ADR 0101's `**Amended by:**` names ADR 0306, which carries no `**Amends:**` naming ADR 0101" → ADR 0306 line 6 names ADR 0101 in its `**Amends:**` header; drift-check prints "every ADR relation header pairs with the reverse header on its target" in the focused run (exit 0).
- M2 "'not exited after 500 ms' passes trivially when spawning takes longer; also assert the record unchanged while held" → wait scales with this run's own spawn time, and `assert.deepStrictEqual([exited, record], [0, before])`. Wrong impl rejected: an `anchor` write that takes no lock rewrites record.json during the wait, so the record comparison fails.
- M4 "ship SKILL.md :45/:157 and :47/:254 state the same rule" → :157 reads "→ **The standing answers**." and :254 reads "An afk start takes **No blocked step before a wait**."; drift-check (past-pr-skills, afk-gated checks) green.
