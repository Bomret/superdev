# Known issues (Claude Code platform)

Platform behaviour superdev works around. Each entry states the issue, the mitigation the plugin ships,
and where the real fix belongs. Each claim carries a dated verification, per the root `AGENTS.md` rule
**Platform-dependent claims carry dated verification**. An entry whose claims nobody has verified yet says so.

## SessionStart system-prompt preambles leak into subagent tool outputs

Tracked as issue #32. When a subagent is dispatched, the Claude Code harness includes the main
conversation's SessionStart system-message in the subagent's prompt context. Examples are context-window
protection and tool-bootstrap guidance. This creates a prompt-injection surface, in two ways:

- Subagents receive meta-instructions they did not ask for.
- Tool-call outputs may arrive wrapped in system-prompt tags instead of staying opaque.

**Mitigation (implemented):** every subagent body carries explicit secret-hygiene discipline. Each agent
identifies and disregards any injected system-reminder block, and uses only the standard tools it was
given (`Read`, `Edit`, `Write`, `Bash`, and the rest). See `agents/implementer.md` for the pattern.

**Fix required at:** the Claude Code platform layer. Subagent prompts need isolation from the main
conversation's SessionStart preamble. Track this upstream with the Claude Code team.

Verified 2026-10-06, on Claude Code 2.1.289, from inside a dispatched subagent: the dispatch prompt carried
a hook-injected block, labeled "SubagentStart hook additional context", that opened with the banner
"PONYTAIL MODE ACTIVE — level: full" and held a full mode-instruction text, so hook-injected mode
instructions do reach a subagent's prompt. No block labeled SessionStart, and no context-window-protection
or tool-bootstrap preamble, appeared in the prompt or in its system reminders.

- **Confirmed:** hook output reaches a subagent's prompt through the SubagentStart event.
- **Unconfirmed:** the SessionStart route this entry describes. That observation does not show it, and no
  other observation does.

The mitigation stays, because it holds for any injected block whatever its route.

## A denied dispatch comes from the delegation handoff classifier

Auto mode runs a transcript classifier over tool calls, and a subagent handoff carries a classifier at
delegation that can deny, plus one at return that only warns. A SessionStart preamble denies nothing: it
is informational, and its contribution is to the user-message stream the classifier reads, which is the
leak above. A denial returns as a tool result carrying its reason. After three blocks in a row, or 20 in
total, auto mode pauses and Claude Code resumes prompting. A headless `claude -p` run with no permission host
keeps working past a threshold. A blocked action of its main conversation then runs only where a
PermissionRequest hook allows it. With `permissions.denyInsteadOfPrompting` on, the turn ends after 20
consecutive blocked or refused calls. An unattended run stops itself before either threshold, at the cap
`references/scope-findings.md`'s `## Degraded passes` section states. The stop happens through superdev's own
block procedure and leaves a tracker record, so the run does not go on with its dispatches refused (ADR 0041). The
documented stage-2 false-positive rate is 0.4%, so a denial is not by itself evidence of a real hazard.
Plugin subagents ignore the `permissionMode`, `hooks`, and `mcpServers` frontmatter fields, so superdev's
own agents cannot change any of this; the levers are the consumer's `permissions.allow` and a copy of the
agent under `.claude/agents/`. What the chain does about a denial is `references/scope-findings.md`'s
`## Degraded passes`, and ADR 0039 records the decision.

Verified 2026-08-23, against Anthropic's *How we built Claude Code auto mode* engineering post
(`https://www.anthropic.com/engineering/claude-code-auto-mode`) and the *Create custom subagents*
documentation (`https://code.claude.com/docs/en/sub-agents`), both read that day.

Verified 2026-12-30, against the permission-modes docs (`https://code.claude.com/docs/en/permission-modes.md`): the
**Repeated blocks** item and the section "Repeated-block thresholds" state the two thresholds, the pause, the
behaviour of a `-p` run with no permission host, and the effect of `permissions.denyInsteadOfPrompting`. No run
exercised them here.

## The permission classifier can deny ship's merge call

Auto mode's classifier reads the main session's own tool calls, not only a subagent handoff. It can deny
`/superdev:ship`'s squash-merge call, with a reason such as `Merge Without Review`, even though the
operator typed the command. The denial returns as a tool result, and its text invites the model to reach
the same goal through another tool, such as the host's API in place of `gh`. `/superdev:ship` merges
nothing further on a denial, tries no other route, and names the denial and the mitigation
(`plugin/agents/ship-step.md`, section 4, the merge). An attended ship runs `step block`. A ship under afk
consent runs `step clear` instead and blocks the scope anchor. Either one publishes the run-state snapshot
only where it made a ledger write that `references/run-state.md`'s `## Publishing run state` lists. The mitigation is the operator's: an
allow rule for the merge command in the permission settings, or running ship in a mode that prompts for
it. Plugin hooks and skills cannot change the classifier's verdict.

Fix required at: Claude Code. A classifier that treated the operator's own typed ship command as
consent to its merge would remove the denial.

Verified 2026-11-09, on Claude Code 2.1.317, in a session transcript of a ship run in another repository
(`open-settlers`, scope `head-on-pass`). Observed: the merge call's tool result read "Permission for this
action was denied by the Claude Code auto mode classifier. Reason: [Merge Without Review]." and went on
to say the model may attempt the action through other tools.

## A subagent spawns subagents of its own

A subagent whose `tools:` lists `Agent` spawns subagents of its own, nested up to three layers below the main
conversation. An `Agent(type)` allowlist in a subagent's definition is ignored: it restricts only a main thread
started with `claude --agent`. A spawned subagent's model is the call's `model`, then the definition's `model`, then
`CLAUDE_CODE_SUBAGENT_MODEL`, then the parent's. Its effort is `CLAUDE_CODE_EFFORT_LEVEL`, then the call's `effort`,
then the definition's `effort`, and a plugin agent's definition counts. A dispatch with neither can take the effort of
the agent that spawned it. A resumed subagent keeps the effort its call passed. The call's `effort` needs Claude Code
2.1.292 or later. A subagent's own `Agent` call fires `PreToolUse` carrying that
subagent's `agent_id` and `agent_type`, and the controller's carries no `agent_id`. A plugin agent's `agent_type` is
plugin-scoped, such as `superdev:doc-reader`, never the bare frontmatter name.

**Mitigation:** `references/delegation.md` states the types an agent spawns (ADR 0307, ADR 0334), and no hook refuses a
spawn. Every superdev agent's definition states `effort: medium`, so no agent takes its dispatcher's effort (ADR 0357).
`references/dispatch-sizing.md` states how a dispatcher sizes a call, and leaves `effort` out where the tool has none.
Steering's stop and hint delivery read a call's `agent_id` and `agent_type` (`lib/steering.js`), resting on the
prefixed `agent_type` observation below (Claude Code 2.1.327, 2026-12-06). A call with no `agent_id` is the main loop's.

Verified 2026-12-06, against the sub-agents docs (`https://code.claude.com/docs/en/sub-agents.md`): the section
"Let subagents spawn their own subagents" states nesting up to three layers below the main conversation, "Restrict
which subagents can be spawned" states that an `Agent(type)` list is ignored in a subagent's definition, and "Choose
a model" states the order: the call's `model`, the definition's `model`, `CLAUDE_CODE_SUBAGENT_MODEL`, then the
parent's model.

Verified 2026-12-06, on Claude Code 2.1.327, with a logging hook under `claude -p`. A subagent's own `PreToolUse` on
`Agent` carried that subagent's `agent_id` and `agent_type` (a `general-purpose` subagent spawning `Explore`). A
superdev agent's `agent_type` read `superdev:doc-reader`. A nested `SubagentStop` carried the child's own `agent_id`.
The controller's `PreToolUse` on `Agent` carried no `agent_id`.

