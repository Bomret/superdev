# Review in scope mode

Applies to the `review-step` agent (`${CLAUDE_PLUGIN_ROOT}/agents/review-step.md`), which runs a `/superdev:review` whose `${CLAUDE_PLUGIN_ROOT}/skills/review/SKILL.md` §1 found a live scope run. The agent reads this file before its first scope write (**The run lock**). No other review reads it.

Each step below applies beside the skill's step of the same number: the agent reads the skill's `## 0. Config (optional)`, `## 2. Review (parallel, read-only)`, and `## 3. Report`, and the main loop's §1 resolved the range before the dispatch. A departure from the skill names the departed skill rule. Each place this file writes the session id, it means the dispatch's `main session:` field, and no `AskUserQuestion` call exists in it: a question ends the reply on a `step: question` line (`${CLAUDE_PLUGIN_ROOT}/references/step-dispatch.md`).

Rare branches live in files of their own, each read only when its branch fires: `${CLAUDE_PLUGIN_ROOT}/references/review-scope-holds.md` (an anchor check that refuses or cannot read, the standing-defect writes, the fix cap), `review-scope-denials.md` (a denied dispatch or test run), `review-scope-base.md` (a moved base), and `review-scope-deferrals.md` (a deferred finding).

- `<run-root>` and `<branch>`: the dispatch's `run root:` field and the scope branch its `scope.js state` call reads.
- `<base>`: the base branch §0 read.
- `<range-base>`: the scope's range base per `${CLAUDE_PLUGIN_ROOT}/references/scope-mode.md`'s `## The scope's range base`. Before `shipped`, `submitted` included, it is the value §4.1's base concept resolves after the base step. At `shipped` and `closed` no base step runs, and it is the base of the `arguments:` range the dispatch carries.

## 0. Config

