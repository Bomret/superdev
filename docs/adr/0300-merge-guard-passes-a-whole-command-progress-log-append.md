# 0300: merge-guard passes a whole-command progress-log append

**Status:** Superseded

**Superseded by:** [ADR 0334](0334-the-merge-is-the-one-enforced-act-and-no-hook-reads-command-text.md), which removes the guard and reports through the after-step check.

**Amends:** [ADR 0227](0227-guardrails-read-no-shell-words.md), decision 2.

**Context.** The slice-reviewer writes its findings to the progress log through a quoted heredoc appended with `cat`.
merge-guard checks every line of a subagent's Bash call, heredoc body lines included. A finding that quotes an
integration command, such as a remedy naming `git merge --no-ff`, was denied, nothing was written, and the controller
sent the review back for a missing entry. The template also left the log path unquoted, so a run root holding a space
broke the redirect.

**Decision.** merge-guard passes a subagent's Bash call unchecked when the whole command has exactly this shape:

- The first line is `cat >> "<path>" <<'SUPERDEV_TEXT_EOF'` and nothing else.
- The path is double-quoted, holds a `.superdev/scopes/` segment, ends in `.md`, has no `..` segment, and holds no `"`,
  `$`, backtick, backslash, or line break.
- The body runs to the first line exactly equal to `SUPERDEV_TEXT_EOF`, split on LF alone, and only empty lines follow
  it.

Every other command gets the line check. The quoted delimiter keeps the body literal, and `cat` runs none of it. A
second command, a pipe, a line before the `cat`, an unquoted delimiter, `<<-`, and a CRLF opener each fall back to the
line check. The slice-reviewer's `## Progress-log append` names the shape, the path in double quotes.

**Considered options.**

- **The reviewer appends with the Edit or Write tool, as the implementer edits.** It needs no hook change. The
  reviewer then holds file-write tools that only prose confines to the log, its writes add `edit` lines to the run
  trace beside the implementer's, and an append through Edit or Write rewrites the log or needs an anchor string.
- **Exempt heredoc body lines wherever they occur.** A body fed to `bash`, `sh -s`, or an unquoted outer heredoc runs
  or expands, so the exemption would be a bypass.

**Consequences.** A reviewer finding may quote any command. A path that climbs out of the scopes directory, or one the
shell would expand, keeps the line check. The exemption covers no other heredoc: a commit message holding a lead word
followed by a verb is still denied.
