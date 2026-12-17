# 0312: A raw-text guard routes test runs in a run tree through scope.js

**Status:** Superseded

**Superseded by:** [ADR 0334](0334-the-merge-is-the-one-enforced-act-and-no-hook-reads-command-text.md), which removes the guard and reports through the after-step check.

**Amends:** [ADR 0227](0227-guardrails-read-no-shell-words.md), which gains a second raw-text exception beside
merge-guard.

## Context

Implementers called a test runner directly 525 times outside `scope.js test` (about 167 min), and the trace records
none of those runs, so neither the rerun reuse (ADR 0315) nor a reviewer sees them. ADR 0227 removed test-guard
because reading shell words never converged, and kept merge-guard's raw-text check as its one exception.

## Decision

1. `docs/agents/verification.md` may carry a `## Test runners` section, one backtick span per runner text the
   repository runs tests with, such as `dotnet test` or `node tests/`. `/superdev:setup` asks for it.
2. A PreToolUse(Bash) check denies a call, from the main session or a subagent, whose working directory lies in a
   scopetree or slicetree or whose line names such a tree's path, when a line holds a listed runner text and no
   `scope.js`. The denial names the `scope.js test path` form. It reads raw text, as merge-guard does.
3. A repository without the section gets no check.

## Considered options

- *Keep ADR 0227 whole, with no guard.* Lost: direct runs stay a prose rule no trace shows.
- *Match the configured command's first word.* Lost: it denies `bun install`, `dotnet build`, and `node scope.js`.
- *Match a test-path file named outside `scope.js test`.* Lost: raw text cannot tell `cat` or `git add` from a run.
- *Check subagents only.* Lost: the lite controller runs its tests in the main session.

## Consequences

A line that mentions a runner text without running it, such as `grep -rn "dotnet test"`, is denied in a run tree,
the same false-positive budget merge-guard carries. The one exemption beyond a line holding `scope.js` is merge-guard's
progress-log append of exact shape (ADR 0300), which passes whole, so a note that names a runner is written. The shape holds no backslash in the path, so a
native Windows `C:\…` progress-log path is judged line by line, and merge-guard's exemption has the same bound. A commit
message naming a runner passes through a file read with `git commit -F <file>`.
