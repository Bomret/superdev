---
name: wrap-up
description: Start only when the operator typed it, asked for it, or ship's wrap-up route or verify-ship's settled exit started it, an afk ship or verify-ship passing `--unattended`: wrap up a shipped superdev scope — check the pull request is merged, every Definition-of-Done line is settled, and every deploy target is deployed, then close the scope anchor and its slice records and take the run down. Run it after `/superdev:ship` and, where criteria stayed open, `/superdev:verify-ship`.
argument-hint: "[<anchor reference> | <scope>  (empty = the only shipped run in this repo)]  [--unattended | --conducted]"
---

# superdev wrap-up

Check that a shipped scope is fully settled, then close its anchor and take the run down. The `superdev:wrap-up-step` agent does the work: this entry resolves the scope, then dispatches the agent through `${CLAUDE_PLUGIN_ROOT}/references/step-dispatch.md`. Read that file whole, and read no other part of the work here. The agent's own body states every gate, ask, and exit, and the main loop acts on its marker as `step-dispatch.md` states.

**Cited sections.** Applies to every cited `## <heading>` section of a document. Read it with `node "${CLAUDE_PLUGIN_ROOT}/scripts/scope.js" section <path>` and the heading on stdin through a quoted heredoc.

**A `--conducted` argument.** Applies before anything else in this file. Take it out of `$ARGUMENTS`, wherever it sits, and refuse `--conducted` together with the unattended token before any write, naming both. Under `--conducted`, read `${CLAUDE_PLUGIN_ROOT}/references/scope-mode.md`'s **Conducted** section and follow it at every stop this command reaches. The token is never part of the scope slug. The session id is `${CLAUDE_SESSION_ID}`.

**An `--unattended` argument.** Applies before anything else in this file. Take it out of `$ARGUMENTS`, wherever it sits. It is never part of the scope slug. Run `node "${CLAUDE_PLUGIN_ROOT}/scripts/scope.js" afk consent <scope> --session ${CLAUDE_SESSION_ID}`, `<scope>` the slug the arguments carry beside `--unattended`, an anchor reference resolved to its Scope name's slug first by `${CLAUDE_PLUGIN_ROOT}/references/scope-mode.md`'s `## Resolving an anchor reference`.

- **`consent`** → this is the afk start: continue with §1, and dispatch with the posture `--unattended`.
- **`none`, a refusal of the call (read as `none`), or no slug** → refuse before any write. Say that an unattended run ends at `/superdev:submit-pr` unless afk consent covers its scope, print `/superdev:wrap-up <scope>` as the command an operator runs, and stop.

**A `--chain-start` argument.** Applies before anything else in this file. A Skill-tool chain start (`${CLAUDE_PLUGIN_ROOT}/references/response-shapes.md`'s `## The chain start`) passes the token, and an operator's typed command carries none. Take it out of `$ARGUMENTS`, wherever it sits. It is never part of the scope slug. Its presence sets `start:` `chained` at §2, and its absence sets `start:` `typed`.

## Start conditions

Applies to every start. Start this command only on one of the starts below. The command carries no unattended mode of its own beyond the afk start above.

- The operator typed the command.
- The operator asked for it.
- `/superdev:ship`'s wrap-up route started it.
- Another session's brief asked for it.
- `/superdev:verify-ship`'s settled exit started it.
- An afk ship's wrap-up route or an afk verify-ship's settled exit started it with `--unattended` where `scope.js afk consent` printed `consent`.

## 1. Scope + run root

Resolve `$ARGUMENTS` to one scope, a **run root**, per `${CLAUDE_PLUGIN_ROOT}/references/scope-mode.md`'s `## A live scope run` section:

- **An anchor reference or a scope slug given** → resolve it per `${CLAUDE_PLUGIN_ROOT}/references/scope-mode.md`'s `## Resolving an anchor reference`, whose refusal here names `/superdev:wrap-up <anchor reference>`. No run root by that name → say so and stop.
- **Empty** → this command's **candidate set** (CONTEXT.md) is every run root whose stage is `shipped`. Run `${CLAUDE_PLUGIN_ROOT}/references/scope-mode.md`'s `## Resolving an empty argument` cascade over that set.

Capture `<run-root>` per `${CLAUDE_PLUGIN_ROOT}/references/scope-mode.md`'s `## A live scope run`.

## 2. Dispatch

Dispatch `superdev:wrap-up-step` through `${CLAUDE_PLUGIN_ROOT}/references/step-dispatch.md`, with `start:` `chained` where the `--chain-start` token was passed and `start:` `typed` otherwise, `arguments:` the scope slug, the posture this invocation runs in, and the run root and scopetree of §1's run. The agent's marker decides what follows: `step: question` is the operator's to answer through that file's **The relay**, and `step: done <stage>` ends the command on the Next block the agent printed, with the publish-kb line of a closed scope in it.
