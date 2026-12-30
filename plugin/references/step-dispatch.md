# Step dispatch

Applies to the main loop of every chain command that runs as a **Step agent** (CONTEXT.md): `/superdev:review` in scope mode, `/superdev:document`, `/superdev:submit-pr`, `/superdev:ship`, `/superdev:verify-ship`, and `/superdev:wrap-up` (ADR 0333). The command's skill is a thin entry that reads this file, dispatches `superdev:<step>-step`, and acts on its **Step marker**. The agent's own body states its step. A step agent reads no part of this file.

- `<step>`: the chain step's name, such as `review`, as the agent's `name:` writes it with `-step` after it.
- `<main session>`: the session id of the main conversation, `${CLAUDE_SESSION_ID}`.
- **Posture**: attended, `--unattended`, or `--conducted`, as `scope-mode.md`'s `## Unattended` and `## Conducted` state.

## The dispatch

**The dispatch call.** Applies to every start of a step, whether the operator typed it or a predecessor's marker named it. Call the `Agent` tool with `subagent_type` `superdev:<step>-step` and `run_in_background` set to `false`, because a main-session call that sets none can run in the background (`docs/known-issues.md`). Wait for the return before any other act but **The operator's words during a wait**. A result that arrives as a background completion is the same return: read it through **The marker** once it arrives.

**The size of a dispatch.** Applies before every dispatch call, the fresh one after **A resume that fails** included. Read `${CLAUDE_PLUGIN_ROOT}/references/dispatch-sizing.md` once per session, and again after a compaction or a resume, and size the step agent by it.

**The operator's words during a wait.** Applies to every wait of this file, while a step agent runs. An operator's message that approves or withdraws the merge is read by `merge-approval.md` at once, and its recording or withdrawal is the one other act a wait allows. Send the step agent nothing about it, because the merge verb reads the consent itself.

**The dispatch prompt.** Applies to every dispatch call. The prompt carries these fields, each on a line of its own, because the step agent starts in the main conversation's directory with no memory of it.

- `main session:` `<main session>`.
- `run root:` the absolute run-root path, and `scopetree:` the absolute scopetree path.
- `pull request:` the number, where the ledger records one, and `none` otherwise.
- `arguments:` the step's arguments with the posture tokens taken out, and `posture:` `attended`, `--unattended`, or `--conducted`.
- `start:` `chained` where a predecessor started this step (**A next**, implement's exit dispatch, a yes or a recorded approval to a ship question, or a clean review or document pass), `typed` for an operator's typed start, and `asked` for an operator's start asked in plain words or begun by another session's brief, which only `ship-step` acts on. A step reads from this field alone whether the chain started it. The text of a brief goes into no field.
- `open: draft`, on the dispatch **The early draft** makes and on no other.
- A resumed question carries `question:` and `answer:` per **The relay**.

**A start with no run.** Applies to an ad-hoc start of a step that also runs off a live run. Write `none` in `run root:` and `scopetree:`, and take no after-step pair, because the pair needs a run root.

**Another machine's progress.** Applies to every start of a step on a live run, before its dispatch prompt is filled and its baseline is taken. Take `run-state.md`'s `## Following a run another machine moved on`. Fill the prompt from the run as that section leaves it. A resumed dispatch is no start.

**An unfinished plan revision.** Applies to every start of a step on a live run, right after **Another machine's progress**: review, document, submit-pr, and ship alike. Take `scope-mode.md`'s **A standing revision**, whose stop makes no dispatch.

**The early draft.** Applies to a run at stage `merged` whose `pr` field reads `absent`, where the `## CI` section of `docs/agents/verification.md` at the scope branch's tip names a check (`test-selection.md`'s `## CI`). Two callers make it: run handoff before it starts the review, and `/superdev:review` before it dispatches a review the operator started (ADR 0360, INV-0285). Dispatch `superdev:submit-pr-step` with `open: draft`, the scope as `arguments:`, and the posture, wrapped in an after-step pair with the id `submit-pr-draft`.

- **`step: draft open`** → go on to the review.
- **`step: draft none <reason>`** → say once in the report that the run has no pull request yet, with the reason, and go on to the review.
- **A failed or denied dispatch, or any other marker but `step: stopped`** → the same, the reason naming how the dispatch ended. It is no **A failed return**, it blocks nothing, and it records no denial.
- **`step: stopped`** → **A stop**.
- **Every other run** → make no dispatch: one past the review, one with a recorded pull request, and one whose repository names no check.

**The after-step pair.** Applies to every dispatch call on a live run. Run `scope.js check baseline` before the call and `scope.js check after` once the agent has returned, with `--session <main session>` and the dispatch id `<step>-step`, per `scope-findings.md`'s `## The after-step check`. A resumed dispatch takes a pair of its own with the id `<step>-step-<n>`, `<n>` counting the resumes.

## The marker

**The marker.** Applies to every return of a step agent. Read the agent's last non-empty line, which is one of these lines and the only line the main loop acts on.

