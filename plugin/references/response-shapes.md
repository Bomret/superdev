# Response shapes

A **Response shape** is a fixed layout for a message a command shows the operator. This file defines each one, and
each `##` section is the anchor a citation names.

- **A skill** → cites the shape it uses and restates none of it.

## The Next block

**The block.** Applies to every message that `/superdev:brainstorm`, `/superdev:plan`, `/superdev:implement`,
`/superdev:review`, `/superdev:document`, `/superdev:submit-pr`, `/superdev:ship`, `/superdev:verify-ship`,
`/superdev:wrap-up`, `/superdev:sweep`, or `/superdev:review-tests` ends on. Close it with the Next block, which holds
these parts in this order. Nothing follows the block.

1. A `### Next` heading.
2. The next command in a fenced code block, arguments resolved.
3. One line on what that command does.
4. Optional `Or:` lines, one per alternative command, each with one line on what it does.

**The skill's answer.** Applies to the command the block names. The skill keeps its own logic for which command comes
next, and the block carries that answer.

### Variants

**The variants.** Applies to an exit that is not a plain hand-off.

- **Blocked.** A blocked stop puts `Blocked: <reason>` on a line before the fence. The fence holds the command that
  resumes the run.
- **Waiting on the operator.** A stop that waits on an action only the operator can take puts `First: <action>` on a
  line before the fence. The fence holds the command that follows the action.
- **No successor.** A command with no next command keeps the heading and writes one line in place of the fence and its
  description, such as "Nothing. Scope `<scope>` is closed."

### Where it applies

**Where it applies.** Applies to every exit of the commands **The block** names.

- **Every exit.** A hand-off, a refusal, a blocked stop, an ad-hoc run, and a command with no successor each end on
  the block.
- **An unattended run** prints the same block. The caller that passed `--unattended` reads the output an operator
  reads.
- **A conducted run** prints the same block before its marker line, and the marker line (`scope-mode.md`'s
  `## Conducted`) stays the session's last line.
- **The chained posture** prints no block. A command run as a `/superdev:sweep` leg returns its findings to
  `/superdev:sweep`, which is its reader.
- **A turn that stops on a question**, on a card or in prose (`question-form.md`), has not ended the command. The
  block closes the message the command ends on, never a turn that asks.
- **A chain started by a step that ends the starting command** ends on the block once, at the started command's last
  message. The starting command prints no block of its own on that exit.

## The chain start

**The successors.** Applies to every exit of a chain command: `/superdev:implement`, `/superdev:review`,
`/superdev:document`, `/superdev:submit-pr`, `/superdev:ship`, and `/superdev:verify-ship`. Each exit starts at
most one successor, from the list below. Its own skill names the exit that starts.

- implement starts review, review starts document, and document starts submit-pr.
- review starts submit-pr in place of document on a scope it found at `documented`, where no doc pass is owed and no `docs` line is open.
- document starts review once per run, on its untick exit, when a doc commit of its own broke a line a scope review had met or it recorded a related defect. At `submitted` that review start takes precedence over the ship start.
- submit-pr and a document pass at `submitted` start ship on the yes to their ship question, or with no question where `scope.js consent` reads `quoted` on an attended run, and submit-pr also starts it with `--unattended` where `scope.js afk consent` covers its scope.
- ship starts review on an attended run where its tip holds uncovered commits and `scope.js consent review` prints `started`, once per recorded consent.
- ship starts verify-ship or wrap-up on the routes its **Hand off** picks, and verify-ship starts wrap-up at its settled exit.

**The repair loop at `submitted`.** Applies to a scope at `submitted`, after a ship refusal. Each start of ship there
asks `node "${CLAUDE_PLUGIN_ROOT}/scripts/scope.js" consent --root <run-root>` first, and starts only on `carried`, `typed`, `quoted`, or `yes` in
an attended run. Under `--conducted` the loop starts no ship and relays the ship question as a relayed stop instead.

- **Review** → starts document when a doc pass is owed or a `docs` line is open, and ship otherwise.
- **Document** → starts ship when this pass unticked no line and left no unresolved entry and no related defect.
- **`none`, or an unattended run** → print ship instead of starting it.
- **A conducted run** → relay the ship question per `scope-mode.md`'s `## Conducted`, and start nothing.

**When it starts.** Applies to every exit of a chain command. It starts only when every condition holds. Every other
exit prints its Next block and starts nothing.

- The exit is the one its skill names as a start.
- The Next block it would print names exactly that one command, with no `Or:`-only alternative chosen and no
  `Blocked:` or `First:` line. A refusal or a non-clean review verdict starts nothing. Ship's review start on uncovered commits is no refusal.
- The run is a live scope: never an ad-hoc run, and never the chained posture of a `/superdev:sweep` leg.

**A typed command.** Applies to a chain command the operator typed on a live scope. It chains on from there, exactly
as one its predecessor started.

