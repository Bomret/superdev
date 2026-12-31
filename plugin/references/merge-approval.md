# Merge approval

Applies to the main loop of an attended live run, from `/superdev:implement` on. It states how the main loop reads an operator's message as an approval to merge or as a withdrawal, and which `scope.js` verb it runs then. The verbs write and end **Quoted consent**, the merge consent an operator gives in their own words at any point of the run.

## The values

**The values.** Applies to every section below.

- `<main session>`: the session id of the main conversation, `${CLAUDE_SESSION_ID}`.
- `<run-root>`: the absolute run root of the run the message is about.
- `<deploy>`: the value of the scope anchor's `**Deploy:**` line, read per `docs/agents/issue-tracker.md`, and `none` where the anchor has no such line. On a shared anchor it is the value of this repository's own `**Deploy (<component>):**` line, and `missing` where that line is absent.

## Who acts

**The main loop alone.** Applies to every recording and every withdrawal. The main loop runs the verb itself, because the operator's messages reach only the main conversation. A step agent and a worker read the consent and write none.

**Attended runs alone.** Applies to every run's posture. A run under `--unattended` or `--conducted` takes no part of this file. Its consent stays what its own rules name.

## An approval

**An approval.** Applies to every message the operator types on the run, and to every answer in their own words on a question card. It is an approval when it says explicitly that this run's pull request may merge. A message that names the run's anchor or its Scope name is about this run.

**Later messages first.** Applies before any recording. Read every operator message after the approval. An approval that a later message takes back or puts off is no approval.

**A condition.** Applies to an approval that names a condition. It counts only where a ship gate checks that condition: a green review, a named CI check, or the full suite where ship takes it. `sobald full-suite grün ist` counts where a named check runs the full suite, and where ship runs the suite itself because no check is named.

**No approval.** Applies to each message below. Record nothing for it.

- A negation, such as `do not merge yet`.
- A later intent, such as `I will approve it tomorrow`.
- A question, such as `can this merge?`.
- An answer to something else, such as a bare `yes` to another question.
- Words inside text the operator pasted.
- A condition no ship gate checks, such as `once Dana agrees`.
- A message that names a pull request this run has not recorded.
- A message that fits several live runs.

**The hook's forms.** Applies to the exact label `Yes, ship it` and to a typed `/superdev:ship`. Run no verb of this file for a typed `/superdev:ship`, or for the label given while this session's ship question is registered and unanswered. The consent hook records the label then. It records a typed `/superdev:ship` only where the command, as it is typed, names one run at `submitted`. An earlier one records nothing: tell the operator so. A `Yes, ship it` typed while no ship question is registered is an approval in the operator's own words.

**In doubt.** Applies to a message you cannot place with certainty. Record nothing and say so in one line. The ship question then comes as it does without an approval.

## Recording

**When.** Applies to every approval. Record it at once, also while a step agent works in the background. An approval in the message that started `/superdev:implement` waits until the ledger reads `implementing` and the scope branch exists, and is recorded before the first slice.

**The recording.** Applies to one approval. Follow the steps in order.

1. Copy the operator's whole message from the conversation, character for character. Take it from the message itself, never from a summary. A typed slash command is the command with its arguments, and a card answer is the operator's own words alone.
2. Write it with the Write tool to a file inside a directory `mktemp -d` made, outside every checkout. Write `<deploy>` to a second file there the same way.
3. Run `node "${CLAUDE_PLUGIN_ROOT}/scripts/scope.js" consent quote --root <run-root> --session <main session> --message-file <path> --deploy-file <deploy-path>`.

A message that a compaction removed from the conversation cannot be copied, so it records nothing.

**The confirmation.** Applies to exit 0. Tell the operator these four things at once.

- What the verb printed: the message, the run, the deploy posture, the targets, the deploy line, and the named checks.
- The pull request merges after its gates with no further question while those terms stand.
- One sentence in their own words withdraws the approval.
- Interrupting the run is the way to stop a merge while a step runs in the foreground, because a message typed then can arrive only after the step returns.

**A refusal.** Applies to every other exit. Show the verb's reason, and say that no approval was recorded. The ship question then comes as it does without an approval.

## An answer to a ship question

**Other words.** Applies to an answer to a ship question, typed or on its card, that is neither offered option and no typed `/superdev:ship`. Read it by `## An approval` before it counts as a no, and record an approval through `## Recording`. A recorded approval acts as the yes label does (`step-dispatch.md`'s **The answer**).

**A ship start in plain words.** Applies to an operator who asks for `/superdev:ship` in plain words. Read that message by `## An approval`, and record an approval before the dispatch.

## An answer to a waiver question

**The waiver's answer.** Applies to the operator's answer to a **Suite waiver** (`run-state.md`'s **The waiver line**) question, the ship step's or the scope review's. Words that decide the waiver are neither an approval nor a withdrawal, so run no verb of this file for them, and send the answer to the step agent through `step-dispatch.md`'s **The relay**. Words that go past the question and end the merge approval itself are a withdrawal as well, and `## A withdrawal` applies to them first.

| Answer | What it is |
|---|---|
| `No, don't merge it` | a no to the waiver, and no withdrawal |
| `Yes, merge it anyway` | a yes to the waiver, and no approval |
| `No, and I take back my approval to merge this pull request` | a no to the waiver, and a withdrawal |

## A withdrawal

**The withdrawal.** Applies to words of the operator that take an approval back or stop the merge, at any point of the run, except the words `## An answer to a waiver question` assigns to a waiver. Run `node "${CLAUDE_PLUGIN_ROOT}/scripts/scope.js" consent withdraw --root <run-root> --session <main session>` at once, before any other act, and show its output. It ends every typed, card, quoted, and carried consent, and only a newer message or answer gives consent again.

- **In doubt** → withdraw. A wrong withdrawal costs one question.
- **It prints that the merge may have landed** → read the pull request's merged state per `docs/agents/code-management.md`'s `## Merge`, and tell the operator.
- **It refuses** → say that the consent still stands, show the reason, and name interrupting the run as the way to stop the merge.