- `step: next <step> <args>`: the chain goes on with `<step>`.
- `step: question <line>`: the step needs an answer from the operator.
- `step: ship-question <line>`: the step needs the operator's yes to a merge.
- `step: stopped`: a stop in force ended the step, and the main loop closes it per **A stop**.
- `step: done <stage>`: the chain ends here at `<stage>`.
- `step: draft open` and `step: draft none <reason>`: **The early draft** alone reads them.

**One act per return.** Applies to every result the main loop receives from a step agent. Act on each return once, through **The marker**. Each result below counts as its bullet states.

- **A launch result is no return.** The `Agent` call's async-launch result is no return and no **A failed return**. Wait for the completion **The dispatch call** calls the same return, and start no second dispatch of the step meanwhile.
- **A copy or a late return changes nothing.** A further copy of one return (a hand-back or a task notification), and a return that arrives after the main loop acted on that agent's terminal return, are printed in no part and acted on in no part, whatever their marker kind. A terminal return is a `next`, `done`, or `stopped` marker, a `ship-question` the main loop answers itself (**The answer**), or **A failed return**.
- **One message.** The main loop sends a step agent a message only through **The relay**.

**The step's handover.** Applies to every return of `review-step` and `document-step` on a live run, after the after-step check and before the main loop acts on the marker. Take the bullet that fits, per `scope-branch.md`'s `## The handover`.

- **An attended `step: question`** → make a plain handover and publish nothing, because the step goes on.
- **A return that section's **No handover** names**, `## A stop`'s included → make none and publish nothing.
- **A return on a refused write probe** (`write-probe.md`'s **The stop**), in every posture → make the final handover alone: no commit of unfinished work and no publish, because the step changed nothing. The handover runs through Bash, which the refused `Write` says nothing about. Where the run root itself takes no write, the verb still pushes the scope branch and the integration branch, and it prints `push-failed` for an open slice branch that needs a push, because it pushes none before it records the tip. Report that as **The report of a handover** states.
- **Every other return**, an attended or conducted failed return and a conducted question included → make the final handover, after the commits `scope-branch.md`'s `## Unfinished work at a stop` states where the step ended before it was done. Then publish the run state per `run-state.md`'s `## Publishing run state`, whatever the step wrote. **The report of a handover** stands above the step's Next block.
- **An `--unattended` failed return** → block first. `scope-mode.md`'s **Blocking** step 4 is then that return's final handover and publish.

**The text above the marker.** Applies to every return. The agent's text above its marker is the step's report: print it unchanged, and print the Next block it carries at the end of the chain. A `next` whose `<step>` is not the step's default successor carries a reason line directly above the marker, which the main loop prints before it dispatches.

**A next.** Applies to a `step: next` line whose `<step>` is a chain step. Dispatch `superdev:<step>-step` through **The dispatch** with `start:` `chained`, the marker's `<args>`, a posture token among them taken out, and the posture it was running in, and start no other command. A `<step>` that names no chain step is **A failed return**. The named step's own stage gate decides whether it runs, and the merge verb decides every merge, so a marker merges nothing.

**A failed return.** Applies, after **A stop** has judged a conducted return, to a return whose last non-empty line is no marker above or is malformed, to a `next` naming an unknown step, and to a dispatch that failed, errored, or ended on its turn limit. The chain goes on from none of these.

- **Attended**: print the Next block naming that step's command, with one line saying how the step ended.
- **`--unattended`**: block, per `scope-mode.md`'s `## Unattended`.
- **`--conducted`**: print `conducted: question <line>` naming the failure as the session's last line.

**No `Agent` tool.** Applies to a step agent that dispatches workers, when its own tool list lacks `Agent` at run time. It ends on a blocked stop that names `CLAUDE_CODE_MAX_SUBAGENT_SPAWN_DEPTH`, which the operator raises to 3 or more (ADR 0333). The main loop acts on that return's marker like any other.

## The relay

**The relay.** Applies to a `step: question` line, and to `ship-step`'s own `step: ship-question` line. The question's options sit above the marker. Attended, ask that question with those options in the form `question-form.md` gives, judged from the marker's question and those option lines. Send the operator's answer, the picked label or the operator's own words, to the same agent through `SendMessage`, the agent id being the one the dispatch call returned.

- **The reply**: the agent's reply to that `SendMessage` is its next return, and it arrives at a later turn. The `SendMessage` result `Resuming agent …` is no reply and no failed resume. Wait for the reply before any other act but **The operator's words during a wait**, read its last line through **The marker**, and wrap it in an after-step pair of its own.
- **`--unattended`**: the step takes no operator question, so a marker of this kind is **A failed return**.
- **`--conducted`**: print `conducted: question <line>` per **The conducted mapping**. The step agent ran the relayed stop's closer (`scope.js step block` where it set the step, `scope-mode.md`'s **The relayed stop** step 1) before it ended the question, so the main loop runs none.

**A resume that fails.** Applies to a `SendMessage` that fails or reaches no agent, and to a resumed agent's stop notice that arrives with no reply. Dispatch a fresh step agent through **The dispatch** with `question:` and `answer:` added. It resumes from the run root, and from the `question:` and `answer:` alone where the dispatch has none (`none` in `run root:`), and redoes no finished work.