**The start of an inline run.** Applies to `/superdev:brainstorm` and `/superdev:plan` at the end of `inline-run.md`'s
setup, the one exit on which either starts a chain command. That file's **Start implement** makes the start, with no
question first. The started command owns the last message, and the starter prints no Next block.

- **A start that fails** → print the Next block with `/superdev:implement <anchor reference>` in the fence.

**A start by dispatch.** Applies to every start of a successor: each one runs as a step agent (`step-dispatch.md`).
The start is the main loop's foreground dispatch of `superdev:<step>-step`, with the arguments the starter's marker
or Next block carries and the failure rules `step-dispatch.md`'s `## The marker` states, and it calls no Skill tool.

**How it starts.** Applies to every start of a successor. Run these steps in order, as the first action of the closing, ahead of
any `mcp__ccd_turn__wrap_up` call and of any closing text, and with no question first:

1. The starter closes its own step, with `step clear` or the stage write its skill names. Implement then makes its
   handover and publishes its run state. After a review or document step the main loop does both (`step-dispatch.md`'s
   **The step's handover**), and every other step publishes its own run state.
2. The main loop dispatches the successor's `superdev:<step>-step` per **A start by dispatch**, with the arguments
   the Next block would print, the posture tokens taken out of `arguments:` and the starting run's posture as
   `posture:`, per `step-dispatch.md`'s **The dispatch prompt**.

**After the start.** Applies once the successor is started. The started command owns the last message. The starter
prints no Next block on that exit and nothing after the started command returns.

- **A start whose dispatch fails** → print the starter's Next block, naming the command it did not start.

**The started command's limits.** Applies to every started command. It takes its gates, questions, and bars from its
own skill alone. A step-scoped bar of the starter, such as review's integration bar or document's bar on test runs,
ends at the start.

## The brainstorm report

**The report.** Applies to `/superdev:brainstorm`'s closing message. Close with this report, made of an opening line,
section headings, and one-line bullets, in this order. It carries no paragraph of prose.

1. **One opening line.** The verdict, then the intent record's store reference after a store handoff
   (`references/intent-handoff.md`), or the path of the intent file for a draft or the handoff's fallback, where the
   line also says the intent exists only in this checkout and names the cause. A discovery that wrote no intent file
   gives the verdict alone, with no path. On an inline exit the line is the opening line of `## The inline exit` or
   `## The stopped inline exit`.
2. **`### Settled`.** One bullet per settled decision, as `- **<decision>:** <one line>`.
3. **`### Dropped`.** One bullet per dropped direction, led by its horizon, as `- **Deferred:** <direction> — <one
   line>` or `- **Rejected:** <direction> — <durable reason>`, the plan's one line shape.
4. **`### Still open`.** One one-line bullet per decision left open.
5. **`### Findings`.** One one-line bullet per fact the discovery found in the code or the docs.
6. **`### Intent challenge`.** The challenge outcome on every exit that reached §4: one bullet per finding, `- none
   found`, or `- not run: <reason>`. Each size note of a challenge dispatch is a bullet of its own beside them.
7. **The Next block**, per `## The Next block`.

**Empty sections.** Applies to every section of the report. Leave out a section with no bullet. `### Intent challenge`
always has a bullet once the brainstorm reached §4, and the Next block is always present.

## The inline exit

**The exit.** Applies to the closing message of `/superdev:brainstorm` and `/superdev:plan` when inline work ended at
`references/inline-offramp.md`'s `## 7. The successful exit` and its branch is kept. Close with these parts, in this order.

1. **One opening line.** The verdict, the worktree path, and the branch.
2. **The exit report.** One one-line bullet per item of that section's report. **The brainstorm part** below comes
   first.
3. **The Next block**, per `## The Next block`, in its no-successor variant. It names no superdev command.

**A setup that stopped after the ticket.** Applies to the closing message after `references/inline-run.md`'s `## 5. A
stop after the ticket`. Close with these parts, in this order.

1. **One opening line.** The ticket's reference, the scope branch, and what stopped the setup.
2. **The exit report.** One one-line bullet per item of that section's exit. **The brainstorm part** below comes first.
3. **The Next block**, per `## The Next block`, with the repair as its `First:` line and `/superdev:implement <anchor
   reference>` in the fence.

**The brainstorm part.** Applies to every exit of `## The inline exit` and `## The stopped inline exit` that
`/superdev:brainstorm` closes with, between the opening line and the report.

- **An offer taken at its §6** → sections 2 to 6 of `## The brainstorm report`.
- **An offer taken before its §1** → one line in their place: no interview, no intent file, and no intent challenge.

## The stopped inline exit

**The exit.** Applies to the closing message of `/superdev:brainstorm` and `/superdev:plan` after inline work reached
`references/inline-offramp.md`'s `## 8. The stopped exit`. Close with these parts, in this order.

1. **One opening line.** That the work stopped and is not done, what stopped it, the worktree path, and the branch.
2. **The stop report.** One one-line bullet per item of that section's report. **The brainstorm part** above comes
   first.
3. **The Next block**, per `## The Next block`. The fence holds the command that section's **The next command** names.
