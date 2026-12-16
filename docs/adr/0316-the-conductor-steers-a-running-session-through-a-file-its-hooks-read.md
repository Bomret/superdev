# 0316: The conductor steers a running session through a file its hooks read

**Status:** Accepted

**Amended by:** [ADR 0334](0334-the-merge-is-the-one-enforced-act-and-no-hook-reads-command-text.md), whose stop lets the controller's Bash calls pass unread.

**Amends:** [ADR 0207](0207-superdev-defines-no-environment-variable.md), whose rule that superdev defines no
environment variable excepts `SUPERDEV_STEER_FILE`.

## Context

A conducted session runs headless for long stretches, a 25-minute fix dispatch included. The conductor could see
only trace lines, and had no way to give it a hint or stop it. A hand-sent cross-session message did not reach the
running dispatch. The conductor writes no participant's run root (INV-0220).

## Decision

1. The conductor appends numbered **Steering entries** (a hint or a stop) to a steering file beside its conduct
   record, and passes that file's path in the environment variable `SUPERDEV_STEER_FILE` on every `claude -p` start and resume of
   the participant. This is a narrow exception to ADR 0207 and INV-0180: superdev sets the variable only on the
   conduct skill's own `claude -p` start and resume lines, it carries a runtime handle and no knob, and when it is
   unset nothing is steered and no per-call cost is paid. A hook process inherits the `claude` process's environment (code.claude.com/docs/en/hooks.md,
   checked 2026-12-08). The participant's hooks therefore find the file wherever an agent works. The controller in the
   main checkout is included. A session started without the variable is never steered.
2. A PreToolUse hook with no matcher reads the file on every tool call. A hint goes to the first call whose agent
   matches the entry's target, once, as attributed `additionalContext`. A stop denies every subagent call. It also denies the
   controller's dispatches, edits, and test runs. The denial holds until the conductor next starts or resumes the
   participant and archives the file. The `scope.js test` watcher polls the file and ends a running test on a stop. The session ends
   on its own `conducted: stopped` marker, and the conductor resumes it only on the operator's choice.
3. A failing test run keeps an **Output tail** and points its trace line at it. superdev parses no runner's output,
   so it stays generic across languages and frameworks. The test watcher (ADR 0150) reads the command's output pipes
   and relays them to the caller until the last process holding them closes them. A process that outlives the verb is
   therefore never ended by a broken pipe the watcher chose.

## Considered options

- *stream-json input and output.* Deferred: it needs a helper process holding stdin and floods the conductor with
  events.
- *Cross-session messages (SendMessage).* Deferred: delivery is not guaranteed, it runs outside the conduct record,
  and the conductor cannot identify its sessions.
- *Kill the session's process.* Deferred: it loses the work in flight and leaves the run lock stale.
- *The steering file in the participant's run root.* Lost: it breaks INV-0220, and the hooks find a run root only
  through a path under a scopetree or slicetree, so a controller working in the main checkout is never reached.
- *A file keyed by the session id.* Deferred: the `scope.js test` watcher would have no handle to find the file.
- *A hook argument through `--settings`.* Deferred: the `scope.js test` watcher would have no handle to find the file.
- *A parser per test runner.* Rejected: superdev stays generic to the languages and frameworks it runs in. The agent
  names the failing tests from the Output tail in its progress log.

## Consequences

An operator who exports `SUPERDEV_STEER_FILE` in their shell steers every session started there from that file,
conducted or not.
