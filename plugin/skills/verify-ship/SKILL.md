---
name: verify-ship
description: Start only when the operator typed it, asked for it, or ship's verify-ship route started it, an afk ship's route passing `--unattended`: verify a shipped superdev scope's open Definition-of-Done criteria by observing the deployed system, ticking each one that holds with its evidence, and start `/superdev:wrap-up` when every line settles. Run it after `/superdev:ship` merged and deployed. It is safe to run again.
argument-hint: "[<anchor reference> | <scope>  (empty = the only shipped run in this repo)]  [--unattended | --conducted]"
---

# superdev verify-ship

## Role and terms

Applies to every start. You settle the open Definition-of-Done criteria of a shipped scope. You dispatch no subagent. You never move the stage.

- **Open line**: an `open` row of `node "${CLAUDE_PLUGIN_ROOT}/scripts/scope.js" dod-open --root <run-root>`.
- **Settled line**: a line that same rule calls settled.
- **Repair citation**: the ending of a `not met:` note, as `${CLAUDE_PLUGIN_ROOT}/references/shipped-run.md`'s `## Routing a shipped run` defines it.
- **Equivalent read**: an HTTP GET, a DNS lookup, an ssh read, or a status command.

**Cited sections.** Applies to every cited `## <heading>` section of a document. Read it with `node "${CLAUDE_PLUGIN_ROOT}/scripts/scope.js" section <path>` and the heading on stdin through a quoted heredoc. A repository document an older seed wrote can lack a cited heading, and `section` then refuses: find the cited call by its bold name in that document, and name `/superdev:setup` in the run's report, whose re-run offers the missing section.

**A `--conducted` argument.** Applies before anything else in this file. Take it out of `$ARGUMENTS`, wherever it sits, and refuse `--conducted` together with the unattended token before any write, naming both. Under `--conducted`, read `${CLAUDE_PLUGIN_ROOT}/references/scope-mode.md`'s **Conducted** section and follow it at every stop this command reaches. The token is never part of the scope slug. The session id is `${CLAUDE_SESSION_ID}`.

**An `--unattended` argument.** Applies before anything else in this file. Take it out of `$ARGUMENTS`, wherever it sits. It is never part of the scope slug. Run `node "${CLAUDE_PLUGIN_ROOT}/scripts/scope.js" afk consent <scope> --session ${CLAUDE_SESSION_ID}`, `<scope>` the slug the arguments carry beside `--unattended`, an anchor reference resolved to its Scope name's slug first by `${CLAUDE_PLUGIN_ROOT}/references/scope-mode.md`'s `## Resolving an anchor reference`.

- **`consent`** → this is **The afk start**: continue with §1.
- **`none`, a refusal of the call (read as `none`), or no slug** → refuse before any write. Say that an unattended run ends at `/superdev:submit-pr` unless afk consent covers its scope, print `/superdev:verify-ship <scope>` as the command an operator runs, and stop.

## Start conditions