Verified 2026-12-06, against the hooks reference (`https://code.claude.com/docs/en/hooks.md`). Its "Common input
fields" section describes `agent_id` as the identifier of the subagent or in-process teammate a hook fires in, and its
"Configuration" section states that a plugin's hooks run inside subagents and that a tool event there carries
`agent_id` and `agent_type`. Its "SubagentStart" section states that a plugin's subagent reports the plugin-scoped type,
such as `my-plugin:reviewer`, not the bare frontmatter name. The reference states no rule that a main-session event
omits `agent_id`. Only the controller's `PreToolUse` on `Agent` was observed without one: the controller's
`PostToolUse`, `PostToolUseFailure`, and `PermissionDenied` on `Agent`, and its `SendMessage` and `TaskStop` events,
were not captured.

Verified 2026-12-29, against the sub-agents docs. "Choose an effort level" states that the call's `effort` overrides the
definition's field and stays in effect on a resume, that `CLAUDE_CODE_EFFORT_LEVEL` takes precedence over both, and that
the call's parameter needs Claude Code v2.1.292 or later. "When a subagent has no `effort` field or parameter" lists the
effort set for the subagent that spawned it. The
[plugin components docs](https://code.claude.com/docs/en/plugins/components.md), "Frontmatter fields in plugin agents",
list `effort` among the supported fields.

Verified 2026-12-29, on Claude Code 2.1.358, with this plugin loaded through `claude -p --effort high --plugin-dir`. The
main loop dispatched `superdev:simplicity-reviewer`, whose definition states `effort: medium`, twice. The first call
passed no effort, and every assistant record of that agent's transcript reads `"effort":"medium"`. The second call passed
`low`, and its records read `"effort":"low"`. The main loop's own records read `"effort":"high"`.

## A PreToolUse command rewrite reaches PostToolUse hooks

A PreToolUse hook can return `updatedInput`, which replaces a tool's arguments before the tool runs.
A PostToolUse or PostToolUseFailure hook then receives the rewritten `tool_input`, because that is the
command that ran. RTK, a third-party output filter, ships such a hook: it rewrites `bun run test` to
`rtk bun run test`. The run trace reads no Bash command (INV-0255): it records a test run only from
`scope.js test`, which writes the run line itself, so a rewrite hides no run.

**Mitigation (implemented):** none is needed. No hook under `plugin/` reads a Bash command (INV-0255, ADR 0334), so a
rewrite of the command, and an `rtk` prefix an agent types itself, change no decision. `hooks/slicetree-sweep.js` and
`hooks/scope-prune.js` run on Stop and read no command.

**Fix required at:** no platform fix is due, because no superdev hook reads the command (INV-0255).

Verified 2026-10-08, on Claude Code 2.1.289 and rtk 0.51.0. Two session transcripts of that day show
RTK's PreToolUse hook rewriting `bun run test` to `rtk bun run test`, and the run-trace hook of superdev
0.66.1 recording no `run` line for either run. A full run that RTK did not rewrite, with the same working
directory, recorded its line. `rtk bun run t` on a script that exits 3 exited 3. The hooks reference
(`https://code.claude.com/docs/en/hooks`) states that `updatedInput` replaces the tool's arguments
before it runs.

Verified 2026-10-09, on Claude Code 2.1.289 and rtk 0.51.0. `rtk rewrite` printed `rtk git commit -m x`
for `git commit -m x`, and `rtk git add -A && rtk git commit --no-edit` for the compound form. It printed
nothing and exited 1 for `git merge x`, `git merge --abort`, and `git -C <path> merge --continue`, so
RTK leaves a merge as written. It rewrote `git push`, `git pull`, `git checkout`, `git stash`, and
`git worktree remove` too. The hooks reference states that all matching hooks run in parallel.

Verified 2026-10-09, on Claude Code 2.1.289 and rtk 0.51.0. `rtk --help` listed `-v`/`--verbose`,
`--ultra-compact`, and `--skip-env` as rtk's global options that take no value. `rtk rewrite` printed
`rtk git push origin x` for `git push origin x` and `rtk gh pr merge 5` for `gh pr merge 5`, and printed
nothing for `git rebase main` and `tea pr merge 5`. `rtk tea --version` ran `tea` and printed its version,
so rtk runs a command it does not filter as written.

Verified 2026-10-09, on Claude Code 2.1.289 and rtk 0.51.0. `rtk --help` described `proxy` as "Execute
command without filtering but track usage", `err` as "Run command and show only errors/warnings", `run`
as "Execute argv directly, or a command string through an explicit shell", `summary` as "Run command and
show heuristic summary", and `test` as "Run tests and show only failures". Each subcommand's own `--help`
listed `--ultra-compact` and `--skip-env` as options that take no value. `rtk proxy`, `rtk run`,
`rtk summary`, and `rtk test` each ran `git --version` and printed its version, and `rtk err touch <file>`
created the file. `rtk log` and `rtk pipe` read a file or stdin and run no command.

Verified 2026-10-09, on rtk 0.51.0. `rtk proxy -- git --version`, `rtk run -- git --version`,
`rtk test -- git --version`, and `rtk summary -- git --version` each printed git's version, and
`rtk err -- git --version` reported that the command completed. Each subcommand runs the command after
its `--` separator. `rtk proxy rtk git --version` printed git's version too, so an rtk behind another rtk
runs the command behind it.

## Native Windows runs superdev under Git Bash

Claude Code runs on native Windows, and with Git for Windows installed it uses Git Bash as its shell.
superdev's hooks and scripts run under native Node, which does not translate MSYS paths such as
`/c/Users/…`. A path that git prints, or that a command carries as text, can therefore differ from a path
Node builds. Windows without Git Bash, where Claude Code uses PowerShell, is not supported.

**Mitigation (implemented, ADR 0150, INV-0153):** a shell runs only an operator-supplied command, and
that shell is `sh` from PATH, which Git for Windows provides. superdev's own process supervision, worktree
cleanup, and git calls are Node code or direct spawns with an argument array. A run's process tree ends
with `taskkill /pid <pid> /t /f` on Windows and with a process-group kill on POSIX. A path from git output
or from command text is normalized before it is compared with a path Node builds. A Windows process whose
parent has already exited is outside the tree `taskkill /t` walks, so it can outlive a killed run.

**Smoke checklist (manual, on a Windows machine with Git for Windows and Node on PATH):**

- `/superdev:publish-kb` publishes a staged page, and a live page reads back.
- `scope.js test` records the test command's exit status, for a test command in POSIX syntax and for a
  `scope.js test path` over quoted paths.
- The Stop hook sweeps a merged slicetree. It reaps a scope when four conditions hold:
  - the ledger reads `closed`;
  - the run root has sat unchanged past the seven-day staleness window;
  - the scope branch is contained in base or gone;
  - the run root holds no scopetree and no slicetree.
- A `/c/…` path in a command locates the ledger.
- `core.hooksPath=/dev/null` disables git hooks under Git for Windows.

**Fix required at:** no platform fix is due. Node on PATH and Git for Windows are stated prerequisites
(`README.md` → Install).

Verification: pending. Date it, with the Claude Code and Git for Windows versions, when the checklist runs.

## The desktop app's wrap-up guidance competes with the chain start

The Claude desktop app's system prompt tells the model that a follow-up acting on the session's own
findings stays in the session and is asked through its wrap-up box (`mcp__ccd_turn__wrap_up`). The next
command a superdev Next block names is such a follow-up. Late in a long run, that guidance can win over
`references/response-shapes.md`'s `## The chain start`, and the session ends on the Next block after a
wrap-up call, with the successor not started.

**Mitigation (implemented, ADR 0253):** `## The chain start` makes the start the first action of the
closing, ahead of the app's wrap-up call. No hook holds a missed start. A missed start costs the operator
one typed command, the one the Next block prints.

**Fix required at:** none in superdev. The app's guidance is the app's own.

Verified 2026-11-03, on Claude Code 2.1.310 in the Claude desktop app: the system prompt of a session
carried the guidance that one piece of work acting on what the session just found stays in the session and
is asked through `wrap_up`. Operator reports of attended sessions ending on a Next block after a `wrap_up`
call, with the next command not started, are the evidence ADR 0213 records.

## The desktop app's next-step box can carry the ship question

In the Claude desktop app, the main loop may ask the ship question in the wrap-up box
(`mcp__ccd_turn__wrap_up`) instead of on an `AskUserQuestion` card. A button there reaches Claude Code as a
typed prompt holding its label, not as a card answer. When the main loop registered the question, a typed
prompt equal to the yes label recorded nothing on an attended run, so the operator was asked again.

**Mitigation (implemented, ADR 0341):** the step agent that ends `step: ship-question` registers the
question itself with `scope.js consent pending`, before its marker, with the fixed yes label `Yes, ship
it` and the main session's id. The consent hook records `Yes, ship it` typed in that session as the yes,
so a card answer, a reply button, and a typed reply all count once. The main loop registers nothing.

**Fix required at:** none in superdev. The app's surfaces are the app's own.

Verified 2026-12-19, on Claude Code 2.1.353 in the Claude desktop app: the local session transcripts
`ab14b950-1890-48b2-b055-edf9f556d37f` (scope conduct-closes-unaided, PR #1046) and
`771edb44-2a03-4c9d-9394-f05c56353322` (scope run-state-write-checks, PR #1044) each show a
`mcp__ccd_turn__wrap_up` ship ask with no `consent pending` before it, the button's label arriving as a
typed prompt, `scope.js consent` reading `none`, and the question asked again on a card.

## Code Mode refuses a tool call whose PreToolUse hook gives no decision

Code Mode is an experimental Claude Code setting (`CLAUDE_CODE_EXPERIMENTAL_CODE_MODE=1`, interactive
terminal sessions only). In it, Claude writes JavaScript that the `REPL` tool runs, and the code makes the
tool calls. Each call from code reaches the PreToolUse and PostToolUse hooks under its own tool name. A
subagent also works in Code Mode, and its calls carry `agent_id` and `agent_type`. `steer.js`
therefore matches and decides as it does outside Code Mode. One behaviour
differs:

- A PreToolUse hook that fails without a decision refuses a call from code. Exit 126, exit 127, an exit
  above 128, and a timeout each refuse it. Exit 1, the exit of an uncaught Node exception, lets the call
  run with a non-blocking error, as it does outside Code Mode. superdev's one PreToolUse hook
  runs `node` from PATH only where `SUPERDEV_STEER_FILE` is set, which is a conducted session. Where `node` is
  missing there, every call from code is refused.

**Mitigation:** none shipped. Node on PATH is a stated prerequisite (root `AGENTS.md` → Stack), and a
refusal fails closed.

**Fix required at:** none in superdev while Code Mode is experimental.

Verified 2026-11-19, on Claude Code 2.1.327 in a terminal session, Opus 5.5, auto mode, in a scratch
repository whose project hooks logged every event. A PreToolUse Bash hook exiting 1, then throwing, then
exiting 127, was run from code. The first two calls ran. The third was refused with "PreToolUse:Bash hook
error: [node]: the hook failed, so this call was not run.", and a retry was refused the same way. Outside
Code Mode, on the same version, all three calls ran. An Agent dispatched from code logged PreToolUse(Agent),
PostToolUse(Agent), PostToolUse(REPL), then UserPromptSubmit with `source` `poll_event`. The subagent's own
`sleep 45` ran through its own REPL call, with `agent_id` and `agent_type` `general-purpose` on the hook
input. Its poll event carried the same `agent_id`.

## A subagent's foreground Bash call moves to the background after 180 s

Inside a dispatched subagent, Claude Code moves a foreground Bash call to the background once it has run for
180 s, even when the call passes `timeout` 600000. The tool result reads "Command was moved to the background
(ID: …) after running for 180s", names the output file, and says the subagent will be notified when the command
completes. In the main session, a foreground call with the same `timeout` runs past 180 s. The documentation
describes the move only at the call's own timeout, and states that a foreground subagent's moved command stops
when the subagent's run ends. It offers no tool that blocks until a background command ends. `implementer`'s
`tools` list holds neither `TaskStop` nor `Monitor`.

**Mitigation (implemented):** a subagent writes each test run's exit status into the run's output file, and
waits for that line with repeated Bash calls of under 180 s before it reads the outcome. Each wait call sets the Bash
tool's `timeout` to 175000, because the default of 120000 ms is shorter than the wait. It starts no second copy
of a moved run and ends no turn while the run lasts (`plugin/references/test-selection.md`'s
`## The two commands`, ADR 0264).

**Fix required at:** the Claude Code platform layer: a foreground subagent call that keeps its `timeout`, or a
blocking wait on a background command.

Verified 2026-11-20, from the local transcripts of 2026-11-14 to 2026-11-20 on Claude Code 2.1.321, 2.1.325, and
2.1.326. In subagent transcripts, 59 foreground Bash calls were moved to the background, 52 of them with "after
running for 180s", and 31 of the 59 were test runs. 4 subagent calls ran past 185 s in the foreground. In main-session transcripts, 29 foreground
calls ran past 185 s and none moved at 180 s. The documentation read that day
(`https://code.claude.com/docs/en/tools-reference.md`, `https://code.claude.com/docs/en/sub-agents.md`,
`https://code.claude.com/docs/en/env-vars.md`) names no 180 s limit.

Verified 2026-11-27, on Claude Code 2.1.330, in a main session: the wait command
`timeout 170 sh -c 'until grep -q "^exit=" "$f"; do sleep 5; done'` returned exit 0 once a background run appended its
`exit=` line, across repeated calls over several minutes of runs, and a foreground call with `timeout` 170000 that
outlasted it was moved to the background at that timeout ("Command did not complete within its 170s timeout and was
moved to the background"). ADR 0291 extends the mitigation to the main session: every test run
and `scope.js prepare` call runs in the background and is waited out this way, since a run may first wait for a
test slot.

Verified 2026-12-23, from the local transcripts of the 32 days before it, in 449 `implementer` transcripts on plugin
0.127.0 or later. 259 foreground Bash calls were moved to the background, and 178 of them were waits. A wait of the form
`timeout <seconds> sh -c '… exit= …'` was moved in 0 of 301 calls that set the tool's `timeout`, and in 13 of 251 that
left it unset. Waits of any other form made up the other 165.

## A step agent has no call that waits for a resumed child

A subagent that resumes a child with `SendMessage` gets only an acknowledgement, and the child's report arrives later as
a message. No tool blocks until it arrives. In auto mode, a subagent that ends its turn instead is told to hand back at once, which ends
its run, and the child's report then goes to the main session.

**Mitigation (implemented):** the subagent holds its turn open with one foreground `sleep 170` at a time. An arriving
message moves that call to the background and reaches the subagent at once (`plugin/references/delegation.md`'s
**Waiting for a child**).

**Fix required at:** Claude Code, a blocking wait on a resumed subagent.

Verified 2026-12-30, on Claude Code 2.1.358 in the desktop app, in auto mode, with two probe agents. The one that ended
its turn got "Your report has not been delivered. Call SubagentHandback", and the main session received its child's report. The
other waited with one `sleep 170`: its child's command ended at 01:24:35, and it went on by 01:25:00, with the call
"moved to the background … so that a message that arrived while it was running can reach you". The documentation read
that day (`https://code.claude.com/docs/en/sub-agents.md`, `https://code.claude.com/docs/en/tools-reference.md`) names no
blocking wait, states that `TaskOutput` was removed in v2.1.277, and does not say when a report reaches a subagent that
is still working.

## No alert on a pending AskUserQuestion

A command that stops on an `AskUserQuestion` waits for an operator who may have walked away. Claude Code's own
alerts do not cover it. A `Notification` hook receives the alerts Claude Code sends (`permission_prompt` after about
six seconds, `idle_prompt` about 60 seconds after a turn ends, and others), and `AskUserQuestion` is not among their
triggers. A hook cannot create or change an alert, and no hook output raises one.

**Mitigation:** none shipped. superdev raises no alert of its own (ADR 0275).

**Fix required at:** Claude Code, an alert on a pending `AskUserQuestion`.

Verified 2026-11-21, on Claude Code 2.1.327 in the desktop app, against code.claude.com/docs (`hooks.md#notification`,
`tools-reference.md`): the `Notification` hook's triggers name no pending `AskUserQuestion`, and no hook output
raises an alert.

## A nested `claude -p` starts inside a Claude Code session

`/superdev:conduct` starts each repository's chain as a headless `claude -p` from inside the conductor's own session
(ADR 0303), so the conductor's Bash call must be able to start one.

**Mitigation (implemented):** the conductor starts each headless session through its Bash tool and classifies the JSON
it prints with `scope.js conduct classify`. A start that fails reads as a `failed` end and is reported with its repository.

**Fix required at:** none. The behaviour is what the conductor needs.

Verified 2026-12-05, on Claude Code 2.1.327, from inside a Claude Code session: `claude -p --model haiku
--output-format json --permission-mode default "Reply with exactly the word PONG. …"` run from a Bash call exited with
one JSON object whose `subtype` was `success`, `is_error` was `false`, `terminal_reason` was `completed`, and `session_id`
was set, and whose `result` began `PONG`.

## `AskUserQuestion` is absent in `claude -p`

A headless session has no operator to answer a question. The conductor therefore relays each question a conducted
command asks, as the session's last line (`conducted: question …`), and asks the operator itself with `AskUserQuestion`
in the conductor session (ADR 0304).

**Mitigation (implemented):** a conducted command makes a relayed stop where an attended run would ask
(`references/scope-mode.md`'s `## Conducted`) and calls no `AskUserQuestion`.

**Fix required at:** none.

Verified 2026-12-05, on Claude Code 2.1.327 with superdev 0.131.0 installed from the marketplace: the `init` event of
`claude -p --model haiku --output-format stream-json --verbose --permission-mode default` run from an empty git
repository listed 359 tools, none of them `AskUserQuestion`, and listed `superdev@superdev` among its plugins.

## A plugin skill sent as a `claude -p` prompt runs in the directory the session starts in

The conductor starts `/superdev:implement <anchor reference> --conducted` as the prompt of a `claude -p` session started from
another repository's checkout (ADR 0303). superdev reads its configuration, run roots, and hook inputs from the
session's own directory.

**Mitigation (implemented):** the conductor changes into the participant's checkout in the same Bash call that starts or
resumes its session, and starts it with the plugin loaded by the operator's own installation.

**Fix required at:** none. The behaviour is what the conductor needs.

Verified 2026-12-05, on Claude Code 2.1.327 with superdev 0.131.0 installed from the marketplace: `claude -p --model haiku
--output-format json --permission-mode default "/superdev:status"` run, with no `--plugin-dir`, from an empty git
repository outside this checkout returned `subtype` `success` and a `result` reading "No superdev runs found in this repo.
The slice store is not configured: `docs/agents/issue-tracker.md` is absent." The skill ran against the empty
repository's directory, which holds no `docs/agents/`, and not against this checkout, which does.

## A resumed `claude -p` session keeps its session id

A conducted command writes `conducted <session id>` into its run lock, and a session the conductor resumes with
`claude -p --resume <id>` reads the lock back and compares its first line with its own session id
(`references/scope-mode.md`'s **Resuming**). The comparison holds only while a resumed headless session keeps the id it started with.

**Mitigation (implemented):** none needed. A lock's first line other than `conducted <own session id>` makes the
resumed session stop and report a takeover, so a changed id would stop the run, never write into another's run.

**Fix required at:** none. The behaviour is what the conductor needs.

Verified 2026-12-05, on Claude Code 2.1.327: `claude -p --model haiku --output-format json --permission-mode default
"Reply with exactly the word ONE."` printed `session_id` `eface43e-5cd7-4da4-9525-f1eb096fe8de`, and `claude -p --model
haiku --output-format json --permission-mode default --resume eface43e-5cd7-4da4-9525-f1eb096fe8de "Reply with exactly
the word TWO, then the word you replied with before."` printed the same `session_id` and the `result` `TWO ONE`.

Verified 2026-12-05, on Claude Code 2.1.327, for the `${CLAUDE_SESSION_ID}` skill substitution: a scratch git repository
outside this checkout held one project skill, `.claude/skills/sid/SKILL.md`, whose body asked for the reply
`SID=${CLAUDE_SESSION_ID}`. `claude -p --model haiku --output-format json --permission-mode default "/sid"` printed
`session_id` `6126982c-7511-47c3-bb1d-930bd32f3a71` and the `result` `SID=6126982c-7511-47c3-bb1d-930bd32f3a71`. The
same command with `--resume 6126982c-7511-47c3-bb1d-930bd32f3a71` printed the same `session_id` and `result`. The
session's transcript holds the skill body the resumed call injected as its own meta user message, and that message reads
`SID=6126982c-7511-47c3-bb1d-930bd32f3a71`: the substitution ran again in the resumed session and gave the original id.
`CLAUDE_SESSION_ID` is no environment variable of the session's Bash tool, where `printenv` printed nothing.

## A headless `claude -p` session is re-invoked when its background Bash call exits

`/superdev:afk` starts each anchor's chain as a headless `claude -p` session (ADR 0306), and that chain's ship waits on
CI through a background Bash call. A headless session that ends its turn on such a call finishes only if the platform
re-invokes it when the call exits.

**Mitigation (implemented):** ship's CI wait runs as a background Bash call, and the afk driver waits on the session's
own exit. `--session-id` names the session the driver starts, so the driver records the id before the session runs, and
`scope.js afk consent` compares that recorded id with the invoking session's own. The conductor's start
(`skills/conduct/SKILL.md` §3) passes `--session-id` the same way and records the id as the participant's `live`
session before the start (ADR 0318).

**Fix required at:** none. The behaviour is what afk needs.

Verified 2026-12-05, on Claude Code 2.1.327: a headless `claude -p` session started an 8 s `sleep` as a background Bash
call and ended its turn. The session was re-invoked when the call exited and printed `REINVOKED` 14 s after the start.

Verified 2026-12-05, on Claude Code 2.1.327: `claude -p --session-id 2f0f9b2d-b757-441d-ad12-03d50eafca0c --model haiku
--output-format json --permission-mode default` printed `session_id` `2f0f9b2d-b757-441d-ad12-03d50eafca0c`, the id it was given.

Verified 2026-12-09, on Claude Code 2.1.327: `claude -p --session-id 14567ed4-0e3b-4412-b33d-b61acd20262b --model haiku
--output-format json --permission-mode default "Reply with exactly the word ONE."` printed `session_id`
`14567ed4-0e3b-4412-b33d-b61acd20262b` and wrote `~/.claude/projects/<dir>/14567ed4-0e3b-4412-b33d-b61acd20262b.jsonl`.

## `claude -p` stops background work ten minutes after its last turn

A headless `claude -p` session that ends a turn while a background subagent or Bash call runs stays alive and is
re-invoked when that work reports. It waits only up to a ceiling, though: `CLAUDE_CODE_PRINT_BG_WAIT_CEILING_MS`,
600000 ms by default, counted from the end of the last turn. At the ceiling it prints `Background tasks still running …;
stopping them.` to stderr, kills the work, and exits with the last turn's text as its result. A conducted implement that
ended its turn to wait on a slice's implementer then ends with no marker line, and `scope.js conduct classify` reads
`failed no-marker` while the slice stays `in-progress`. A session that inherits the desktop app's environment
(`CLAUDE_CODE_ENTRYPOINT=claude-desktop`) is offered no `run_in_background` parameter, so every subagent it dispatches
runs in the background.

**Mitigation (implemented):** every start and resume the conductor and the afk driver run sets
`CLAUDE_CODE_PRINT_BG_WAIT_CEILING_MS=0`, which the platform's own stderr line names as the way to wait indefinitely
(INV-0232). The `headless-bg-wait` drift check holds it.

**Fix required at:** none. The ceiling is configurable, and superdev sets it.

Verified 2026-12-07, on Claude Code 2.1.334: conducted session `6bd1cc37-8430-4ce6-8c7e-474b1ad93fe9` ended its last
turn at 13:51 CET after dispatching an implementer, and its implementer's transcript ends with `[Request interrupted by
user]` at 14:02:14 CET. The JSON result's `subagent_stats` read `requested` `unset` 3 and `killed` `system` 1, and the
binary's default for the variable is `600000`.

Verified 2026-12-07, on Claude Code 2.1.334: one prompt had `claude -p --model sonnet` dispatch a background
general-purpose subagent running a 40 s `python3` sleep, end its turn, and print `conducted: waiting` once the report
arrived. With `CLAUDE_CODE_PRINT_BG_WAIT_CEILING_MS=15000` stderr read `Background tasks still running 15s after the last
turn …; stopping them.`, `killed` `system` was 1, and `conduct classify` printed `failed no-marker`. With
`CLAUDE_CODE_PRINT_BG_WAIT_CEILING_MS=0` the subagent completed and `conduct classify` printed `waiting`.

**The nested case.** The setting governs the background work the headless session itself started. It does not reach a
nested subagent's own background work: a subagent that dispatches a child in the background and ends its turn leaves
that child to its own wait, and the session's result can arrive with no marker line while the nested work still runs.
The mitigation is `references/delegation.md`'s **One hand-back**: every superdev agent ends its turn only once every
child and every background command of its own has ended.

Verified 2026-12-19, on Claude Code 2.1.341: the headless documentation's "Background tasks at exit" section names
`CLAUDE_CODE_PRINT_BG_WAIT_CEILING_MS` for the run's own background subagents and workflows and says nothing of a
nested agent's background work. Field evidence, intent #1026: a conducted child ended `failed no-marker` after 3 h 22 min
while a nested agent's background work still ran, its start carrying `CLAUDE_CODE_PRINT_BG_WAIT_CEILING_MS=0`.

## Auto mode denies a call a PreToolUse hook changed after its review

In auto mode the server reviews a tool call before it runs. A PreToolUse hook that returns `updatedInput` changes the
call after that review, and Claude Code can deny the changed call with the reason `a hook changed this call's input
after auto mode reviewed it`. A command-rewriting hook in the operator's own setup then gets a conducted child's call
denied, and the child would read it as any other denial. When the model repeats the
call verbatim in its next response, the hook still runs, and any `updatedInput` it returns is dropped, so what runs is
what the server reviewed. The hook can still deny that call or send it to the permission prompt.

**Mitigation (implemented):** `references/delegation.md`'s **A hook-changed call** reissues such a call once, verbatim,
and never reissues any other denial. A second denial of the same call ends as the caller's posture ends a stop it cannot
pass. `references/scope-mode.md`'s `## Conducted` and every agent body reach the rule. The operator can also change a
conduct run's permission mode with `scope.js conduct set <L> mode <mode>`, which takes effect at the next start or
resume.

**Fix required at:** Claude Code, which could pass a hook's rewrite to the review instead of denying the changed call.

Verified 2026-12-19, on Claude Code 2.1.341, from the documentation alone, with no probe: the hooks reference's
"PreToolUse `updatedInput` in auto mode" section states the denial reason above, that it shows in interactive terminal
and VS Code sessions on a direct Anthropic API connection, and that a verbatim repeat drops the hook's `updatedInput`.
The permission-modes page's "Server-side classifier review" section states that Claude Code can deny an action a hook
changed after review with no verdict.

## A resumed `claude -p` session runs under the mode its resume passes

The conductor reads the conduct record's permission mode at every start and resume, so a mode the operator changes
mid-run reaches a participant at its next resume. That holds only while `claude -p --resume <id> --permission-mode <m>`
runs the resumed session under `<m>`, and not under the mode the session started in.

**Mitigation (implemented):** none needed. Every resume the conductor runs passes `--permission-mode <mode>` from the
record (`skills/conduct/SKILL.md`'s **The resume**).

**Fix required at:** none. The behaviour is what the conductor needs.

Verified 2026-12-19, on Claude Code 2.1.341: `claude -p --session-id eff89f0e-f551-4290-bede-b1034eeff0dc
--permission-mode default --output-format json "Reply with the single word: one"`, then `claude -p --resume
eff89f0e-f551-4290-bede-b1034eeff0dc --permission-mode acceptEdits --output-format json "Reply with the single word:
two"`, both exited 0 with the results `one` and `two`. The session's transcript records `"permissionMode":"default"` on
its first turn and `"permissionMode":"acceptEdits"` on the resumed one. The sessions documentation's "Permission mode on
resume" section says a resumed `claude -p` starts in the mode a new `claude -p` run would start in, and the
permission-modes page states that `--permission-mode` sets that mode and works with `-p`.

## The afk driver reads the plugin version from the installed-plugins listing, not from `${CLAUDE_PLUGIN_ROOT}`

`/superdev:afk` records the plugin version a chain would run (ADR 0306) and a child session started later must match it.
`${CLAUDE_PLUGIN_ROOT}` names the versioned cache directory the driver session loaded. That it keeps this load-time value
after an update is inferred from the versioned path, and no run observed it.

**Mitigation (implemented):** the afk driver reads the version from `claude plugin list --json`, which prints one entry
per install scope, and ends the run unless exactly one `superdev@superdev` entry matches.

**Fix required at:** none. The inference is conservative: a stale `${CLAUDE_PLUGIN_ROOT}` is never the source.

Verified 2026-12-05, on Claude Code 2.1.327: `~/.claude/plugins/cache/superdev/superdev/` held one directory per
installed version (`0.131.0`, `0.132.0`), and `claude plugin list --json` printed `superdev@superdev` with `version`
`0.132.0` and `installPath` `.../cache/superdev/superdev/0.132.0`, the same values `installed_plugins.json` records after
its `lastUpdated` of the same day. The listing reads that local record and made no network call. That a new `claude -p`
session loads the recorded `installPath` was not exercised, since an update would change the installed plugin.

## `claude auth status --json` reports whether a headless session can authenticate

`/superdev:conduct` starts headless `claude -p` sessions that run for hours (ADR 0310). A claude.ai login past its expiry
fails such a session only after it starts. `claude auth status --json` prints `loggedIn`, `authMethod`, `apiKeySource`
where an API key is in use, and `loginExpiresAt`, an ISO time for a claude.ai login. A `CLAUDE_CODE_OAUTH_TOKEN` login reports `authMethod`
`oauth_token`, `apiKeySource` `null`, and `loginExpiresAt` `null`; an `apiKeySource` of `null` or absent means no key is in
use (checked 2026-12-07 on Claude Code 2.1.334, ADR 0310).

**Mitigation (implemented):** `scope.js conduct auth` reads the JSON and refuses a status that is not JSON, not logged
in, or a claude.ai login with no API key whose `loginExpiresAt` is past or unparseable. The conduct skill runs it before
every start and resume.

**Fix required at:** none.

Verified 2026-12-07, on Claude Code 2.1.334: `claude auth status --json` printed `loggedIn` `true`, `authMethod`
`claude.ai`, no `apiKeySource` key, and `loginExpiresAt` `2027-01-05T22:08:42.016Z`.

## A headless `claude -p` session that hits a usage limit ends with the limit message as its result text

`/superdev:conduct` runs headless `claude -p` sessions for hours (ADR 0310). A session that reaches a usage, session, weekly,
or spend limit ends with a message whose own line opens `You've hit your` followed by `5-hour limit`, `session limit`,
`weekly limit`, or `org's monthly spend limit`, with a ` · resets <time>` clause for the time-based limits. The message arrives
as the `result` text of the JSON result, or as plain text on stdout or stderr where no JSON result is written. The same
wording can be quoted inside a question or a report.

**Mitigation (implemented):** `scope.js conduct classify` reads a valid `conducted:` marker first, then a line that opens with
the limit wording, with a straight or typographic apostrophe (from the result text, non-JSON stdout, or the `--stderr` file), and prints `limited` with the `reset`
clause, ahead of the exit and error reasons. A limit phrase quoted mid-line or inside a marker line never matches.

**Fix required at:** none.

Observed 2026-12-19 on Claude Code 2.1.341 transcripts: the wording above, in the result text. The stdout and stderr channel is assumed and unobserved, since no transcript held a limit message outside the result text. Whether such an end sets
`is_error` was not exercised, since forcing a limit would spend the account's allowance, so classification ignores the flag.

## A hook inherits the session's environment, fires inside subagents, and adds context to a PreToolUse call

`/superdev:conduct` steers a headless participant through the `steer` hook (ADR 0316). Three Claude Code behaviours carry it.
A hook process inherits the `claude` process's environment (less the `OTEL_*` exporter variables, and the variables
`CLAUDE_CODE_SUBPROCESS_ENV_SCRUB=1` strips), so `SUPERDEV_STEER_FILE`, set on the start or resume line, reaches it. A subagent's tool
call fires the same configured `PreToolUse` hooks as the main conversation, and its input carries `agent_id` and `agent_type`.
A `PreToolUse` hook's `hookSpecificOutput.additionalContext` reaches the model as a system reminder beside the tool result.

**Mitigation (implemented):** `hooks/steer.js` reads the file only when the variable is set (its `hooks.json` command is shell-gated),
matches a hint's target against `agent_type` and the absence of `agent_id`, and delivers it once as `additionalContext` wrapped as
operator data. It holds no fallback for a session whose hooks do not run: the hint stays pending, and `conduct status` shows it so.

**Fix required at:** none.

Verified 2026-12-09, on the documentation at code.claude.com/docs/en/hooks.md (read for the plan on 2026-12-08 and again on 2026-12-09):
"A hook process inherits the parent environment, apart from the `OTEL_*` exporter variables"; "When a subagent calls a tool,
tool events such as `PreToolUse` and `PostToolUse` fire the same configured hooks as in the main conversation, and the input carries
the `agent_id` and `agent_type`"; "Claude Code wraps the string in a system reminder and inserts it into the conversation at the point
where the hook fired", placed next to the tool result for `PreToolUse`. A live conducted session was not run for this entry.

## `claude agents --json` lists a running headless `claude -p` session

A conductor that stopped before a participant's session ended leaves that session running with nothing waiting on it. A rerun
must tell such a session from one that is gone (ADR 0318). The documentation describes `claude agents` as listing interactive
and background sessions, and says nothing of headless `-p` sessions.

**Mitigation (implemented):** `skills/conduct/SKILL.md` §2 pipes `claude agents --json` into `scope.js conduct alive`, which
reads a participant whose `live` id a row's `sessionId` names as running. Output the verb cannot read, or a failed
`claude agents` call, asks the operator before any session is treated as gone.

**Fix required at:** none.

Verified 2026-12-09, on Claude Code 2.1.327: a `claude -p --session-id d865c44d-6186-4bea-ae1f-df8018377a0a --model haiku
--output-format json --permission-mode default` session started in a temporary directory ran a 30 s foreground Bash call.
`claude agents --json`, run from `/tmp` 15 s after the start, printed a row with `sessionId`
`d865c44d-6186-4bea-ae1f-df8018377a0a`, `pid` `53474`, `cwd` the temporary directory, `kind` `interactive`, and `status`
`busy`. Run again after the session printed its result, the listing held no row with that `sessionId`.

The run lock names its holder session by this listing too: a lock is live exactly while a readable listing names the holder's
id, and a listing that fails, hangs past its 5 s bound, prints no JSON array of rows with a string `sessionId`, or prints `[]`
reads the lock by its mtime (ADR 0322, INV-0244). A `claude` that is missing or cannot start reads the same way. On native Windows
the listing spawns `claude` without a shell, which does not resolve a `claude.cmd` shim, so the call fails with `ENOENT` and every
holder lock reads by its mtime. This is the same fallback and is untested on Windows.

Verified 2026-12-10, on Claude Code 2.1.327: `claude agents --json`, run from the repository during a plan session, printed four
rows of `kind` `interactive`, two with `status` `busy` and two with `status` `waiting`, so an idle interactive session
waiting on the operator is listed. The call took about 0.2 s. The evidence that a row disappears once its session ends comes
from a headless `claude -p` session (2026-12-09, above), and no interactive session was watched to its end. Open check: whether
a session's id stays the same across `/clear`. A lock holder whose id changed would read as gone, and epic #885 lists a session id
changing on `/clear` as a deferred non-goal.

The list also tells whether a run between two steps is still worked on. A step's end leaves the line `last=<session id>`
in the run lock, with the id from `CLAUDE_CODE_SESSION_ID`. `scope.js prerun list` can print that run as `between` only
while the list gives the session the `status` `busy` or `waiting`. ADR 0374 states the other conditions. A row without a
`status` stays valid and gives no `between` line. Verified 2027-01-02, on Claude Code 2.1.358: `claude agents --json`,
run during an implement session, printed four rows, three with `status` `busy` and one with `status` `idle`. In the same
session, `echo "sid=$CLAUDE_CODE_SESSION_ID"` printed the id of the session's own row. It did so in a Bash call of the
main conversation and of a dispatched `superdev:document-step` agent.

The after-step check names the other sessions working in the repository by this listing's `cwd` (INV-0256): `check baseline`
reads it once and `check after` at most once, only when it found a change, and a row counts where its `cwd` lies in a worktree of the repository or where it has no `cwd`. Verified
2026-12-19, on Claude Code 2.1.341: `claude agents --json`, run during an implement session, printed four rows, each with `pid`,
`cwd`, `kind`, `startedAt`, `sessionId`, `name`, and `status`. The implement session's own row gave its `cwd` as the
repository root, the directory it started in, while its shell worked in a scopetree under `.superdev/scopes/`. `cwd` is
therefore the session's start directory, not its current one: a session started outside the repository that then works in it
is not named. Two snapshots also cannot see a session that starts and ends between the two reads. Where the native-Windows
`ENOENT` fallback above applies, every read counts as not read, so each finding names the session list as not read at both
moments. This is untested on Windows.

## A running `claude -p` session's transcript shows its tool calls and its subagents' calls

`conduct status` prints each participant's Now line from its session's transcript (ADR 0318). It relies on four facts the
documentation does not state. A `-p` session writes `<config>/projects/<dir>/<id>.jsonl` while it runs. Each subagent writes
`<config>/projects/<dir>/<id>/subagents/agent-<agentId>.jsonl` beside a `.meta.json` carrying `agentType` and `finished`. A
`tool_use` block's `id` pairs with a later `tool_result` block's `tool_use_id` in the same file. A background `Agent` or `Bash`
call gets a prompt `tool_result` within seconds, and its work shows in the subagent's own file. The documentation states the
opposite of a stable format: "The entry format is internal to Claude Code and changes between versions"
([sessions](https://code.claude.com/docs/en/sessions.md), *Where transcripts are stored*, read 2026-12-09).

**Mitigation (implemented):** `lib/now-line.js` checks every field it reads, skips an entry or a subagent file it cannot read,
and prints `now: unknown (<reason>)` where no call can be named, so a changed format costs the Now line and no other status line.
It reads unfinished subagent files whatever their age, so a background call's prompt result does not hide an agent still working.

**Fix required at:** none.

Verified 2026-12-09, on Claude Code 2.1.327: `claude -p --session-id 9951bfae-f1f3-4c70-adbc-370a7b2190a8 --model haiku
--output-format json --permission-mode default --allowedTools "Bash(python3:*)"` ran a 25 s foreground Bash call. 14 s after the
start its transcript's last assistant entry held the `tool_use` `toolu_013mXNmi5yWeQZrfoMkHDY1g` (`Bash`) with no `tool_result`.
After the session printed `DONE`, a user entry held the `tool_result` with that `tool_use_id`. A transcript of an earlier
interactive session held `subagents/agent-a459982bda9cca642.jsonl` and its `.meta.json` with `agentType`
`superdev:final-reviewer`, `requestShape` `background`, and `finished` `true`. Its parent's `Agent` call
`toolu_01NonQzDhYhNJT5dKq5zNTH9` got the `tool_result` "Async agent launched successfully." 2 s after the call, and the
subagent's own file holds its later calls.

## The consent hook reads the operator's answer and typed command from hook input, and the transcript lags a UserPromptSubmit

`hooks/consent.js` hands a PostToolUse input of `AskUserQuestion` and a UserPromptSubmit input to `scope.js consent record`, which records a
typed `/superdev:ship` or a yes to the pending ship question only where the session's transcript shows it (ADR 0334). That relies on three
facts the hooks documentation leaves unstated: PostToolUse fires for `AskUserQuestion` with `tool_response.answers` mapping each question's
text to the answer, UserPromptSubmit carries a typed slash command's raw text as `prompt` in an interactive session and under `claude -p
--resume`, and the transcript holds the answer or the prompt when the hook runs.

**Mitigation (implemented):** the third fact fails for a prompt, so the hook starts `scope.js consent record --wait 30` detached and exits at
once. The verb looks again every 250 ms for up to 30 s until the transcript shows the prompt, and records nothing where it never does. The
operator's prompt never waits on it, and a transcript that never shows the input fails closed at the merge. A typed command appears in the
transcript as `<command-message>`, `<command-name>`, and `<command-args>` lines, which the verb matches against the prompt's command and
arguments. An answer appears as a `tool_result` entry whose `toolUseResult.answers` maps the question to the answer; the verb reads that
object. It reads a transcript only at `<config dir>/projects/<project slug>/<session id>.jsonl`, and matches a typed prompt only against the
newest user entry that is no `isMeta` entry: a skill's slash command is followed at once, with the same timestamp, by an `isMeta: true` user entry
holding the skill body. The slug is the working directory or an ancestor with every character outside `[A-Za-z0-9]` written as `-`. Claude Code
truncates a slug longer than 200 characters and appends a hash of the path, as the entry on the transcript's entry shapes below states. The
consent hook does not derive that shortened name, so a checkout at such a path records nothing and fails closed at the merge.

**Fix required at:** none in superdev. Claude Code writing the prompt to the transcript before it runs UserPromptSubmit hooks would end the wait.

Verified 2026-12-16, on Claude Code 2.1.341, in a scratch project whose settings logged every UserPromptSubmit input and the transcript's tail
(`claude -p --model haiku --settings <hooks> "/probe alpha beta"`, `/probe` a one-line project command):

- **UserPromptSubmit carries the raw prompt, observed.** The input held `hook_event_name` `UserPromptSubmit`, `session_id`,
  `transcript_path`, `cwd`, `prompt_id`, and `prompt` `/probe alpha beta`, with no `source` field. A second run with `--resume <session id>` and
  the prompt `/probe gamma` carried `prompt` `/probe gamma` and the same `session_id`. An interactive session was not observable from a
  headless context.
- **The transcript lags the prompt, observed.** On the first run the file at `transcript_path` did not exist when the hook ran. On the resumed
  run it existed, and its last entries were `queue-operation` records, with no user entry for `/probe gamma`. After each run the file held that
  prompt as `<command-message>probe</command-message>\n<command-name>/probe</command-name>\n<command-args>gamma</command-args>`.
- **UserPromptSubmit in an interactive session, unverified.** Both runs above were headless. That an interactive session passes the same raw
  `prompt` and writes the transcript the same way was not observed. An interactive session whose settings log every UserPromptSubmit input and
  the transcript's tail would verify it.
- **PostToolUse for `AskUserQuestion` with `tool_response.answers`, unverified, not observable here.** `AskUserQuestion` is absent in `claude -p` (above), and no
  interactive session was available. A transcript of an interactive session on Claude Code 2.1.345 holds, after an `AskUserQuestion` call, a user
  entry with a `tool_result` block whose `tool_use_id` is the call's id, `content` `Your questions have been answered: "<question>"="<answer>", ….`,
  and a top-level `toolUseResult.answers` object. Whether PostToolUse fires with `tool_response.answers`, and whether the entry is written before
  the hook runs, was not seen. `consent record --wait` covers a late entry, and an input without `tool_response.answers` records nothing. An
  interactive session whose settings log every PostToolUse input for the matcher `AskUserQuestion` would verify the claim; until then the
  yes-by-answer path records only if the claim holds, and fails closed at the merge if it does not.

## A step agent runs in the main session, reaches its workers, and takes the operator's answer through SendMessage

The main loop dispatches each chain step after implement as a step agent and relays its questions (ADR 0333,
`references/step-dispatch.md`). That relies on five claims the documentation leaves partly unstated: a nested subagent's
transcript lands where `lib/now-line.js` already reads, `CLAUDE_CODE_MAX_SUBAGENT_SPAWN_DEPTH` below 3 removes `Agent` from
the agent at the limit, `SendMessage` continues a subagent that has already returned, a subagent has no `AskUserQuestion`
the operator sees, and a foreground request is honored under `claude -p`. The desktop app runs a step dispatch in the
background whatever it asks for, and every report and reply reaches its parent at a later tool round.

**Mitigation (implemented):** a step agent never asks the operator. It ends on `step: question <line>`, and the main loop asks
and answers through `SendMessage`, or dispatches a fresh step agent with the question and the answer where that fails
(`references/step-dispatch.md`'s `## The relay`). A step agent with no `Agent` tool stops on a `Blocked:` line naming
`CLAUDE_CODE_MAX_SUBAGENT_SPAWN_DEPTH`. `lib/now-line.js` reads the one `subagents/` directory of the main session, so the
Now line names a running step agent and the workers beneath it with no new path. Each observation of the 2026-12-17 update
below has a shipped rule:

- **A background dispatch.** `references/step-dispatch.md`'s **The dispatch call** reads a background completion as the
  same return, and its **One act per return** reads the async-launch result as no return.
- **A report at a later tool round.** `references/delegation.md`'s **Waiting for a child** keeps a parent's turn open with
  foreground waits until the report arrives, and reads a launch stub or a `Resuming agent …` result as no report.
- **A reply that arrives several times.** **Waiting for a child** takes each reply once, and **One act per return** acts on
  one copy of a step agent's return and on no late return. `step-dispatch.md`'s **The reply** reads `Resuming agent …` as no
  reply and a stop with no reply as **A resume that fails**.
- **A wake once background work ends.** **Waiting for a child** ends a parent's turn only once its children and its own
  background commands have ended, so it hands back once.
- **A ship question answered after the asking agent ended.** `step-dispatch.md`'s `## The ship question` asks an attended
  ship question from document or submit-pr itself, maps a conducted one per **The conducted mapping**, and starts `superdev:ship-step` on the yes, and
  `agents/ship-step.md`'s **The re-read** covers that `chained` start, so a consent recorded up to 30 s after the yes reads
  `yes`.

**Fix required at:** none in superdev. The platform behaviour stands, and the rules above work within it.

Verified 2026-12-16, on Claude Code 2.1.341, under `claude -p --model haiku --allowedTools "Agent"` in a scratch project
whose `outer` agent (`tools: Agent, Read`) spawned an `inner` agent:

- **Nested transcripts, observed.** Both agents wrote `<config>/projects/<dir>/<session id>/subagents/agent-<agentId>.jsonl`
  beside a `.meta.json`, in the one directory of the main session, with no nested directory below the outer agent's file. The
  outer agent's meta read `spawnDepth` 1 with no `parentAgentId`, and the inner agent's read `spawnDepth` 2 and
  `parentAgentId` naming the outer agent's id. Both read `finished` `true` after the run.
- **Depth variable, observed.** `CLAUDE_CODE_MAX_SUBAGENT_SPAWN_DEPTH=1` ran the same probe: the outer agent reported
  `No such tool available: Agent` and the run's `subagent_stats` read `spawned` 1, so a subagent at the limit lacks the `Agent`
  tool and no spawn is refused at call time. The variable's default of 3 and its stated cap were not re-measured.
- **`SendMessage` resume, observed headless.** A `SendMessage` to an `inner` agent that had returned `hi` delivered the message
  into that agent's own transcript as a user entry (`The coordinator sent a message while you were working: now say bye`),
  and the same agent id answered `bye`. The 2026-12-17 update below observes a resume in an interactive session.
- **`AskUserQuestion` in a subagent, unverified.** Every subagent of the probes carried `requestNonInteractive` `true`, and an
  agent whose `tools:` listed `AskUserQuestion` reported the tool unavailable. `AskUserQuestion` is absent in `claude -p`
  (above), so the probe shows nothing about an interactive session. An interactive session whose subagent lists
  `AskUserQuestion` and calls it would verify whether the operator sees it. Until then superdev relays every question.
- **Background tool filter, unverified.** The main session's `Agent` calls that set no `run_in_background` value ran with
  `requestShape` `background` in the `SendMessage` probe (`subagent_stats.started_in_background` 2), an `Agent` call that
  asked for the foreground ran `foreground`, and a nested call from a subagent that set none ran `foreground`. Which tools
  Claude Code withholds from a background subagent was not enumerated. An interactive session that lists a background
  subagent's tools would verify it. A step dispatch asks for the foreground, which `claude -p` honors. The 2026-12-17 update
  below shows the desktop app running it in the background anyway.

Verified 2026-12-17, on Claude Code 2.1.341, in the desktop app's Code tab, during a chain run:

- **Background dispatch, observed.** A main-session `Agent` call with `run_in_background` `false` returned "Async agent
  launched successfully" for each step dispatch. The step agent's report arrived later, as a background completion.
- **Nested report, observed.** A nested `Agent` call from a subagent returned a stub, and the child's report arrived as a
  separate hand-back message at the parent's next tool round.
- **Interactive resume, observed.** A `SendMessage` to a finished child returned at once with `Resuming agent …`. The reply
  arrived at the next tool round three times: as the child's own message, as a hand-back, and as a task notification.
- **Wake after background work, observed.** A task notification fires when an agent stops with no live background children
  of its own. A subagent that ended its turn while background `sleep` timers ran was woken that way to a second hand-back,
  which was refused.

## The desktop app's worktree guard refuses edits under the main working tree

A Claude desktop session isolated in its own git worktree carries a worktree guard: an in-process PreToolUse hook of
the app on `Edit`, `Write`, `MultiEdit`, and `NotebookEdit`. It refuses each such call on a path in the base checkout
outside the session's own worktree. It refuses the same calls for the session's subagents. It treats a plain file and
a nested git worktree under the base checkout alike, so a run root, a scopetree, a slicetree, a fix worktree, and
knowledge-base staging under the main working tree are all refused. Bash and `gh` calls pass it. A superdev command
run from such a session fails late, at its first edit, after it may already have claimed an anchor or cut a worktree
(triage record #1045).

**Mitigation (implemented):** the **Write probe** (ADR 0342, `references/write-probe.md`). Each command that edits
under the main working tree makes one `Write` of a probe file under `<main>/.superdev/` at its start, before any
write to the slice store and any other write there except the pre-run lock and the after-step baseline. A refused
probe stops the command, or drops a branch that writes, and names a session on the main working tree as where to run
it.

**Fix required at:** none in superdev. The guard is the desktop app's isolation, and the probe works within it.

Verified 2026-12-19, on desktop app 19.39161.4 with its bundled Claude Code 2.1.353: the guard's hook reads in the app
bundle's `app.asar`, matcher `Edit|Write|MultiEdit|NotebookEdit`, and classifies a refused path as `base_checkout` or
`sibling_worktree`. Triage record #1045 records the observed refusal of an inline fix's implementer.

## The transcript's entry shapes are undocumented, and a quoted consent rests on them

Claude Code documents no format for its session transcripts (`<config dir>/projects/<project>/<session id>.jsonl`). `scope.js consent
quote` proves an approval from these shapes (ADR 0345):

- **A typed message** is an entry of `type` `user` with `origin.kind` `human`. Its content is a string or a list of text blocks. Claude
  Code can put a `<system-reminder>` block before the operator's text.
- **A typed slash command** is the same entry, rendered as `<command-message>`, `<command-name>`, and `<command-args>` elements. The
  last one can be absent.
- **A message typed while a turn runs** is an entry of `type` `attachment` whose `attachment` has `type` `queued_command`,
  `commandMode` `prompt`, and `origin.kind` `human`. It does not appear again as a `user` entry. A message from another agent has the same
  `type` with another origin and `isMeta` `true`, and a task notification has `commandMode` `task-notification`.
- **A question card's answer** is a `user` entry with a `tool_result` block and `toolUseResult.answers` beside `toolUseResult.questions`.
  It has no `origin`. A multi-select answer is an array or a string.
- **A compaction summary** is a `user` entry with `isCompactSummary` and no `origin`.
- **A forked session** copies entries with their `uuid` and `timestamp`.
- **The start directory** is the project directory's name. It is the path with every character outside `[A-Za-z0-9]` written as
  `-`. Claude Code truncates a name longer than 200 characters and appends a hash of the path. Entries of `type` `user`, `assistant`,
  `attachment`, and `system` carry the session's working directory as `cwd`. That value changes as the session moves, so the first `cwd`
  need not name the project.
- **A project name the operator chose** replaces the derived one. Claude Code takes it from `CLAUDE_CODE_PROJECT_DIR_NAME`, set together
  with `CLAUDE_CONFIG_DIR` ([sessions docs](https://code.claude.com/docs/en/sessions.md)).

**Mitigation (implemented):** the verb accepts these shapes alone, and records nothing for any other entry. A changed shape then
refuses the quote, and the operator approves through `/superdev:ship` or the ship question. The verb treats a message as used where its
id or its time is listed, so a fork's copy gives no second consent. It looks for the transcript under the projects of the main working
tree, its ancestors, and its worktrees. Else it takes a transcript only where an entry's `cwd` names its project and lies in this
repository. It refuses the quote where it cannot place the transcript that way. Examples are a start directory that is gone, a
truncated project name, and a chosen one.

**Limit:** the consent hook takes a transcript only where its project name derives from the session's `cwd` or an ancestor of it. Under
a chosen or truncated name it therefore records no typed `/superdev:ship` and no ship-question yes. `consent quote` refuses too, so
`scope.js merge` finds none of these consents for such a session.

**Fix required at:** Claude Code, a documented transcript format or a way to ask what the operator typed.

Verified 2026-12-23, on transcripts Claude Code 2.1.295 to 2.1.353 wrote: a structural read of this maintainer's local transcripts
found each shape above. `tests/scope-consent-quote.test.js` builds its fixtures from them.

Verified 2026-12-23, on transcripts Claude Code 2.1.295 to 2.1.355 wrote: a read covered field names and project names alone, over
905 local transcripts. It found `cwd` on every `user`, `assistant`, `attachment`, and `system` entry. Every file held a `cwd` that names
the file's project directory. In 7 files the first `cwd` named another directory. No path long enough to be truncated was observed.

Verified 2026-12-23, on the sessions docs page: it states the 200-character truncation and `CLAUDE_CODE_PROJECT_DIR_NAME`, which
needs Claude Code 2.1.234 or later. Neither was exercised here.
