# 0334: The merge is the one enforced act, and no hook reads command text

**Status:** Accepted

**Amended by:** [ADR 0345](0345-a-merge-approval-in-the-operators-own-words-is-recorded-with-transcript-proof.md),
which lets the main loop hand over an approval the transcript proves the operator typed.

**Amended by:** [ADR 0341](0341-the-step-agent-registers-its-ship-question.md), which has the step agent register the
ship question and counts a typed yes label on an attended run too.

**Supersedes:** [ADR 0148](0148-a-dispatched-implementers-file-tool-writes-are-fenced-at-pretooluse.md),
[ADR 0227](0227-guardrails-read-no-shell-words.md), [ADR 0300](0300-merge-guard-passes-a-whole-command-progress-log-append.md),
and [ADR 0312](0312-a-raw-text-guard-routes-test-runs-in-a-run-tree-through-scope-js.md).

**Amends:** [ADR 0307](0307-dispatched-agents-may-spawn-children-under-a-spawn-guard.md), whose decision 2, the spawn
guard, is removed. Its decisions 1, 3, and 4 stand. [ADR 0316](0316-the-conductor-steers-a-running-session-through-a-file-its-hooks-read.md),
whose stop lets the controller's Bash calls pass unread.

## Context

merge-guard, test-guard, spawn-guard, and tree-guard each try to force agents down one path. On the maintainer's Mac
from 2026-12-01, merge-guard denied 30 subagent calls and none was an integration attempt. test-guard denied 81, about
half of them greps and heredocs that only named a runner. On a second machine, merge-guard denied 21 calls, of which 15
only named a merge word, such as a commit message; the 6 others put a git verb in command position, such as a `git
pull` in a main checkout, and were not checked by hand. test-guard's denials there were about 80% false positives. Three rounds of shell reading (ADR 0135, ADR 0227, ADR 0300)
never settled. merge-guard would also deny a step agent's push and merge (ADR 0333). ADR 0328 already moved the run
trace to what `scope.js` observes.

## Decision

1. **The merge is prevented, the rest is observed.** The merge into the default branch happens only through
   `scope.js merge`. In the same call it checks a recorded consent: a typed `/superdev:ship`, a recorded yes to the ship
   question, carried consent, or afk consent. Without one it refuses and merges nothing. It then runs the pinned-merge
   script the code-host document's `## Merge` section carries, as `ci --wait` runs its read script (ADR 0280), so the
   adopter's merge strategy stays in the adopter's document.
2. **The platform writes the consent record.** A hook on PostToolUse of `AskUserQuestion` and on UserPromptSubmit hands
   the operator's answer or typed command, as Claude Code passes it, to a `scope.js` verb that writes the record under
   the run lock. The hook writes nothing itself and fails open.
3. **An after-step check replaces the fences.** `scope.js` takes a baseline before every superdev agent dispatch the
   main loop makes and compares after it. It reports a change to the main checkout's HEAD or status, its git configuration
   and hooks, its refs, or its worktree list outside every live run's own, and the chain continues. The run's own scope-branch moves stay with
   ship's covered-tip gate (ADR 0299).
4. **No command text.** merge-guard, test-guard, spawn-guard, and tree-guard are removed, and no hook or verb under
   `plugin/` reads a Bash command's text to decide anything. A conductor's stop denies every subagent call and the main
   loop's agent, message, and file-write tools. The main loop's Bash passes, and its stop text names the calls that
   close the step.

## Considered options

- **Keep merge-guard, test-guard, and spawn-guard in any form.** Rejected: most of merge-guard's denials held no integration
  attempt (all 30 on one machine, 15 of 21 on another), half to four fifths of test-guard's were false positives, both rest on reading shell text, and spawn-guard prescribes
  how agents delegate.
- **Merge calls in JavaScript for each host.** Lost: shipped code would name host CLIs and ignore an adopter's merge
  line.
- **A consent record the main loop writes through a verb.** Lost: the merge verb would check a record the model wrote.
- **The after-step check also judging the run's own scope branch.** Lost: ship's covered-tip gate already judges that
  branch before anything merges, and every step after implement moves it legitimately.
- **Stop the chain on a finding.** Lost: the operator's own edit in the main checkout would stop an unattended run.

## Consequences

- A misdirected write shows after the step that made it, in a `**Degraded:**` bullet the pull request carries, instead
  of being denied.
- The consent hook depends on PostToolUse carrying the `AskUserQuestion` answers, which the hooks docs leave unstated
  (`docs/known-issues.md`).
- The consent verb accepts a record only when the session's transcript, written by Claude Code, shows the answer or the
  typed command it records. An agent that edits that transcript to forge one is outside what superdev guards.
- An agent that calls the host's merge directly, outside `scope.js merge`, is not stopped. The after-step check sees no
  local ref move for a host-side merge. Branch protection on the code host is the backstop setup may recommend.
- A code-management document without the merge script cannot merge through superdev until setup's re-run adds it as a
  seed gap (ADR 0107) and that change reaches the remote's base branch, because the verb reads the script only there. The
  first ship after an upgrade therefore refuses, the operator merges setup's change by hand, and a typed ship runs again.