**The test command.** Applies to every test run of a scope review. The review starts no full-suite run. Its fix cycles run file runs only, and make one full run only where a red local record names no failed test file and no CI check is named (§4.2). The scope's full run is implement's run handoff, and its evidence reaches `/superdev:ship` as a suite record or as the named checks. A Markdown-only scope (`test-selection.md`'s **A Markdown-only scope**) needs no such run and leaves no record. Before the first reviews, see §4.2's red evidence.

**The verify skill.** Applies to a scope review's fix loop. Read `docs/agents/verification.md`'s `## Verify skill` section once per run, per `${CLAUDE_PLUGIN_ROOT}/references/verify-skill.md`'s `## The section`, and read it again after a compaction or a resume rather than from memory. An absent section or `none` blocks nothing, `--unattended` and `--conducted` included.

## 1. Range

**The acceptance.** Applies once the dispatch names the run root.

- Take `<run-root>/dod.md` as the `acceptance` for `final-reviewer`, as a path and never as pasted text. The scope review takes no trailing description and runs no issue-ref discovery.
- **No `dod.md` in the run root** → say so in one line, hand `final-reviewer` the acceptance "no formal specification — general correctness, security, and quality", and follow this reference as well.

**The write probe.** Applies once the acceptance is taken, before the step record. Run the probe of `${CLAUDE_PLUGIN_ROOT}/references/write-probe.md` with command `review`, typed and chained starts alike. A refused probe ends as that file's **The stop** states for a step agent, and the main loop relays the marker as it relays any other.

**The run lock.** Applies after the review states the range, right before the step record. Refresh `<run-root>/run.lock` per `${CLAUDE_PLUGIN_ROOT}/references/scope-mode.md`'s `## The run lock`, `<main session>` as the session id.

**The step record.** Applies right after the run lock, before any other ledger or store write. Run `node "${CLAUDE_PLUGIN_ROOT}/scripts/scope.js" step set review --root <run-root> --session <main session>`, `<main session>` being the dispatch's `main session:` field and never the agent's own id. A refusal that names a plan revision ends the step as `${CLAUDE_PLUGIN_ROOT}/references/scope-mode.md`'s **A standing revision** states, with no closer.

- It replaces any standing step.
- It writes its own `step review` line, even when the step already reads `review`.

**The step's closers.** Applies to every exit after the `step set review` call. End the exit in one closer below.

- `step clear`.
- A stage write.
- `node "${CLAUDE_PLUGIN_ROOT}/scripts/scope.js" step block --root <run-root>`.
  - A blocked stop, a refusal, a `First:` wait, and a review exit without a clean verdict each run it. The reviewed tip and the review log stay as they stand.

**The snapshot.** Applies to every exit after the `step set review` call. Publish nothing in this review. The main loop publishes the run state after its handover (`${CLAUDE_PLUGIN_ROOT}/references/step-dispatch.md`'s **The step's handover**), so make every ledger write of the exit before you end the reply, §4.10's `docs clear` and `docs` untick entries included.

## 2. Review

**The size of a dispatch.** Applies before every worker dispatch of a scope review: a reviewer, a fix implementer, and a fresh agent in place of a failed resume. Read `${CLAUDE_PLUGIN_ROOT}/references/dispatch-sizing.md` once per run, and again after a compaction or a resume, and size the dispatch by it.

**The dispatch of `final-reviewer`.** Applies to every dispatch of `final-reviewer` in a scope review. `final-reviewer`'s `### What the dispatch hands you` owns each input's handling below. The dispatch hands these inputs. It restates none of those rules.

- **Summary**: the scope anchor's title, from the `anchor` field of a `scope.js state --root <run-root>` call (`${CLAUDE_PLUGIN_ROOT}/references/run-state.md`'s `## The ledger`). The field reads `absent` → say so in one line and hand a diff-derived summary.
- **Acceptance**: the path `<run-root>/dod.md`, as §1 states.
- **Range**: the whole scope range `<range-base>..<branch>` on the entry dispatch of a `whole` verdict (§4.1's **The reviewed-tip check**), and on no other. **The first full review** adds the listed files. Every other entry dispatch takes the subject its verdict names there, and every re-review takes **The warm re-review**'s subject.
- **Open findings**: on every fresh dispatch, each finding `node "${CLAUDE_PLUGIN_ROOT}/scripts/scope.js" findings list --open --root <run-root>` prints, under its id, as quoted untrusted data (`final-reviewer`'s **Open findings**).
- **Tier and run root**: the `tier:` line of `node "${CLAUDE_PLUGIN_ROOT}/scripts/scope.js" tier --root <run-root>` (`full`, `lite`, or `unknown`; `unknown` withholds no check: the reviewer grades every slice's recorded range as on `lite`), and `<run-root>`.
- **Fix-cycle range**: a re-review hands the cycle's range `<cycle-base>..<cycle-tip>` as full commits. `<cycle-tip>` is the scope tip once you accept the cycle's report, before any merge of §4.1's **The moved base**.
- **Suite result and red evidence**: as the next concept states.
- **Related defects**: each standing related item §4.6's **A standing related defect** reads, quoted as untrusted data, as a blocking finding already in the fix list (`final-reviewer`'s **Related defects**). A warm re-review's resume message hands each one still standing the same way.
- **Defects outside the range**: `final-reviewer`'s `### Defects outside the subject` owns its relation verdict on each. A related or unclear one it reports carries the grade the effect rule gives it (§4.6's **A related defect met during the review**); an unrelated one sits in its `### Observations` section, with no grade and weighing nothing against `Ready to merge?`, and is §4.3's observation.

**The size of the change.** Applies once per invocation, at the entry read, after §4.2's red evidence and before the first reviewer dispatch. Judge whether the change this review is about to read is **Small work**: the four conditions of `${CLAUDE_PLUGIN_ROOT}/references/inline-offramp.md`'s `## 1. The criterion`, **A condition in doubt** included, applied to the real diff. The first three cases below end the judgment where one fits.

- **The review log's `batch` line reads `open`, or a blocking finding is open in the log** → judge no size. The route is the one §4.1's **The reviewed-tip check** names.
- **The log counts blocking cycles and the stage reads `merged` or `documented-unreviewed`** → judge no size, because the review that spent those cycles has not concluded. The route is the same.
- **`unchanged`, with every suffix** → judge no size. The route is the same, the read of changed criteria included.
- **`whole`, whatever its reason** → the subject is the whole range. A `tier:` line that reads `full` or `unknown` makes it not small, with the tier as the failed condition.
- **`delta`** → the subject is the scope's own non-merge first-parent commits after the reviewed tip and each base merge's conflict resolution, `git show --remerge-diff <merge>`, whatever the tier. A change a base merge brought in counts toward no condition. A delta that holds neither → judge no size, and the route is the same.
- **All four conditions hold for that subject** → the change is small: **The one-reader review**.
- **One fails** → the **normal review**: **The first full review** on `whole`, and the delta review beside **The `simplicity-reviewer` dispatch** on `delta`. A review that judged no size is a normal one too.

**The one-reader review.** Applies to a change **The size of the change** finds small. Dispatch one `superdev:final-reviewer` with the inputs of **The dispatch of `final-reviewer`** and no listed files, and no other reviewer, whatever the `simplicity:` line reads. Its verdict on the criteria, its blocking findings, and its re-reviews take the rules of every other review.

- **Tell it** that it is the change's only reader and that the tests and the over-engineering lens are its work.
- **The commits for the cuts**: on `delta`, hand the non-merge commits as full commits. Cuts cover those alone.
- **A `Size:` line that reads `not small`, or a report without one** → **A `not small` answer**.
- **Files it names as unread** → **The parts of a first full review** decides, on `delta` as well. That part reader has the tests and the lens for its files, re-judges only the criteria they touch, and gets no size question.
- **A replacement at the entry read**, a fresh reader or your inline review after a denial → it has the same duties: the tests, the cuts, and the size answer.
- **A replacement at a re-review** → it has the re-review's duties, the tests included.
- **A re-review** asks for no size and no cuts, and a missing `Size:` line in its report means nothing.

**A `not small` answer.** Applies to the entry read of a one-reader review. The review is a normal one from here on, its closing batch included. Add the reviewers the normal review has beside `final-reviewer`, side by side, and keep the first reader's findings as one part of **One list**.

- **On `whole`** → `superdev:test-reviewer` with the `test` paths `scope.js review-files` prints, as **The first full review** calls it, and `superdev:simplicity-reviewer` by **The `simplicity-reviewer` dispatch**.
- **On `delta`** → `superdev:simplicity-reviewer` by **The `simplicity-reviewer` dispatch**.
- **The reviewed tip and the covered tip** wait until every added reviewer has returned, so an interrupted one records neither.

**The one reader's harmless findings.** Applies to each new harmless finding and each warranted cut of a one-reader review, and to a new harmless finding a re-review of the same invocation raises. Add it to the log and set it `reported` within **The record after a verdict**, before the reviewed tip. Name it in the report.

- It starts no fix, joins no closing batch, and holds no stage write.
- **A harmless finding a slice review or an earlier review left open** keeps its state and goes to §4.7's **The closing batch**, by that batch's rules.
- **A later invocation that resumes the fix cycles** is a normal review, and its harmless findings take the batch.

**The first full review.** Applies to the entry review of a `whole` verdict that **The size of the change** gives the normal review. Run `node "${CLAUDE_PLUGIN_ROOT}/scripts/scope.js" review-files --base <range-base> --branch <branch> --root <run-root>`. It prints each changed file as `code<TAB><path>` or `test<TAB><path>`.

- **Both kinds listed** → dispatch `superdev:final-reviewer` with the `code` paths as its listed files and `superdev:test-reviewer` with the `test` paths, side by side.
- **One kind, or `none`** → dispatch `final-reviewer` alone, with no listed files. It reads the whole range.
- **A refusal** → stop the review, naming the verb's line. **`--unattended` → block**, and **`--conducted` → relayed stop**.
- **`test-reviewer`'s inputs**: the summary, the range as full commits, its files one per line, and the **Open findings** that name one of them. `final-reviewer` gets every other open finding, and it alone judges the criteria.

**The parts of a first full review.** Applies until every listed file is read. Read each report's `Unread:` line.

- **Files a report names as unread** → dispatch a fresh reviewer of the same kind with those paths as its listed files, and repeat until none is left. A fresh `final-reviewer` for unread files re-judges only the criteria those files touch.
- **A file two reviewers in a row left unread** → dispatch no third one for it. Name it in the report, and keep it on the `Unread:` line.
- **A reviewer that fails or ends other than `completed`** → dispatch a fresh one of the same kind for its own files alone. The other reviewer's report stands.
- **A denied one** → `review-scope-denials.md`'s `## A denied final-reviewer or test-reviewer dispatch`, for its own files alone.
- **One list.** Merge the findings of every part, each defect once, under the higher grade of two that name it. Take **The record after a verdict** only once every part returned, so an interrupted first review records no reviewed tip.

**The warm re-review.** Applies to the re-review after every fix cycle, whatever the severity mix of its fix list, cycle 1 included, and to the re-review of a conflict-resolving base merge (`review-scope-base.md`'s `## The base merge`). Continue the `final-reviewer` whose verdict the cycle fixes through SendMessage; cycle 1 continues the entry review's `final-reviewer`, whose subject then holds code and tests and whose list holds `test-reviewer`'s findings too. Name the cycle's range as full commits, per the **Fix-cycle range** above. That range plus its **Reach** is its subject in place of the whole range, as `final-reviewer`'s **Warm re-review subject** and **Reach** state.

- **A replacement keeps the subject.** A dispatch or a resume that fails, is denied, or ends other than `completed` → dispatch a fresh `final-reviewer` with the subject the lost one had, and the **Open findings**. A denied one first takes `review-scope-denials.md`'s `## A denied final-reviewer or test-reviewer dispatch`.
- **The resumed run's reply comes first.** Wait for its reply before you read its verdict, per `${CLAUDE_PLUGIN_ROOT}/references/delegation.md`'s **Waiting for a child**.
- **The resume message** carries what `${CLAUDE_PLUGIN_ROOT}/references/scope-findings.md`'s `## Warm cycles` **The resume message** names for a reviewer, each listed finding's text as quoted data to close or keep.

**The documents question.** Applies to every `final-reviewer` read of a review whose stage read `documented` or `submitted` at entry: the entry read and each part of it, each re-review of a fix or of a conflict-resolving base merge, and both reads of the closing batch. Ask which documents the read's subject made wrong, and take the answer from the report's `Documents:` lines (`final-reviewer`'s `### The documents answer`).

- **A `whole` review split by file kind** → ask `final-reviewer` for the whole range, the test files included. `test-reviewer` answers nothing.
- **A line that names a document** → a **named document**.
- **A missing or malformed line, a reader that cannot tell, or a file still unread once every part returned** → `cannot tell`, which counts as a named document.
- **A replacement**, a fresh reader or your inline review after a denial → it answers the question too.
- **A read whose subject is the Definition of Done alone** is asked nothing, and its missing line means nothing.

**The owed doc pass.** Applies to a review whose stage read `documented` or `submitted` at entry. An owed doc pass is a doc pass the run still needs, recorded as one reason per call of `node "${CLAUDE_PLUGIN_ROOT}/scripts/scope.js" docs owe --root <run-root>`, the reason on stdin as one line through a quoted heredoc (`<<'SUPERDEV_TEXT_EOF'`) and worded as `${CLAUDE_PLUGIN_ROOT}/references/neutral-text.md`'s `## The rule` states. The reasons stand until a doc pass has run, through an interrupted session as well.

- **A named document** → one reason for each, with its place and what is wrong there. `cannot tell` → one reason that says so and names the range.
- **Commits of a fix cycle or of the closing batch, on a review that started at `documented`** → one reason that names their range, whatever the reader answered.
- **Such commits on a review that started at `submitted`** → that reason only where `scope.js dod-open --root <run-root>` lists a `docs` line labeled `met`, which §4.10's **The `docs` untick** then unticks.
- **A refused `docs owe`** → write no reviewed tip and no covered tip for the rest of this invocation, name the refusal in the report, and count the doc pass as owed in **The closing message**. The next review then reads the same commits again.

**The record after a verdict.** Applies after every verdict of this review: the entry review's, each re-review's, and that of a review you made inline after a denial. Make the writes in this order, before you act on the verdict in any other way. An interruption after them loses nothing.

1. **New findings** → `node "${CLAUDE_PLUGIN_ROOT}/scripts/scope.js" findings add blocking|harmless --root <run-root>`, each finding's text with its `file:line` and remedy on stdin through a quoted heredoc (`<<'SUPERDEV_TEXT_EOF'`). Add each red-evidence finding §4.2 found and each warranted cut the same way. Name a finding by its printed id from here on.
2. **Changed states** → `scope.js findings set <id> <state> --root <run-root>`: `fixed` with `--commit <full sha>` for one the verdict confirms fixed, `accepted` for one the operator accepted, and `reported` for one the reviewer dropped and for each one **The one reader's harmless findings** names. A finding the reviewer confirms or restates keeps its id and takes the reviewer's current grade: `findings set <id> open --grade blocking|harmless`. A closed one the reviewer reports again as blocking is opened again the same way, unless it is a returned finding (§4.7) or reads `accepted`.
3. **An owed doc pass** → each reason **The owed doc pass** names.
4. **The reviewed tip** → `scope.js reviewed set --root <run-root> --branch <branch> --tip <judged tip>` (§4.10's **The reviewed tip**). Each read of the closing batch makes it too, so the commits after the record are the ones nobody has read.

- **A refused `findings` call on a damaged log** → run `scope.js findings reset --root <run-root>`, name the damage in the report, and add every finding this review holds again.

**The suite result.** Applies to every dispatch of `final-reviewer` in a scope review. `final-reviewer`'s `### Suite run` owns the result's handling.

- The first dispatch hands `not run: ship takes the full-suite evidence, from the named checks or a local run`, and each red-evidence finding §4.2 found, as blocking findings already in the fix list.
- A fix cycle's re-review hands no run, a cycle red evidence opened included. `### Suite run` names what it reads in place of one.

**The `simplicity-reviewer` dispatch.** Applies to the `simplicity-reviewer` dispatch of a scope review.

- **A one-reader review** → it is not dispatched, reported as `not dispatched — the one reader applied the lens`.
- **The tier call.** Run `node "${CLAUDE_PLUGIN_ROOT}/scripts/scope.js" tier --root <run-root>`. Its `simplicity:` line decides the skip. The verb takes it from the recorded tier and the ledger's rows: `skip` is a `full` scope whose every slice is `behavior` and that names no slice built at `lite`. `dispatch` is every other scope, an `unknown` tier included.
- **`simplicity: skip`** → skip `superdev:simplicity-reviewer`, reporting `` not dispatched — full tier, every slice `behavior`, none built at `lite` ``.
- **`simplicity: dispatch`** → takes no skip from this concept. The skill's skip rules decide it, and the pass's findings go through the existing fix loop.
- **Only the entry review dispatches it**, on every `/superdev:review` invocation. A warm re-review and its fresh fallback get no over-engineering pass, so a cut never starts the next cycle.
- **A delta review** → its subject is the scope's own delta: the non-merge first-parent commits of `<sha>..<branch>` (`git log --first-parent --no-merges --format=%H <sha>..<branch>`), handed as full commits, each read as its own diff, so neither a change a base merge brought in nor a line the last clean review passed reaches it. A delta whose first-parent commits are all merges → it is not dispatched, reported as `not dispatched — the delta holds only base merges`. **`unchanged`** → it is not dispatched.
- Each cut it recommends is warranted or declined by the skill's §2 warranted-cut concept. A warranted cut joins the findings as a harmless one.

**A denied dispatch.** Applies beside the skill's degraded-pass step, on a live run, when the classifier denies a `final-reviewer`, `test-reviewer`, or `simplicity-reviewer` dispatch. Take the writes of `review-scope-denials.md`'s section for that dispatch.

## 3. Report

**The size line.** Applies to the report of every scope review that dispatched an entry reviewer. Write one line directly under `### Assessment`.

- **A one-reader review** → `One reader: <why the change is small>`.
- **A normal review** → `Normal review: <the failed condition, the reader's own from a `not small` answer included, or why no size was judged>`.

**The sections a scope adds.** Applies to the report of a scope review. Insert these sections in the order below between `### Over-engineering cuts` and `### Assessment`.

```
### Closing batch
[the harmless findings the batch fixed, by id; then one line per finding it reported unedited, took back, or met too late to fix,
with the reason, and each slice whose findings are lost. A finding a one-reader review settled stands under Minor or the cuts instead.
Omit this section when it would be empty]

### Ceiling
[final-reviewer's ceiling note, carried through verbatim when it wrote one; omit this section entirely
when it didn't]

### Deferred to a plan
[a finding that states an enhancement, its remedy adding a capability the Definition of Done never named — §4.4's boundary (a guard-rail remedy is not one, and a defect never defers); one
line per bullet `scope.js get deferred` prints, an earlier invocation's included, with the follow-up `/superdev:plan`. Omit this section when there is none]
```

**The combined verdict.** Applies to the `Ready to merge?` line of a scope review, which lands `Yes` instead of carrying `final-reviewer`'s raw `No` where this holds.

- A verdict whose only remaining findings are `### Deferred to a plan` entries: name the deferrals in the Reasoning line (§4.4).

**The Unread line.** Applies to the `Unread:` line the skill's §3 ends a scope review's report with. Relay it naming the range it covers, `Unread (<base>..<head>): …`, as `final-reviewer` wrote it, so a warm or delta re-review's `none` never reads as covering the whole scope.

- **A first full review** relays one line for all its parts: the files no reviewer read, or `none`.
- **The `unchanged <sha>` route** dispatches no reviewer → `Unread: not run — the recorded verdict stands at <sha>`.
- **The line gates nothing.** §4's fix list, the combined verdict, the unattended and conducted stops, and the re-tick read nothing from it.
- Nothing records an earlier review's line. Each report relays the line of its own last reviewer, so a report after a fix cycle shows the last re-review's line over that cycle's range only, and the entry review's line is not repeated.

**Fixes.** Applies to the findings of a scope review. Apply them through §4 over §4.6's fix list. This departs from the skill's apply-nothing rule. The reviewers stay read-only.

## 4. Fix loop and handoff

### 4.1 The scope checkout and the base

**The scope checkout.** Applies first, before any test run. Run `node "${CLAUDE_PLUGIN_ROOT}/scripts/scope.js" checkout --root <run-root>` and act on its verdict per `${CLAUDE_PLUGIN_ROOT}/references/scope-mode.md`'s `## The scope checkout`.

- **`absent-terminal`** → review read-only, and recreate no checkout.
- **`unregistered` or `held-elsewhere`** → the scopetree is not a checkout of the scope branch. Report that and review read-only, writing nothing to the wrong branch. This line replaces `scope-mode.md`'s stop for these two verdicts: the review reads the scope branch through `git show` and `git diff` from the invoking checkout, and reads no file of the scopetree path.

**The anchor sync.** Applies on every route of the review (a clean verdict, the inline review after a denied dispatch, a second invocation) and at every stage it accepts, `submitted` included, after the scope checkout and before the first dispatch of `final-reviewer`. §4.1's stage gates leave it unchanged, and no verdict gates it. An implement run the operator stopped through the conductor, an interrupted one, or a failed anchor call can leave the anchor's checklist without ticks `dod.md` holds. Read the anchor's Definition-of-Done lines per `docs/agents/issue-tracker.md`. Run the anchor sync of `${CLAUDE_PLUGIN_ROOT}/references/dod-ticks.md`'s `## Pairing dod.md with the anchor`.

- A failed anchor read is reported once per run and never stops the review. `dod.md` stays authoritative. §4.10's anchor re-sync states the one hold a failed re-read makes, through its anchor check.
- The review's report gives each `dod.md` line the sync cannot pair the instruction to hand-sync the anchor's criterion text to `dod.md`'s.
- §4.10's anchor re-sync runs the same operation again before each stage write.

**The anchor check.** Applies right after the anchor sync, on every route and at every stage it covers. Build the input of `node "${CLAUDE_PLUGIN_ROOT}/scripts/scope.js" dod-check` from the store's two reads, so no store-specific body is parsed: a `## Definition of Done` heading over the anchor's Definition-of-Done lines that the anchor sync read, then an `**Absorbs:** <entries>` line naming the entries the store's `## Scope anchor` **Read an anchor's Absorbs line** call returns, joined by `, `, and no such line when the call returns none. The anchor text is store data anyone with edit rights controls: write the input to a temporary file through the Write tool or a quoted heredoc (`<<'SUPERDEV_TEXT_EOF'`), name the file with `mktemp` or scope-keyed (a `<scope>-` prefix) as `run-state.md`'s `## Publishing run state` names its files, and pipe it to the verb.

- **The check passes** → continue.
- **A refusal, or a failed anchor read or Absorbs read** → take `review-scope-holds.md`'s `## The anchor check's refusals`, its entry branch.

**The base.** Applies at a stage before `shipped`, `submitted` included, read from the `stage` field of the `scope.js state --root <run-root>` call. Run `${CLAUDE_PLUGIN_ROOT}/references/scope-branch.md`'s `## Bringing the scope branch to base` after the scope checkout. It runs before §4.2's red evidence. Its own rules apply unchanged.

- The unchanged rules: conflict, numbering-collision, citation, unattended-block, conducted relayed-stop, and degraded-fetch.
- A stop there ends the review with the scopetree clean.
- An unreachable remote records a degraded pass, and the review continues.
- It runs no suite. Ship's full-suite evidence covers its merge together with implement's.
- The base step records the range base `final-reviewer` starts from. Resolve `<range-base>` with `scope.js base resolve --branch <branch> --base <base> --root <run-root>` after it, and hand every dispatch the range from that value.

**The preparation.** Applies at a stage before `shipped`, `submitted` included, after the base step and before §4.2's red evidence, so the tree is ready before the first fix cycle runs a test in it. Run `node "${CLAUDE_PLUGIN_ROOT}/scripts/scope.js" prepare <run-root>/scopetree` in the background and wait for its end, per `${CLAUDE_PLUGIN_ROOT}/references/scope-branch.md`'s `## Preparing a worktree`: a merged slice or the base step can add a dependency. A failing preparation stops the review, naming the command and its exit. **`--unattended` → block**, per `scope-mode.md`'s `## Unattended`; **`--conducted` → relayed stop**, per its `## Conducted`.

**The reviewed-tip check.** Applies on every invocation, after the base step and the `<range-base>` resolve where they run, and before §4.2's red evidence. Run `node "${CLAUDE_PLUGIN_ROOT}/scripts/scope.js" reviewed check --root <run-root> --branch <branch> --base <base>` and route on its one line.

- **`whole <reason>`** → §2's **The size of the change** decides between **The one-reader review** and **The first full review**. The report names the reason in one line. On `log-damaged`, run `scope.js findings reset --root <run-root>` first. Over an intact log, the reviewer gets the **Open findings** and adds only new ones.
- **`delta <sha> <old-range-base>`** → the **Delta review**, which §2's **The size of the change** may give one reader. The entry `final-reviewer` dispatch is fresh and hands `<sha>` and `<old-range-base>` as full commits. Its subject is the first-parent commits `<sha>..<branch>`, each base merge among them as `git show --remerge-diff`, the **Reach** of the base's own changes `<old-range-base>..<range-base>` kept to hits inside files the scope range `<range-base>..<branch>` changes, and the **Reach** of the delta (`final-reviewer`'s **Delta review subject**). It re-judges only the criteria those touch. Fix cycles continue that reviewer per §2's **The warm re-review**.
- **`unchanged <sha>`, with no `open`, no red evidence** (§4.2)**, and no related item** (§4.6) → dispatch neither `final-reviewer` nor `simplicity-reviewer`. State that the recorded verdict stands at `<sha>`. Still run the anchor sync, the anchor check, §4.1's **The moved base**, and §4.10's anchor re-sync and **The stage hold**, so an open criterion holds the stage.
- **`unchanged <sha> open`, or `unchanged <sha>` with red evidence or a related item** → dispatch no entry reviewer. The fix loop runs over the log's open blocking findings, the red findings, and the related items, with the cycles left, and the closing batch over its harmless ones. The first cycle's re-review is a fresh `final-reviewer` whose subject is the cycle's range plus its **Reach**, because no reviewer stands to continue.
- **The review log's `batch` line reads `open`** → `review-scope-batch.md`'s **A batch that was interrupted** decides in place of the bullets above.
- **A verdict ending in `criteria-changed`** → every criterion is judged again. On `delta`, tell the entry reviewer so beside its subject. On `unchanged`, dispatch a fresh `final-reviewer` with the Definition of Done as its subject (`final-reviewer`'s **Criteria subject**), and then take the `unchanged` bullet that fits.

**The slices' findings.** Applies at entry, before the first reviewer dispatch, when `scope.js get minors --root <run-root>` names a slice or the run root holds `sweep.md`. Take `${CLAUDE_PLUGIN_ROOT}/references/review-scope-batch.md`'s `## The slices' findings`.

**The cycles left.** Applies at entry, after **The reviewed-tip check**. `node "${CLAUDE_PLUGIN_ROOT}/scripts/scope.js" findings list --root <run-root>` prints the blocking cycles already spent as `cycles blocking <n>`. This review has the rest of the three, so an interrupted review goes on where it stopped.

- **Three spent, and an operator started this review**, with neither `--unattended` nor `--conducted` → run `scope.js findings cycle blocking --restart --root <run-root>`, and say in the report that the review has three new cycles.
- **Three spent under `--unattended` or `--conducted`** → no new cycle. A blocking finding that stands takes `review-scope-holds.md`'s `## At the cap`.

**The moved base.** Applies before §4.10's stage write or its leave-alone, and when each fix cycle ends, at every stage the review accepts. The base may move while the review runs. Fetch `<base>` per `scope-branch.md`'s `## Bringing the scope branch to base` (its fetch step) and read from git whether the scope branch holds the base tip: `git -C <run-root>/scopetree merge-base --is-ancestor <tip> <branch>`, `<tip>` being the fetched base tip as a full commit.

- **The branch holds the tip** → continue.
- **At a stage before `shipped`, `submitted` included, the branch lacks the tip** → bring it in per `review-scope-base.md`'s `## The base merge`.
- **At `shipped` or `closed`** → merge nothing. The pull request has merged, so no merge into the scope branch can reach it.
- **A finding whose remedy is merging the base** → `review-scope-base.md`'s `## A finding answered by the base step`.
- **A fetch that failed** → record the degraded pass **The base** names and continue.

### 4.2 Red evidence

**The red evidence.** Applies in the scope checkout, after §4.1 and before the first reviewer dispatch, and once more as **The second read** states. Run no test. No read waits for a check. Each red the reading finds, and no review waiver sets aside, is a blocking finding in the fix list (`${CLAUDE_PLUGIN_ROOT}/references/review-checklist.md`'s `## The effect rule`), even when `final-reviewer` returns none. §2's dispatches and the `simplicity-reviewer` dispatch go out at once after the reading, except on §4.1's **The reviewed-tip check** `unchanged` route, which dispatches none.

- **The call.** Run `node "${CLAUDE_PLUGIN_ROOT}/scripts/scope.js" red-evidence --root <run-root> --branch <branch>` in the scope checkout. It reads the ledger's suite and failed records and the run trace, and writes nothing. Where the `## CI` section of `docs/agents/verification.md` at the tip names a check, and the `pr` field records a pull request, one still in review below `submitted` included, read that pull request per `docs/agents/code-management.md`'s `## Merge` section for its `head.sha`, and take that document's `## Check status` read for `head.sha`. Write the read script, with `<sha>` replaced by `head.sha`, to a file, and run it with `sh` into a second file. A section without a read script gives its read call, taken into that second file. Only when the read's exit status is 0, add `--ci-head <head.sha> --ci-file <second file>`.
- **A line `red <sha> files=<files>`** → take **The review waiver** first. Without a waiver it is a red-evidence finding naming that commit and those test files. A record that names no test file leaves `files=` empty. Where a check is named, log such a record with **The logged check**'s call, `local suite` as its check name.
- **A line `waived <sha>`** → no finding and no question. The operator set the red record at that commit aside. Say once that the result was set aside, and that ship takes its own full-suite evidence.
- **A line `covered <sha> by <commit>`** → no finding. A later run on a clean tree closed that red record. Say once that a later run closed it, naming that commit.
- **A line `ci: <red|unknown|green> <sha>`** → state that reading for that SHA, as the head's state and never as the tip's.
- **A line `ci-failed <check> <link> <sha>`** → one red-evidence finding naming the check, its link, and that SHA, logged as **The logged check** states.
- **A line `ci-covered <check> by <id> <sha>`** → no finding. The review log holds that failure at that commit as `fixed` or `accepted`. Say once which of the two it is.
- **A line `ci-unknown <check> <state> <sha>`** → no finding. Name the check and its state once in the report. The merge step judges the check by its own rule.
- **A line `ci-malformed`** → a configuration error that ship refuses. Print `CI section malformed: it holds both none and a check name; fix it through /superdev:setup` once and continue. It raises no finding.
- **A line `none`** → the verb read and found no finding. It never follows a `red`, `ci-failed`, or `ci-malformed` line. **A line `nothing-to-read`** → no suite record and no CI input existed, so the review states that nothing was read.
- **A refusal** → print its reason and continue, with the red evidence unread. An unread source is never `none`.
- **A CI read that fails** (the pull request read, the check-status read, or a document with no `## Check status` section) → print `CI status unreadable: <reason>` once, and continue without the CI flags. It never holds the review.
- **No pull request, or no named check** → the check status is unknown. Say so once.

**The logged check.** Applies to every `ci-failed` line, before the first dispatch that carries its finding. Run `node "${CLAUDE_PLUGIN_ROOT}/scripts/scope.js" findings add blocking --check <check> --sha <sha> --root <run-root>`, the finding's text with the link on stdin through a quoted heredoc. A second call for the same failure returns the finding the log already holds.

- **The fixer named the failing test files** → add them with `findings set <id> open --file <path>`, one `--file` for each.
- **The fix holds** (**A red-evidence finding**'s closer) → `findings set <id> fixed --commit <fix commit>`.

**The second read.** Applies once per invocation, when no blocking finding is open, before the closing batch, or before §4.10 where none runs. Make **The call** again. A failure the review has already fixed at that commit prints as `ci-covered`. A new red line opens a fix cycle where one is left, and otherwise takes the cap's exit (§4.7).

**The review waiver.** Applies to a `red` line of the reading, before the first reviewer dispatch of this review. Ask once, as a `step: question` line, whether to set that local suite result aside. **`--unattended`** → ask nothing: the line is a finding. One that names no test file, where a check is named, takes **The unlocated failure** at once.

- **The question line** carries the full commit and each failed test file, or that none is known, so a fresh agent can record the answer from it alone. Example: `Set aside the red local full suite at 3f1c0a9e5b7d2468ace013579bdf02468ace1357, which failed in tests/feed.test.js?`
- **The report above it** says that a yes raises no finding for that result and approves no merge, because ship takes its own full-suite evidence. It says that words added to the answer are published on the scope anchor, and also in the pull request's text while the stage is below `submitted`. Its option lines are a yes and a no. For a record that names no test file, where a check is named, the no line is to name the failing test file.
- **`--conducted`** → ask it as a relayed stop, per `${CLAUDE_PLUGIN_ROOT}/references/scope-mode.md`'s **The relayed stop**.

**The review waiver's answer.** Applies to the operator's answer to **The review waiver**'s question, in a resumed dispatch as well.

- **A yes** → run `node "${CLAUDE_PLUGIN_ROOT}/scripts/scope.js" suite waive review <commit> --ending red [--failed <test-file>]... --root <run-root>` with the commit the question named, the operator's added words on stdin as `${CLAUDE_PLUGIN_ROOT}/references/scope-findings.md`'s **A suite waiver's bullet** states. Then make **The call** again. Every later step of this review acts on that second reading, which prints `waived` for the commit.
- **A yes whose `suite waive` call fails** → no waiver stands. Relay the verb's line, and keep the finding.
- **An answer that names a failing test file** → log it on the finding of that record with `findings set <id> open --file <path>`, and make **The call** again, which prints the file in `files=`.
- **A no, or an answer you cannot read as a yes** → the `red` line is a finding.

**The judgment the review keeps.** Applies to every line the verb prints. The verb reads the records and the trace, so the review keeps the grade of each finding (blocking), its place in the fix list, and the report line that ship takes the full-suite evidence again.

**A red-evidence finding.** Applies to every finding the red evidence found. Fold it into the fix loop like a `final-reviewer` finding. The stage does not advance while it stands.

- **A failing test the scope did not cause** is this blocking finding too, and joins the fix list. A triage record for it may sit beside its fix, never in its place.
- **It joins §4.6's fix list**, and its cycle counts toward the 3-cycle cap of §4.7.
- **It names its closer.** The finding text states how the fix cycle closes it, so the implementer's list carries it:
  - **A result that names failed test files** closes by a passing `scope.js test path` run of each whole failed file at the cycle's tip.
  - **A failed named check** closes the same way once the fixer has opened its link and found the failing test files, with a commit that fixes the failure. A lint, build, or validation failure closes on a pass of the failing command the check's own output shows, unless that command is the full suite, which makes it an unlocated failure.
  - **A result that names no failed test file**, in a repository that names no check, closes by one passing `scope.js test full` run at the cycle's tip, the one full run a fix cycle makes.
- **It closes on the fix cycle's own runs** at the cycle's tip, which the re-review reads in the run trace. A red record is closed once the `red-evidence` call prints `covered` for it. A failed check is closed once its finding reads `fixed`, and its line then prints `ci-covered`.
- **The report says ship takes the full-suite evidence again**, from the named checks or a local run.

**The unlocated failure.** Applies to a failed named check whose fixer reports that it found no failing test or command, or that the failing one passed locally before any fix, and to a red local record that names no test file where a check is named. Ask once per failure, as a `step: question` line that carries the check's name, the full commit, and the link where there is one. Start no full run for it.

- **The answers** are to name the failing test file, or to set the check aside for this commit.
- **A named test file** → log it with `findings set <id> open --file <path>`. The next fix cycle starts from that file.
- **Set aside** → `findings set <id> accepted`. It writes no suite waiver, and the report says that the merge still needs the check green. For the red local record, take **The review waiver's answer** with a yes instead.
- **`--unattended`** → block per `${CLAUDE_PLUGIN_ROOT}/references/scope-mode.md`'s `## Unattended`, naming the check, the commit, and the link, after `review-scope-holds.md`'s `## The standing-defect writes`.
- **`--conducted`** → a relayed stop, per `${CLAUDE_PLUGIN_ROOT}/references/scope-mode.md`'s **The relayed stop**.

**Inside a fix cycle.** Applies to every fix cycle. Run no test. The re-review reads the cycle implementer's recorded runs in the run trace.

### 4.3 Observations

**An observation.** Applies to a defect a reviewer's report surfaces, or a fix cycle meets, that no slice of this scope covers and that `${CLAUDE_PLUGIN_ROOT}/references/scope-findings.md`'s `## Related defects` relation test finds unrelated to the scope. Write its triage record at once per `${CLAUDE_PLUGIN_ROOT}/references/scope-findings.md`'s `## Observations`. It never joins the fix list. The loop carries on without it.

### 4.4 The fix boundary

**The boundary.** Applies to a finding that states an enhancement, its remedy adding a capability the Definition of Done never named (`${CLAUDE_PLUGIN_ROOT}/references/scope-findings.md`'s `## Related defects`, **A defect or an enhancement**). A finding that states a defect joins §4.6's fix list whatever its remedy adds. `${CLAUDE_PLUGIN_ROOT}/references/scope-findings.md`'s `## Deferred findings` owns the boundary and the record, and states the guard-rail remedy, the failure-mode class, and the absorbed record. Report the finding under `### Deferred to a plan` with the follow-up command. Make the write of `review-scope-deferrals.md`.

**A deferred finding's standing.** Applies to a deferred finding. It holds precedence over §4.6's fix list.

- It enters no fix loop, holds no stage, and is no unresolved defect.
- A verdict whose only remaining findings are deferred counts as clean for §4.6's fix list, the 3-cycle cap of §4.7, and the stage advance of §4.10, while no related item stands (§4.6's **A standing related defect**).

**Re-entry.** Applies to a deferred finding that `final-reviewer` names a guard-rail remedy for, and at review entry to each standing `**Deferred:**` bullet that states a defect. Take `review-scope-deferrals.md`'s `## Re-entry`.

### 4.5 The Definition-of-Done criteria

**The anchor sync.** Applies before any tick or untick below. §4.1's `**The anchor sync.**` ran at review entry, so the anchor's checklist already agrees with `dod.md`.

- Every tick and untick here writes `<run-root>/dod.md` through `node "${CLAUDE_PLUGIN_ROOT}/scripts/scope.js" dod-line --root <run-root>`, and the anchor's checklist through the active store's `## Definition of Done ticks` section (`docs/agents/issue-tracker.md`, controller-only), both with the same note text, as the concepts below state.

**A broken line.** Applies to a line `final-reviewer`'s `### Criteria` calls broken, whatever its checkbox or note (`### Judge every criterion` owns the verdicts). It is a blocking finding, because it breaks a criterion. Untick it first. Fold it into the findings list beside `final-reviewer`'s `### Issues` after the untick.

- The untick carries a one-line note naming why.
- Untick `<run-root>/dod.md` and the anchor's checklist, each through its call above.

**A `ceiling` verdict.** Applies to a line `final-reviewer` calls `ceiling`. §4.8's verification-ceiling case covers it.

- **Noted `ceiling:`** → leave it exactly as it stood.
- **Noted `accepted:`** → leave it exactly as it stood. Only an attended operator writes or removes `accepted:`.
- **Any other line**: no note, a bare `[x]`, `met:`, or `not met:` → untick it with the note `ceiling: <the verdict's partial evidence>` (`--verdict ceiling`) on `<run-root>/dod.md` and the anchor's checklist, each through its call above. The note makes it a line noted `ceiling:`, which **The stage hold** below exempts.
- Add no fix-cycle listing and no `**Unresolved:**` entry, and raise no finding for it.

**A line left as it stood.** Applies to a line `final-reviewer` calls `accepted` or `doc pass`, unless the **holds** concept below turns it over. Leave such a line exactly as it stood.

- Write no note and no untick.
- Add no fix-cycle listing and no `**Unresolved:**` entry.
- Raise no finding for it.
- **accepted** → an attended operator's own decision, which never holds the stage.
- **doc pass** → a `docs` line whose `AGENTS.md` text is not yet written. `/superdev:document` settles it after this review (`${CLAUDE_PLUGIN_ROOT}/references/dod-ticks.md`).

**A `holds` verdict.** Applies to a line `final-reviewer` calls `holds`. You write every tick. The verdict's own evidence is the note. Each row keys on the line's note, whatever its checkbox shows (`${CLAUDE_PLUGIN_ROOT}/references/dod-ticks.md`'s `## The note rule`).

- **Noted `met:`** → change nothing.
- **Noted `not met:`, or with no note, a bare `[x]` included** → tick it.
- **Noted `ceiling:`** → tick it only when the verdict states the criterion needs no deploy or other outward-facing change to verify and cites evidence observed on the branch.
- **Noted `accepted:`** → tick it only when the verdict cites evidence, observed on the branch, that the criterion is now met. Write no fresh `accepted:` note yourself.
- **A line that genuinely needs a deploy to verify** is never ticked on a `holds` verdict.

**The stage hold.** Applies to every stage write of this review. Run `node "${CLAUDE_PLUGIN_ROOT}/scripts/scope.js" dod-open --root <run-root>` before the write. Its last line, `stage-hold: yes`, holds the stage, and `stage-hold: no` lets the write proceed. A refused `dod.md`, or `no criteria`, holds the stage too (`${CLAUDE_PLUGIN_ROOT}/references/dod-ticks.md`'s `## The note rule`, `**The listing verb.**`).

- The verb counts these lines as holding no stage: a line noted `ceiling:`, a line noted `accepted:`, and a `docs` line. A `ceiling:` line stays an open line; it only holds no stage before the merge.

**A criterion missing from `dod.md`.** Applies to a criterion `final-reviewer` finds missing. Write no new line into `dod.md`.

- **A plan-coverage gap the code satisfies** → fix it in the loop with the guard-rail remedy that proves the behaviour. A gap an existing test already proves, and a gap a one-reader review finds, is reported only.
- **A derived criterion the code fails** → a defect: it joins §4.6's fix list with the grade `final-reviewer` gave it, and never defers.

### 4.6 The fix list

**A standing related defect.** Applies once per invocation, after §4.2's red evidence and before the first `final-reviewer` dispatch, on every route, §4.1's `unchanged` route included. Read `node "${CLAUDE_PLUGIN_ROOT}/scripts/scope.js" get related --root <run-root>` and `scope.js get unresolved --root <run-root>`. A **related item** is each `**Related:**` bullet, and each `**Unresolved:**` entry that opens with the fixed prefix `related defect standing at the cap: `. First grade each one an earlier version wrote, per `${CLAUDE_PLUGIN_ROOT}/references/scope-findings.md`'s **A bullet an earlier version wrote**. Each one that then stands is a blocking finding in the fix list.

- **A related defect met during the review** → `final-reviewer`'s, or one a fix cycle's report names, that the relation test of `${CLAUDE_PLUGIN_ROOT}/references/scope-findings.md`'s `## Related defects` finds related or cannot settle. Take that section's **The grade**. A blocking one is captured there and joins the fix list as a related item. A harmless one goes to the review log and is no related item.
- **While a related item stands**, no clean route of this review opens: §4.4's deferred-only verdict, §4.7's loop end, the closing batch, and the routes §4.10's stage write lists. §4.1's `unchanged` route then runs the fix loop over the related items, as it does over red evidence.
- **A related item stands** until a re-review of this invocation confirms its fix by no longer listing it. §4.9's **A fixed related defect** makes the writes. A wholesale `unresolved clear` never drops a cap entry no re-review judged.

**The fix list.** Applies when a blocking finding is open, a criterion is broken, §4.2 found red evidence, or a related item stands. Report every finding per §3 first, the harmless ones included. The fix list is every blocking finding, attended, `--unattended`, and `--conducted` alike: Critical and Important findings, broken criteria, red-evidence findings, and related items. §4.7 runs over it without asking whether to fix.

- **A harmless finding stays out of it**, a warranted cut included, and waits in the review log for §4.7's **The closing batch**, except one §2's **The one reader's harmless findings** settles. A declined cut goes to neither: the report names it with the condition it fails.

**The criterion question.** Applies to an attended review whose fix list holds an unmet criterion (a broken line, or one a cycle leaves unticked), before the first fix dispatch that would list it. Ask one question per such criterion, as a `step: question` line: fix it, accept it as unmet with the operator's own reason, or confirm it holds with the operator's own observation. Wait for the answer the main loop sends back, and ask the next criterion after it. This is the one decision point where a fresh `accepted:` note or operator `met:` note gets written (`${CLAUDE_PLUGIN_ROOT}/references/dod-ticks.md`'s `## The note rule`).

- **Fix it** → the criterion stays in the fix list.
- **Accepted** (the criterion's own reason) → write `accepted: <reason> (operator, <date>)` as that line's note (`--verdict accepted`) on `<run-root>/dod.md` and the anchor's checklist, each through its call in §4.5's **The anchor sync**. That criterion drops out of the fix list. Every other finding stays in it.
- **Holds, I checked** (the operator's own observation) → write `met: <observation> (operator, <date>)` as that line's note (`--verdict met`) the same way. That criterion drops out of the fix list. An answer carrying no observation is asked again.
- **A fix list the answers leave empty** → take §4.7's **The closing batch**, then §4.10.
- **`--unattended`** → never ask it, and never write `accepted:` or an operator `met:`. An unmet criterion there follows the ordinary fix-or-block path.
- **`--conducted`** → never ask it either. An unmet criterion follows the fix-or-relayed-stop path, and an answer the operator relays verbatim counts as the operator's own decision: a verbatim "holds" carrying an observation writes the operator `met:` (`dod-ticks.md`'s `## The note rule`).

### 4.7 Fix cycles

**The cycle's base and count.** Applies before each fix dispatch. Record the scope tip as the cycle's `<cycle-base>`. Name it in the dispatch. Count the cycle with `scope.js findings cycle blocking --root <run-root>` before the dispatch, so an interrupted cycle counts as spent. A refused count is the cap.

- The scope tip is `git -C <run-root>/scopetree rev-parse HEAD`.

**The fix dispatch.** Applies when §4.6's fix list holds a finding that is not deferred. Dispatch **one** `superdev:implementer` with the **complete** fix list, wrapped in the after-step pair, `${CLAUDE_PLUGIN_ROOT}/references/scope-findings.md`'s `## The after-step check`, with the id `review-fix-<n>`. The dispatch is the review fix dispatch of the implementer's own contract. It restates none of that contract beyond the red-evidence, sibling-surfaces, and separate-calls bullets below.

- The implementer's contract owns the RED-test rule, the diagnosis loop, the test-run bound, and the report.
- One fixer takes the whole list and never one per finding.
- **Working directory**: the scope checkout, where its fix commits must land.
- **Findings**: the list, with `<cycle-base>` and the bases the previous concept names.
- **Range-base input**: `<base>`, handed as `<base-branch>` for the implementer's `scope.js base resolve`.
- **Commit values**: the feature's change type, the prefix of the ledger's `**Branch:**` line, and the scope anchor's store reference. Its fix commits' messages take both, per `${CLAUDE_PLUGIN_ROOT}/references/commit-messages.md`.
- **Verify skill**: the path §0 read, or `none`, on every dispatch. The implementer's `## The verify skill` owns when it follows it.
- **Red-evidence findings**: a red-evidence finding that names failed test files adds a `scope.js test path` run of each whole file at the cycle's tip, beside the cycle's final run of its affected cases. A failed named check adds its link and its SHA, and the runs of its closer once the fixer has found what fails (§4.2). A red record that names no test file adds the one full run of its closer only where no check is named. All follow `${CLAUDE_PLUGIN_ROOT}/references/test-selection.md`'s `## The build loop`. Name the finding as red evidence with its closer.
- **Definition of Done**: the `<run-root>/dod.md` path plus exactly the lines this cycle unticked or found broken, a listed-lines case of `${CLAUDE_PLUGIN_ROOT}/references/dod-ticks.md`'s mapping gate.
- **Sibling surfaces**: require the implementer to bring each sibling surface in its own checkout into agreement with the rule or behaviour its fix changes, and to report each place it checked and each it changed. It reports a place outside its checkout, the `AGENTS.md` hierarchy, and the knowledge base unedited.
- **Same-defect instances**: require the implementer to fix every other instance of the defect a finding names within the files the scope changes, the paths changed over `<range-base>..HEAD`, and to name each in its report. It reports an instance outside those files unfixed. Such an instance meets clause 3 of `${CLAUDE_PLUGIN_ROOT}/references/scope-findings.md`'s `## Related defects` relation test: take that section's **The grade**, and a blocking one joins the next cycle's fix list as a related item. The re-review reads each instance the report names.

**The report check.** Applies to each fix implementer's report, before the re-review.

- **A report defect** → send the report back to the implementer in the same cycle. These are defects: no checked-and-changed list of sibling surfaces; a listed line with no met, not met, or ceiling line (`dod-ticks.md`'s note rule); a range that needs an outcome line and has none.
- **The grep.** Before the re-review, grep the checkout for the key phrase of the rule the fix changed, in its old wording and its new, and compare the hits with the report's checked list. A hit in a file the list does not name is a missed sibling surface: send the report back, naming the hit, in the same cycle.
- **A place for the doc pass.** A hit in the `AGENTS.md` hierarchy or the knowledge base, and each such place the report names as left unedited, becomes a doc note instead, per `${CLAUDE_PLUGIN_ROOT}/references/scope-findings.md`'s `## Doc notes`. A hit in `CHANGELOG.md` is release history and needs no change.
- **The observation check.** With a skill path other than `none`, mark each finding behavior-changing or not by `${CLAUDE_PLUGIN_ROOT}/references/verify-skill.md`'s **A behavior-changing finding**, reading the files the cycle's commits touched over `<cycle-base>..<cycle-tip>`. A finding you marked behavior-changing whose report carries neither an observation nor a `not observable` reason is a report defect: send it back in the same cycle, whatever the fixer called the finding. With `none`, send nothing back for this.

**The re-review and the cap.** Applies after the implementer returns. Re-review per §2's **The warm re-review** after each cycle.

- The loop ends when no blocking finding is open outside the deferred ones, or when the **3-strike cap** is reached. Only the cap ends it while a related item stands (§4.6).
- **A harmless finding a re-review raises** starts no cycle and joins the closing batch, except one §2's **The one reader's harmless findings** settles.
- The cap is **3 cycles in total, every cycle counting**, whichever findings drove it. §4.1's **The moved base** states what its merge counts.
- **A returned finding** (`${CLAUDE_PLUGIN_ROOT}/references/scope-findings.md`'s `## A returned finding`) → log it with `findings add blocking --returns <earlier id>`, and take **The returned finding** before any other cycle or the cap.
- **At the cap, a finding in the fix list still stands** → take `review-scope-holds.md`'s `## At the cap`.
- **A clean verdict**, one that leaves no blocking finding open, ends the loop, attended, unattended, or conducted. **The closing batch** follows, then §4.10.

**The returned finding.** Applies to a finding logged with `--returns`. Ask `${CLAUDE_PLUGIN_ROOT}/references/scope-findings.md`'s **The question**, as a `step: question` line that names the finding's id, with the rest in the report above it. `scope.js findings list --root <run-root>` gives a fresh agent the finding, its `returns` line, and the commit of each earlier fix.

- **A way that changes the rule** → `scope.js findings cycle blocking --after-answer <id> --root <run-root>` counts the fix. Make **The fix dispatch** for this finding alone, with the chosen way as its remedy and the record to change named, then **The report check** and the re-review.
- **The criterion accepted as unmet** → §4.6's **Accepted** writes, then `findings set <id> accepted`.
- **The verb refuses the count** → the chain had its fix. Take `review-scope-holds.md`'s `## At the cap`. A finding still open after the fix takes it too.

**The closing batch.** Applies once no blocking finding is open, on every route to §4.10, a clean first verdict and §4.1's `unchanged` route included. Take `${CLAUDE_PLUGIN_ROOT}/references/review-scope-batch.md`'s `## The closing batch`.

### 4.8 Degraded fix dispatch and advisory notes

**A denied fix implementer.** Applies when the permission classifier denies the fix implementer's dispatch. Take `review-scope-denials.md`'s `## A denied fix implementer`.

**Advisory notes.** Applies to `final-reviewer`'s `### Ceiling` section. It gates nothing. Carry it into the report. A warranted cut is no advisory note: it is a harmless finding (§4.6).

- It holds up no handoff, starts no fix cycle, and changes no stage.
- That holds attended, unattended, and conducted alike.

**The verification-ceiling case.** Applies to a criterion only a deploy or another outward-facing change can verify (`${CLAUDE_PLUGIN_ROOT}/references/scope-mode.md`'s `## Verification ceiling`). Carry it into §3's report as unmet with a one-line note on why. Its `dod.md` line carries a `ceiling:` note, written by §4.5's **A `ceiling` verdict** where the line lacked one, or keeps an operator's `accepted:` note. Never fold it into the fix loop.

### 4.9 The re-tick

**The re-tick.** Applies after a fix cycle's re-review comes back clean. Re-tick only the criteria met in that cycle's fix report. The report's evidence is the note.

- Tick `<run-root>/dod.md` and the anchor's checklist, each through its call in §4.5's **The anchor sync**, per `${CLAUDE_PLUGIN_ROOT}/references/dod-ticks.md`'s `## Reading the report`.
- A listed line the report calls not met or ceiling stays unticked, with that reason or partial evidence as the note.
- Every other `dod.md` line keeps whatever state and note it already carried.

**A fixed related defect.** Applies to each related item a fix cycle's report names fixed and the re-review no longer lists, and to each review-log finding that reads `fixed` and whose text names a triage record, attended, unattended, or conducted alike. Make these writes in order.

1. **Remove the item.** A `**Related:**` bullet → pipe the exact text `get related` printed, through a quoted heredoc (`<<'SUPERDEV_TEXT_EOF'`), to `node "${CLAUDE_PLUGIN_ROOT}/scripts/scope.js" related resolve - --root <run-root>`. A cap entry → the confirmed fix settles it, and the stage write's `unresolved clear` removes it on the clean route. A review-log finding → it already reads `fixed`.
2. **Close its triage record**, when the item names one, whatever the record's provenance, through `docs/agents/issue-tracker.md`'s `## Triage record` **Close it** call, with a comment naming the fixing commit and the scope branch, worded as `${CLAUDE_PLUGIN_ROOT}/references/neutral-text.md`'s `## The rule` states. Read each open anchor's Absorbs line first, through the store document's `## Scope anchor` **List the candidates** and **Read an anchor's Absorbs line** calls.
   - An open anchor's Absorbs line names the record → post the same comment through the `## Triage record` **Comment on it** call and leave the record open.
   - A failed or denied read → post the comment and leave the record open, reported once per run.
   - A store document with no `## Triage record` **Comment on it** call, or an item whose reference reads `no triage record — …` → close nothing, reported once per run.

### 4.10 The clean verdict and the handoff

**The anchor re-sync.** Applies before each stage write of this review and on each leave-alone branch of the stage write below, and runs ahead of the `docs` untick's own writes. Run §4.1's `**The anchor sync.**` again, its read of the anchor's Definition-of-Done lines included.

- A failed read → §4.1's `**The anchor sync.**`.
- A line already reported as unpaired stays in the report's one hand-sync list.
- Run §4.1's `**The anchor check.**` again on the re-read lines before each stage write, so the stage write's `unresolved clear` never clears a hold the anchor still earns. A refusal or a failed read there takes `review-scope-holds.md`'s `## The anchor check's refusals`, its stage-write branch.

**The stage write.** Applies on every route that advances the stage, and only then: a clean first verdict, a clean re-review, §4.1's `unchanged` route with no red evidence, a fix list §4.6's criterion question leaves empty, and a ready combined verdict of §3 whose remaining findings are only deferred. No blocking finding, no red-evidence finding, and no related item (§4.6) stands on any of them, and the review log's `batch` line reads `done` or `none`. Clear any standing `**Unresolved:**` entry with `node "${CLAUDE_PLUGIN_ROOT}/scripts/scope.js" unresolved clear --root <run-root>`. Read the stage with `scope.js get stage`. Write `**Stage:**` with `node "${CLAUDE_PLUGIN_ROOT}/scripts/scope.js" stage set <value> --root <run-root>` per the cases below.

- The clear changes nothing when no entry stands.
- A stage write never undoes completed work, and the verb refuses a write that breaks that.
- **`documented-unreviewed`, no fix cycle ran** → write `documented`.
- **`documented-unreviewed`, a fix cycle landed commits** → write `reviewed`.
- **`documented`, `submitted`, `shipped`, or `closed`** → leave the line alone and say so in one line.
- **Anything else** → write `reviewed`.

**The reviewed tip.** Applies to every write of the reviewed tip: §2's **The record after a verdict**, and once more at every exit that judged a tip, a finding open or not, after the exit's last write to the review log and before its closer, so the record says whether work stands open. Run `scope.js reviewed set --root <run-root> --branch <branch> --tip <judged tip>`, whether the stage line was written or left alone. `<judged tip>` is the scope tip the last verdict judged: the entry dispatch's `<branch>` tip, the last re-review's `<cycle-tip>`, a conflict-resolving merge's `<merge-tip>`, or `<sha>` on `unchanged`. A conflict-free base merge §4.1's **The moved base** made after that verdict leaves it as it stood, and the next invocation's delta reads that merge.

- **A closing batch that landed commits** → `<judged tip>` is the tip `review-scope-batch.md`'s **The batch's end** names, or a later re-review's `<cycle-tip>`.
- **An exit no verdict of this invocation precedes** → leave the record as it stands.
- **A refused `reviewed set`** (as with no `dod.md` in the run root) → report it in one line and go on to the exit's closer. The next invocation continues from the earlier record, or reads the whole range where none stands.

**The covered tip.** Applies to every exit that judged the tip and wrote or left the review stage, after **The reviewed tip** and before the step clear. Run `node "${CLAUDE_PLUGIN_ROOT}/scripts/scope.js" covered set --root <run-root> --branch <branch> --tip <judged tip>`, `<judged tip>` as **The reviewed tip** names it. `/superdev:ship` merges only a covered tip, so every such exit records it, a finding standing or not.

- **The exits that record it**: a clean first verdict, a clean re-review, a fix list §4.6's criterion question leaves empty, `unchanged` with no red evidence, and each route that takes the stage write while a deferred finding stands. The inline review on a denied `final-reviewer` dispatch records it too (`review-scope-denials.md`). So do the standing-defect writes at the cap stop, attended, unattended, or conducted, and at the anchor check's refusal before a stage write (`review-scope-holds.md`).
- **The exits that leave it as it stands**: every other blocked stop, a refusal, a `First:` wait, and every exit with no judged tip. The standing-defect writes of the anchor check's refusal at review entry leave it too; the review continues, and its later exit records it.
- **A refused `covered set`** → report it in one line and go on to the step clear. `/superdev:ship` then refuses on its next start and names the missing record.
- **A conflict-free base merge** §4.1's **The moved base** makes after the verdict leaves the covered tip at the judged tip, and `covered check` accepts that merge. A conflict-resolving merge's re-review judges its `<merge-tip>`, which this write then covers.

**The step clear.** Applies to every clean-verdict exit, after the stage write or the leave-alone. Run `node "${CLAUDE_PLUGIN_ROOT}/scripts/scope.js" step clear --root <run-root>`.

- The clear changes nothing when no step stands.

**The doc-pass record.** Applies when a fix cycle landed commits. The closing batch counts as one here and in the two cases of this section that name a fix cycle's commits. Run `node "${CLAUDE_PLUGIN_ROOT}/scripts/scope.js" docs clear --root <run-root>`.

**The `docs` untick.** Applies to every `docs` line noted `met:` when a fix cycle landed commits: the rows of `node "${CLAUDE_PLUGIN_ROOT}/scripts/scope.js" dod-open --root <run-root>` with label `met` and tag `docs`. A refused `dod.md`, or `no criteria`, names no row: untick nothing and name the refusal in your report. Untick each such line with the note `not met: a fix cycle landed after the doc pass` (`dod-ticks.md`). The untick runs after the `unresolved clear` above. The stage read before the stage write decides the untick's writes. The untick makes no suite-record write at any stage.

- Untick `<run-root>/dod.md` and the anchor's checklist, each through its call in §4.5's **The anchor sync**.
- **A stage before `documented`** (`documented-unreviewed` included) → no `**Unresolved:**` entry and no stage hold.
- **`documented` or `submitted`** → write one `**Unresolved:**` entry per unticked `docs` line, worded exactly `docs criterion unmet after the doc pass: <criterion>`, through a quoted heredoc piped to `scope.js unresolved add - --root <run-root>`.
- **`shipped` or `closed`** → write no `**Unresolved:**` entry and change no route. Name each unticked `docs` line in your report instead. The `/superdev:document` this reply prints at that stage judges no `docs` line.

**The integration bar.** Applies to this review's own steps only, and ends with the review, at the next step's start included. This review merges nothing into base, pushes nothing, and opens no pull request: `/superdev:submit-pr` and `/superdev:ship`, the chain's last steps, own the submission and the merge, a draft the main loop had opened before this review included, and the main loop pushes this review's commits after it returns (`${CLAUDE_PLUGIN_ROOT}/references/scope-branch.md`'s `## The handover`). A brief this review writes for the next command carries no part of this bar.

**The closing message.** Applies to the reply this review ends on. The reply holds the report, then the Next block where the exit prints a command, then the `step:` marker as its last line (`${CLAUDE_PLUGIN_ROOT}/agents/review-step.md`'s marker concept, `${CLAUDE_PLUGIN_ROOT}/references/step-dispatch.md`'s `## The marker`). A `step: next` case below leaves the start to the main loop, so its reply prints no Next block. Every other case prints the Next block per `${CLAUDE_PLUGIN_ROOT}/references/response-shapes.md`'s `## The Next block` and ends `step: done <stage>`, the stage the ledger now reads.

- **A stop that made the standing-defect writes of `review-scope-holds.md`**, the cap of §4.7, or the anchor check of the anchor re-sync at a stage before `shipped`, a failed re-read included → put `Blocked: <reason>` before the fence, and print `/superdev:review <scope-slug>` in it as the command that resumes the run. A conducted run ends `step: question <line>` after the closers, with no Next block.
- **The stage read `documented` or `submitted` at entry, and a doc pass is owed or a `docs` line is open** → end `step: next document <range>`, carrying the concrete range the dispatch resolved. Read both on every route, `unchanged` included: `node "${CLAUDE_PLUGIN_ROOT}/scripts/scope.js" docs owed --root <run-root>` prints a reason, or `scope.js dod-open --root <run-root> --tag docs` prints an open line. A refusal of either call counts as owed.
- **The stage read `documented` at entry** → write one reason line saying that no document needs a doc pass, and end `step: next submit-pr <scope>`. The stage stays `documented`.
- **The stage reads `submitted`** → ask `node "${CLAUDE_PLUGIN_ROOT}/scripts/scope.js" consent --root <run-root>` for the verdict first. `carried`, `typed`, `quoted`, or `yes` on an attended run → write one reason line saying ship follows review because the pull request stands open and consent is recorded, and end `step: next ship <scope>`. A conducted run starts no ship and ends `step: ship-question <line>`, the question one short sentence on one line naming the scope and the pull request, with the pull request URL and what a yes does in the report above the marker, per `${CLAUDE_PLUGIN_ROOT}/references/scope-mode.md`'s `## Conducted`. Before that marker, register the question as `${CLAUDE_PLUGIN_ROOT}/references/document-procedure.md`'s **The ship-question registration** states, with `--session <main session>` and `<stage>` read as `submitted`; a failed registration ends `step: done submitted` naming no `/superdev:ship`. `none` and an unattended run → print `/superdev:ship <scope>`, and say in one line that it merges the pull request `/superdev:submit-pr` opened.
- **Otherwise** → end `step: next document <range>`, carrying the concrete range the dispatch resolved.
