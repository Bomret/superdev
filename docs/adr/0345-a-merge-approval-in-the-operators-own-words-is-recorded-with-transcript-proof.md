# 0345: A merge approval in the operator's own words is recorded with transcript proof

**Status:** Accepted

**Amends:** [ADR 0334](0334-the-merge-is-the-one-enforced-act-and-no-hook-reads-command-text.md), whose rejected option
of a consent record the main loop writes through a verb now holds for one kind, with proof.
[ADR 0338](0338-a-question-goes-on-the-card-only-when-it-fits-a-click.md) and
[ADR 0341](0341-the-step-agent-registers-its-ship-question.md), whose fixed yes label stays and is one of several
typed forms that open the merge. [ADR 0268](0268-the-repair-loop-after-a-ship-refusal-chains-to-ship.md), whose repair
loop also starts ship on quoted consent.

**Amended by:** [ADR 0353](0353-a-run-hands-over-through-its-anchor-and-its-branch.md), which keeps the run trace in the
local run root. The push that decision 6 gives as its reason does not happen, and the record still holds no operator text.

## Context

On 2026-12-23 an operator typed "Yes, ship PR #1081 sobald full-suite grün ist" into an attended run. superdev recorded
nothing, because a typed reply counted only when it equaled `Yes, ship it` or was a typed `/superdev:ship`. A consent
given before the submit step was withdrawn at that step. The operator could not approve a merge ahead of time, and the
run waited for a second yes.

ADR 0334 rejected a record the main loop writes because the merge verb would check a claim of the model. Claude Code
writes the session transcript, so a verb can check there that the operator typed the words.

## Decision

1. **The main loop quotes, the verb proves.** The main loop reads a message as an explicit approval to merge and hands
   `scope.js` the whole message. `scope.js` records a **Quoted consent** only where the operator's own text equals it. That
   text is a message typed in the named session, or an own-words answer on a question card. The whole message is compared, so
   no approval can be cut out of a refusal.
2. **It stands from any point of an attended run.** Quoted consent outlives the submit step. The other kinds keep their
   cutoff there.
3. **One message, one consent.** A message counts once, for one run, and only when it is newer than the last event that
   withdrew consent. A yes the consent hook records counts as that once. Its entry is listed as used. Where the entry
   cannot be listed, the yes is not recorded and ship asks. The hook can run before the new prompt is in the transcript.
   A used entry therefore proves no new yes, and the record waits for an unused one.
4. **It covers the terms standing when it was given.** The record holds the deploy posture, the deploy targets, the
   anchor's deploy line, and the named CI checks. Ship asks once more only where one of them differs, or where an
   unresolved entry stands.
5. **A withdrawal needs no proof.** The main loop withdraws consent on the operator's words. It ends every typed, card,
   quoted, and carried consent of the run, in every ship state. Afk consent stays standing, and the verb says so. The verb
   refuses a run a conductor holds. A wrong withdrawal costs one question. A missed one would merge.
6. **The record holds no operator text.** The run trace is pushed to the remote as run state. The record names the
   transcript entry by its id and time. It holds no hash, because a hash of a short message can be guessed.

## Considered options

- **A record on the main loop's word alone.** Rejected in ADR 0334, and still rejected: a model could approve its own
  merge.

## Consequences

- The proof covers the words, never their meaning. The main loop judges that a message approves the merge. The
  confirmation shows the operator the message and its terms at once, and a wrong reading is withdrawn in one sentence.
- Claude Code calls the transcript's entry format internal and says it changes between versions
  ([sessions docs](https://code.claude.com/docs/en/sessions.md), checked 2026-12-23). An entry the verb cannot read
  records nothing, and the ship question is asked.
- A withdrawal the operator types while a step runs in the foreground can reach the main loop only after that step
  returns. Interrupting the run stops the merge in that case.
- A plugin version without this decision ignores a withdrawal record, so a downgrade during a live run can revive an
  earlier typed or card yes.