Applies to every start. Start this command only on one of the starts below. The command carries no unattended mode of its own beyond **The afk start**. Every gate and every ask below holds on every start, except where **The afk start** answers an ask. Under `--conducted`, each ask below is a relayed stop (`${CLAUDE_PLUGIN_ROOT}/references/scope-mode.md`'s **Conducted** section) whose last line is `conducted: question <one-line question>`.

- The operator typed the command.
- The operator asked for it.
- `/superdev:ship`'s verify-ship route started it.
- Another session's brief asked for it.
- An afk ship's verify-ship route started it with `--unattended` where `scope.js afk consent` printed `consent` (**The afk start**).

## The afk start

Applies to an `--unattended` start that `scope.js afk consent` covers (INV-0093, INV-0225, ADR 0306). Every gate of this file holds under it. Each ask it names takes the standing answer below, with no question asked, and no standing answer accepts a verdict on the operator's behalf.

- **A `manual` target nobody confirmed** → *later*. §3's ask answers no: the target stays `pending`, `deploy set` runs for none, and §3's refusal applies.
- **A line it cannot observe** → *later*. §4's ask answers *later*: the line stays open, and *verified*, *false*, and *accept as unverifiable* are never chosen.
- **`scope.js route` answers repair** at §6 → block the scope anchor per `${CLAUDE_PLUGIN_ROOT}/references/scope-mode.md`'s **Blocking** steps 1 and 2, the comment naming the line, its observation, and `/superdev:plan` as the repair that plans a `fix` feature. Start nothing, and end on §6's `repair` exit.
- **Every other exit** (re-verify, an unpaired line, an unreadable anchor, a refusal of §3, an open line) → end with the scope anchor open and unblocked, and name the reason in the report. Start nothing.
- **The settled exit** → **The wrap-up start**, with `--unattended`.

## No extra question

Applies to every start. Ask no extra question.

## Observe only

Applies to every observation. Observe within the observe-only bound of `${CLAUDE_PLUGIN_ROOT}/references/dod-ticks.md`'s *Verify-ship's case*. Run no deploy target's command.

## The closing message

Applies to every message this command ends on, the wrap-up start in §6 excepted. Close it per `${CLAUDE_PLUGIN_ROOT}/references/response-shapes.md`'s `## The Next block` and `## The chain start`.

**The chained staged pages.** Applies to a start `/superdev:ship`'s verify-ship route made, on every message it ends on before §6, a refusal and a stop included. Ship named no staged pages on its Next block, so name them here with the line `scope.js staging <scope> --line` prints, per `${CLAUDE_PLUGIN_ROOT}/references/shipped-run.md`'s `## Staged pages at close`. A line beginning with a count puts `/superdev:publish-kb <scope>` on an `Or:` line of the Next block. §6's **The staged pages** names them on its own exits.

## 1. Scope + run root

Resolve `$ARGUMENTS` to one scope, a **run root**, per `${CLAUDE_PLUGIN_ROOT}/references/scope-mode.md`'s `## A live scope run` section:

- **An anchor reference or a scope slug given** → resolve it per `${CLAUDE_PLUGIN_ROOT}/references/scope-mode.md`'s `## Resolving an anchor reference`: a reference names the run root of its anchor's Scope name's slug, a `<type>/<slug>` argument refuses naming `/superdev:verify-ship <anchor reference>`, and an argument that reads as both stops, naming both. No run root by that name → adopt it per `${CLAUDE_PLUGIN_ROOT}/references/shipped-run.md`'s `## Adopting a shipped original`. Nothing adopted → say so and stop.
- **Empty** → this command's **candidate set** (CONTEXT.md) is every run root whose stage is `shipped`. Run `${CLAUDE_PLUGIN_ROOT}/references/scope-mode.md`'s `## Resolving an empty argument` cascade over that set.

Capture `<run-root>` per `${CLAUDE_PLUGIN_ROOT}/references/scope-mode.md`'s `## A live scope run`. Refresh `<run-root>/run.lock` per that file's `## The run lock`.

## 2. Gate

Read the stage and the pull request number with one `node "${CLAUDE_PLUGIN_ROOT}/scripts/scope.js" state --root <run-root>` call, its `stage` and `pr` fields:

- **`closed`** → say the scope is already closed and change nothing.
- **Below `shipped`** (`planned`, `implementing`, `merged`, `reviewed`, `documented`, `documented-unreviewed`, `submitted`, or no line at all) → refuse and observe nothing. Name the command that comes first: `/superdev:submit-pr` for a scope short of `submitted`, `/superdev:ship` for `submitted`.
- **`shipped`** → run `node "${CLAUDE_PLUGIN_ROOT}/scripts/scope.js" step set verify-ship --root <run-root> --session ${CLAUDE_SESSION_ID}` before any other ledger or store write, then continue.

**The step's exits.** Applies after `step set`. Every exit ends in one call from the list below. A blocked stop and a refusal each run `step block` first.

- `node "${CLAUDE_PLUGIN_ROOT}/scripts/scope.js" step clear --root <run-root>`
- a stage write
- `node "${CLAUDE_PLUGIN_ROOT}/scripts/scope.js" step block --root <run-root>`

**The publish.** Applies to every exit after `step set`. When this run changed a deploy record, publish the snapshot once per `${CLAUDE_PLUGIN_ROOT}/references/run-state.md`'s `## Publishing run state` section, as the exit's last act, after its closer.

## 3. Deploy check

**A run with no pull request.** Applies to a ledger with no `**PR:**` header (the `pr` field of §2's `state` read prints `absent`, as a `push-only` run's does), before any posture read. It reads as posture `none`. Ask nothing and go to §4.

**The deploy read.** Applies to a ledger that carries a `**PR:**` header, before its first observation. Read the posture, the anchor's `**Deploy:**` line, and the deploy record per `${CLAUDE_PLUGIN_ROOT}/references/shipped-run.md`'s `## Reading the posture at the merge commit`.

- **`none`, a `**Deploy:** none` line, or no `**Deploy:**` line on an anchor that is not shared** → ask nothing and go to §4. On a shared anchor read only this repository's `**Deploy (<component>):**` line; a missing own line is reported as a gap to fix on the anchor, never read as `none`, and asks nothing.
- **`auto`, and a listed target not recorded `deployed`** → refuse and observe nothing. Name each such target and print `/superdev:ship <scope>`.
- **`manual`, and a listed target recorded `pending` or carrying no record** → ask the operator once per such target whether it deployed. Yes → `node "${CLAUDE_PLUGIN_ROOT}/scripts/scope.js" deploy set <target> deployed --root <run-root>`. Any no → refuse, name the undeployed targets, and observe nothing. The Next block puts `First: deploy <targets>` before the fence, and prints `/superdev:verify-ship <scope>` in it. A recorded yes stands when a later target is answered no.
- **Every listed target `deployed`** → go to §4.

## 4. Observe

**The anchor sync.** Applies to every run that reaches §4. Read the anchor's Definition-of-Done lines per `docs/agents/issue-tracker.md`. Run the anchor sync of `${CLAUDE_PLUGIN_ROOT}/references/dod-ticks.md`'s `## Pairing dod.md with the anchor` before any observation.

- **A failed anchor write** → report it once.
- **An anchor whose Definition-of-Done lines could not be read** → report it once. §6 then prints `/superdev:wrap-up <scope>` and starts no wrap-up.
- **A `dod.md` line unpaired on the anchor** → report it by name as needing a hand-sync of the anchor's criterion text.

**The open lines.** Applies after the anchor sync. Read `${CLAUDE_PLUGIN_ROOT}/references/dod-ticks.md`'s *Verify-ship's case*. Take the open lines from `dod-open --root <run-root>`. With no open line go to §6 before the repairs read.

**The repairs read.** Applies when an open line exists. Read this scope's repairs once before the first observation. Read them through `${CLAUDE_PLUGIN_ROOT}/references/shipped-run.md`'s `## Routing a shipped run`, step 3, which lists them through the store document's `## Scope anchor` **List the repair anchors** call. A store document without that call cites no repair, and the report names `/superdev:setup`, whose re-run offers it.

**The observation.** Applies to each open line. Observe it yourself and inline. Observe one line at a time. Reach a target through `docs/agents/deployment.md`'s `Read-only reach` column at the merge commit or through an equivalent read.

- `${CLAUDE_PLUGIN_ROOT}/references/dod-ticks.md`'s *Verify-ship's case* maps an observation, true or false, and each operator answer to its note.
- **Cannot observe** → ask the operator, naming the line and why it cannot be observed. Offer *verified*, *false*, *accept as unverifiable*, and *later*.

## 5. Write each verdict

Applies to each verdict. Write it at once, before the next line, into `<run-root>/dod.md` and onto the scope anchor. Follow `${CLAUDE_PLUGIN_ROOT}/references/dod-ticks.md`'s *Verify-ship's case* and `docs/agents/issue-tracker.md`'s `## Definition of Done ticks` section, through `scope.js dod-line`. Report a failed anchor write once.

## 6. End

**The end step.** Applies to every §6 exit. Run `node "${CLAUDE_PLUGIN_ROOT}/scripts/scope.js" step clear --root <run-root>` first. It replaces `step block` on every §6 exit. The hand-sync `First:` wait departs from the `step block` rule for a `First:` wait in `${CLAUDE_PLUGIN_ROOT}/references/run-state.md`'s `## The ledger`.

**The summary.** Applies after the `step clear` and the publish. Print a summary of the lines settled with their verdicts and the lines still open. Leave the stage at `shipped`.

**The exits.** Applies after the summary. End on exactly one exit below.

- **Every line settled** → say in one line that all criteria are settled and the scope is ready to close.
  - With no unpaired line from §4 and the anchor's lines read → the wrap-up start below.
  - With no unpaired line from §4 and the anchor's lines unread → print `/superdev:wrap-up <scope>` as the next command.
  - With an unpaired line → say "hand-sync, then `/superdev:wrap-up <scope>`" and print the command on a `First:` wait.
- **`scope.js route` answers re-verify** per `${CLAUDE_PLUGIN_ROOT}/references/shipped-run.md`'s `## Routing a shipped run` → name each open line. Print `/superdev:verify-ship <scope>` as the next command, with one line: a repair of this scope has closed since the line was last observed. Print `/superdev:plan` on an `Or:` line, for a repair that did not hold.
- **`scope.js route` answers repair** per `${CLAUDE_PLUGIN_ROOT}/references/shipped-run.md`'s `## Routing a shipped run` → name each observed `not met:` line with its observation. Print `/superdev:plan` as the next command, with one line: its repair choice plans a `fix` feature for this scope. For each open anchor among the repairs §4 read whose `**Repairs:**` line names this scope's anchor, print that section's open-repair line too. Print `/superdev:verify-ship <scope>` on an `Or:` line, for an observation that was transient.
- **Otherwise** → name each open line, an unobserved `not met:` line among them, and say running `/superdev:verify-ship <scope>` again is safe.

**The wrap-up start.** Applies to the settled exit that reaches it, after the summary and its one line. Call the Skill tool with `superdev:wrap-up` and the resolved scope slug (followed by `--unattended` under **The afk start**), in the same turn, and ask no question first. Print no Next block and no staged-pages lines on this exit, and print nothing after wrap-up returns. Wrap-up's last message ends the chain on its Next block: it names the staged pages on every exit, a refusal or a stop included.

- **A wrap-up that started and then refused or stopped** → its message stands as the chain's last, unchanged.
- **The Skill tool refuses the start, errors, or finds no such skill** → print `/superdev:wrap-up <scope>` as the next command, with the staged-pages lines below.

**The staged pages.** Applies to every §6 exit but the wrap-up start. Name the scope's staged pages in the final message with the line `scope.js staging <scope> --line` prints, per `${CLAUDE_PLUGIN_ROOT}/references/shipped-run.md`'s `## Staged pages at close`. Add the publish command to the Next block as the list states.

- **A line beginning with a count** → put `/superdev:publish-kb <scope>` on an `Or:` line of the Next block.