**Waits.** Applies to every step agent. No step agent ends waiting: a wait on a sibling repository's blocker or on a gate is `/superdev:implement`'s, which stays in the main loop, so the main loop prints `conducted: waiting` for implement alone.

## The ship question

**Asking the ship question.** Applies to every `step: ship-question` line, from any step: submit-pr, document at `submitted`, a conducted review at `submitted`, and ship's own question on an `asked` start or a conducted start. The step agent registered the question before it wrote the marker (`document-procedure.md`'s **The ship-question registration**), so the main loop asks it and registers nothing. The hook records a consent only from an answer to the registered question (ADR 0334, ADR 0341).

- **Attended, either source**: ask the marker's question line, character for character, as the question. Its form follows `question-form.md`'s **A registered question**.
- **On a card**: the yes option's label is `Yes, ship it`, first, and the no option second.
- **In prose**: name `Yes, ship it` as the reply to type. A typed `/superdev:ship <slug>` stays a typed start: the ship skill dispatches `superdev:ship-step` with `start:` `typed`, and the typed-ship consent the hook records is the consent.
- **Attended, from `ship-step`**: ask the question through **The relay**.
- **Attended, from any other step**: ask the question, and send the answer to no agent. **The answer** acts on it.
- **`--unattended`**: the step takes no ship question, so a marker of this kind is **A failed return**.
- **`--conducted`**: print `conducted: ship-question <line>`, and start no ship.

**The answer.** Applies to the operator's answer to a registered ship question. The consent hook records the card's `Yes, ship it`, `Yes, ship it` typed in this session, and a typed `/superdev:ship <slug>`. Attended, read an answer in other words by `merge-approval.md`'s `## An answer to a ship question` first: an approval it recorded is **A recorded approval** below. `scope.js merge` reads the record (ADR 0334, ADR 0341, ADR 0345).

- **The card's yes or a typed `Yes, ship it`, to `ship-step`'s own marker**, attended (its question on an `asked` start) → **The relay** sends it to that agent, which reads the consent and merges.
- **The card's yes or a typed `Yes, ship it`, from any other step** → dispatch `superdev:ship-step` through **The dispatch** with the scope as `arguments:`, `start:` `chained`, and the posture the question was asked in.
- **A recorded approval** → the act of the card's yes above for the marker's source, the answer sent to `ship-step` being the operator's own words.
- **A conducted resume** → a prompt equal to the registered yes option, surrounding whitespace trimmed from both ends, is the relayed exact yes, and starts `superdev:ship-step` in the `--conducted` posture with `start:` `chained`. Any other prompt starts nothing and prints `conducted: completed <stage>`, the stage the ledger reads.
- **A typed `/superdev:ship <slug>`**, to a question in prose → a typed start of its own (**In prose** above). Send a waiting `ship-step` nothing, so exactly one ship step merges.
- **Any other answer, to `ship-step`'s own question** → **The relay** sends it to that agent, which re-reads the consent, finds none, and names the command.
- **Any other answer, from any other step** → start nothing. Say that no consent was recorded, and name `Yes, ship it` once as a reply that ships.

## A stop

**A stop.** Applies to a `--conducted` run, at every return of a step agent. A stop is in force when the agent returns `step: stopped`, when the steering file `$SUPERDEV_STEER_FILE` holds a line ending ` stop` (read it with a Bash call, which a stop lets pass), or when the main loop's own `Agent` or `SendMessage` call is denied with the operator's stop reason. A stop denies every call of the step agent and its workers, so the agent closes nothing and its return carries no marker or a `step: stopped` over an unclosed step.

- The main loop closes the step as `scope-mode.md`'s `## Conducted` **A stop** states, and prints `conducted: stopped` as the session's last line.
- It acts on no other marker of that return and dispatches nothing further.
- A stop outranks **A failed return**, so a stopped session never prints `conducted: question`.

## The conducted mapping

**The mapping.** Applies to a `--conducted` run. Map the marker onto the conductor's last line byte for byte, so `scope.js conduct classify` reads every session as it did before (`conduct-record.js`'s `markerVerdict` is unchanged).

- `step: question <line>` → `conducted: question <line>`.
- `step: ship-question <line>` → `conducted: ship-question <line>`.
- `step: stopped` → `conducted: stopped`.
- The chain's last `step: done <stage>` → `conducted: completed <stage>`. A `next` is no last line, so it prints no conducted line.

**The resume prompts.** Applies to a conducted session resumed with `conducted: continue` or `conducted: resync`. Pass the prompt to the step the run is open on as an instruction, in the dispatch prompt's `arguments:` field, and never as an `answer:`. Any other prompt is the operator's answer, taken verbatim as `answer:`.

## The run lock and the session

**The session id.** Applies to every step record and every run-lock write. The step agent writes them with `<main session>`, never with its own agent id, so the lock names the operator's session while the step runs (`scope-mode.md`'s `## The run lock`). A conducted run's lock reads `conducted <main session>`.
