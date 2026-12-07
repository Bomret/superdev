# 0315: A test run at a tree it already passed reuses that pass

**Status:** Accepted

## Context

The traces hold 24 passing reruns of the same test files after a pass on an unchanged dirty tree (72 min). A run line
records a commit and a clean or dirty flag, so a dirty tree gave no key a rerun could be matched on.

## Decision

1. Every `scope.js test` run line records a tree hash after its directory field: the tree `git write-tree` builds
   through a temporary index after `git add -A`, so tracked, untracked, and Markdown files all count, and ignored
   files do not. A line without the field matches nothing.
2. When the latest run of the same command over the same test files at the same tree hash passed, `scope.js test`
   runs nothing. It prints the run it matched, writes a `pass` run line marked reused at the current commit and tree
   state, naming the matched run, and exits 0, so a caller and every evidence reader read the reuse as the pass it
   is.
3. A failing run of those files, or a failing full run, at that hash after the pass lets the run go ahead, so a rerun after a red result still runs. A `timing` run is never reused, since its caller reads the command's own output and duration. A reuse line names the run that ran: where the matched line is itself a reuse line, its own `reused=` value. A tree that changed while the earlier run ran, or a hash git could not compute, matches nothing.

## Considered options

- *Refuse with an exit code of its own.* Lost: any code can collide with a runner's own exit code, and every caller
  would need a branch for it.
- *Write no line, and let evidence readers match on the tree hash.* Lost: every reader of suite evidence would
  compute the current hash, where a reuse line serves them unchanged.
- *Key clean runs on the commit alone.* Lost: none of the dirty-tree reruns in the evidence would be refused.
- *Leave Markdown out of the hash.* Lost: suites that read prose files can turn red on a Markdown edit.
