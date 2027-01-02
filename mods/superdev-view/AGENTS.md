# mods/superdev-view/

## Purpose

`mods/superdev-view/` is an optional Claude Code mod that adopters install beside superdev, a hooks module (`hooks/register.tsx`) that
draws a pane of the main working tree's `.superdev/` folder. This document states what the pane reads,
what it draws, how to install it, and how its tests run.

## Ownership

This document owns the mod's behaviour contract and its working steps. It also owns the mod's place in the
repository and the fixture pins that couple it to `scope.js`. Nothing under `plugin/` requires
the mod. The root marketplace lists it as `superdev-view`, a `git-subdir` entry pinned to the release tag that
depends on `superdev`, so installing it installs superdev too, and installing superdev installs no pane (ADR 0276).
An install copies this folder alone, so the folder carries its own `LICENSE` and `NOTICE`, and every file the mod
loads lives in it. The release sets `.claude-plugin/plugin.json`'s version to the release version. Paths below that start
with `hooks/` name files in this folder. Paths that start with `plugin/` or `tests/` name files from the
repository root.

## Local Contracts

The mod reads only the items superdev's own docs define in `.superdev/` (`info.json`, `brainstorm/`,
`scopes/`, `kb-pending/`, `design/`, `dod-draft-<slug>.md`) and ignores every other entry. The pane draws
from the run files alone. It registers no hook on the session's subagent spawn, tool call, model step, or
turn end. It writes no file (INV-0135, ADR 0141).

The pane is a docked side tab, often narrow. On every surface, every word the pane shows is drawn at the
host's own text size, by a Text, a Button, or a Markdown element. An Svg in the pane holds no text, because the
surface scales a drawing to the pane's width, and text inside a scaled drawing shrinks with it. An Svg draws only a bar, at a fixed
height. A legend square is Text in its bar's fill. The terminal has no Svg and draws the same bars as colored glyphs, one glyph per slice in a scope's bar.

The main working tree follows the rule of `plugin/lib/main-work-tree.js`'s `mainWorkTree`. The pane asks git for
the shared git directory in the session's cwd. When that directory's own `config` sets `core.worktree`, the main
working tree is the checkout that value names, resolved against the git directory. A submodule takes this branch.
Otherwise the main working tree is the git directory's parent. A path that opens with a drive, as git on Windows
prints it (`C:/Users/x/.git`), is absolute, and the main working tree keeps the drive as its first segment. A cwd
outside a git repository, or a failed git call, reads the cwd itself. The pane keeps the main working tree and the
session checkout git answered for a cwd in memory, so a rescan from an unchanged cwd makes no git call. A failed git
call keeps nothing, and the next scan asks git again.

The overview opens with the assignee line, which names the issue-tracker account of `info.json` and no other
role. The line shows the `issue-tracker` role's `displayName`, trimmed, when that is a string with a non-blank
value. Otherwise it shows the role's `assignee` identifier, trimmed, when that is a non-blank string. An `assignee` of
`none`, with or without surrounding spaces, draws no line, whatever `displayName` holds. No such value draws no line, and neither does an `info.json`
that is unreadable, malformed, or no JSON object. The line keeps to one row: a long name is cut at its end. The
mod never asks the slice store for a name: `/superdev:setup` writes it into the file.
Below it, the path line names the main working tree, without the trailing `/.superdev`, and with the home
directory as `~`. A long path is cut at its start.

The overview is a column of collapsible cards: Brainstorm, Scopes, Pending KB pages, Design
sketches, and DoD drafts. Each card has a rounded, dim border. Its header shows the open mark and the
section name on the left, and the section's value on the right: the active and closed scope counts for
Scopes, the item count for the other cards. In a narrow pane the name gives up width, and the value
stays whole. A card's open state lives in the `sections` plugin state atom for the session, and a press
writes no file. The Scopes card first counts the slices of the active scopes: the share merged, a
stacked bar that keeps a segment for every status that has a slice, and one legend row per such status. A legend row shows the status as the
ledger records it. Then the card lists the active scopes, each row with its stage on the right, a bar segment per
slice, and its counts. The `DoD n/m` count, on a scope row and on the scope page's header line, follows the note
rule (`plugin/references/dod-ticks.md`'s `## The note rule`, INV-0190): `m` is every checklist line of the
scope's `dod.md`, and `n` is the lines whose verdict note is `met:` or `accepted:`, whatever their checkbox shows.
A bare tick and an unjudged line count as open. So do a `met:` or `accepted:` label with no text after it, and a line
noted `not met:` or `ceiling:`. `progress` in `hooks/parse.ts` reads the note label as `plugin/lib/dod-line.js` reads
it: of the tagged and untagged note boundaries, the one leaving the shorter criterion wins, and a U+2028 or U+2029
inside a line is text, not a line end. The closed scopes follow as dim rows, the most recently closed first, by the
time of the trace's last `step` record. A closed scope with no `trace.jsonl`, or none holding a `step` record, comes last. The card
shows the five most recently closed scopes. A fold below them shows the rest on a press and folds them
again, and its state lives in the `sections` atom like a card's. The other
cards draw one row per item, the label on the left and its value on the right. A Design sketches row has a label
and no value.

A Design sketches row's name is a Markdown link like a scope row's. A press on it opens the sketch's page in the
system's default app for the file. `opener` in `hooks/register.tsx` holds the command for macOS, Linux, and Windows.

The pane runs no command on WSL, on an unknown system, in a hosted or remote session, or from the mobile surface. In
each of these cases, and when the command fails, a toast shows the page's path. On Linux the command reports only a
missing `xdg-open`, because `xdg-open` runs in the background. The pane does not detect a plain SSH session as remote,
so the command runs on the SSH host. The press writes no file.

The Pending KB pages card groups its rows by scope. Each group opens with one dim line that holds the scope's name.
A name that is too long is cut at its end. The rows of the group sit indented below that line. A row's label is the
page title, and the row's value is the staged action, drawn only when that is not `upsert`.

A Brainstorm item with a
`**Status: …**` line draws that text on a second row. When the session checkout
(`git rev-parse --show-toplevel`) is another tree than the main working tree, the DoD drafts and Design sketches
cards also list that checkout's own `.superdev/dod-draft-*.md` and `.superdev/design/*.html` files. For a slug
that both trees hold, the card lists the session checkout's copy. The pane compares the two trees as real paths
and reads nothing else from the session checkout. A scope row's name is a
Markdown link without a button's chrome. The pane answers a press on it and opens the scope page, the
scope run's event log, oldest first. The URL of a scope row's or a Design sketches row's link is under
`superdev.invalid` and leads nowhere. It only names the row for the press handler. A plain click opens no URL, but a
ctrl, alt, or terminal-kept cmd click in the fullscreen terminal opens it. `eventLog` in `hooks/parse.ts` builds the
event log from the scope's ledger and the records `parseTrace` reads from its `trace.jsonl`. The page and the overview row also draw the
`run.lock` mtime as the lock's age. `queuedMinors` in the same file reads the
ledger's `**Minors:**` bullets (the Minor queue, ADR 0174). The scope page draws the queue as one dim line under its
DoD line, `Minors queued: <id>, <id>`, cut to one row. An empty queue draws no line.

`parseTrace` keeps each line that parses to an object with a `ts` that reads as a time, a string `slice`, and a
`kind` of `step` or `run`. It skips every other line: a torn line, a line that is no object, a `start` or
`docs-restart` record, and a kind it does not know.

A header line opens each chain command the trace records as started. Its mark is done, stopped, or
running, and only the running header carries the elapsed time. Every command starts at its `step` record
with `op` `set`, and a repeated `set` of one command is a start of its own. The command ends at the next
`step` record, a `clear`, a `block`, or another `set`. An end line follows each command and shows its
duration. The header shows a stopped mark when a `block` ended it. A `clear` or `block` with no open
command draws nothing.

Between the headers the log draws these lines:
- one group per slice, as its header row alone.
- a wait of a minute or more between two commands.
- a date line on a day change.

A slice group sits where the slice's first `run` record falls. A slice the ledger lists with no `run`
record sits after every placed group, in ledger order, with no time. A `run` record of the `scope` slice
draws nothing. The group's header row shows these parts in order: the time of its first `run` record, the
status mark, the slice id, the title, its time, and its counts. The status mark comes from the ledger's
current slice status: ✓ for `merged`, ✗ for `blocked`, ▶ for `in-progress` and `in-review`, and absent for
any other status. The time runs from the first to the last `run` record. While the ledger reads the slice
`in-progress` or `in-review`, it shows `running` and the time from the first `run` record to the scan's now
instead. The counts are `path ✗<fail> ✓<pass>` for the slice's `path` runs and `suite ✗<fail> ✓<pass>`
for its `full` runs, each drawn only when it counts a run. A `selector` or `timing` run counts in
neither.

One line above the log counts the slices the ledger reads `in-progress` or `in-review`, when any exist.
The overview row's `N running` is the same count, whatever the run lock's age. One line after the log
names the commands still ahead except `verify-ship`, when any remain, or `closed` once the scope has closed. That ahead line
is absent when the trace records no command yet, and when no command is left.

The pane cuts every log line to one row. Each line is a row Box of sibling Text parts, and no Text
holds a nested Text, because desktop wraps a nested Text at its child instead of cutting the line.
When a line is too wide, only the part that `row()` in `hooks/register.tsx` flags `shrink` gives up
width. Every other part keeps its width. On a header or command end line it is the command name. On a
slice group header it is the title, and a header with an empty title draws no title part. On a wait,
date, or ahead line it is the line's one label part.

The pane rescans every 3 s, on the `/superdev-view` command, and on a press on a scope row. At most one scan runs
at a time. A request while a scan runs queues one follow-up scan, which starts when the running scan ends. Every
later request in that window shares the follow-up. The command and a scope press therefore resolve only after a
scan that started after their own request. A scan that throws stores nothing, so the pane keeps the
last snapshot until the next good scan. The scan catches a failed read of a single file or folder and leaves that item
out. After a failed read of the `scopes/` folder it keeps the scopes of the last snapshot. Before the first good scan, the pane shows its scanning notice.

The scan keeps each scope's parsed trace in memory with the `trace.jsonl` size and mtime it read, and reads
and parses the trace again only when either changed. It derives the ledger's parts on every scan, so a
ledger status change moves a slice's mark with the trace unread. A closed scope stays in the list until
`plugin/hooks/scope-prune.js` reaps its run root.

## Work Guidance

An adopter installs the release with `/plugin install superdev-view@superdev` from the root marketplace.

A maintainer installs the working tree into a session with `/plugin marketplace add <repo>/mods/superdev-view`, then
`/plugin install superdev-view@superdev-view` and `/reload-plugins`. Install one of the two, never both, because
both load the same module. The mod's own marketplace lists it with
the relative source `./`, so Claude Code loads it in place from this folder. An edit here, a `git pull`
included, takes effect at the next session start or `/reload-plugins`, with no raise of the `version` in
`.claude-plugin/plugin.json` and no `claude plugin update`
([plugin loading](https://code.claude.com/docs/en/plugins/loading.md#in-place-and-copied-plugins)).
Verified 2026-11-18, on Claude Code 2.1.311: `claude plugin update superdev-view@superdev-view` prints
that the mod is read from its folder and has nothing to update.

## Verification

The mod's own tests run under `claude plugin test mods/superdev-view`. The full `node scripts/run-tests.js` runs that
command as one step, so CI's full-suite check covers them. The selector's `--related` run runs it only when a changed path is under
`mods/superdev-view/`. Each pane test case imports `test` from `hooks/testkit.ts`, which bounds a case at 60 s of wall
clock instead of the kit's 5 s default: the bound counts time a case spends descheduled and only catches a hang.

`hooks/parse.ts` reads the ledger, the run trace, and the Definition-of-Done lines that `scope.js` writes. One
fixture file and one pin hold each coupling:

- The ledger pin in `tests/scope-ledger.test.js` asserts that `scope.js` writes the lines in
  `hooks/ledger-fixtures.ts`.
- The reviewed-tip pin in `tests/scope-reviewed.test.js` asserts that `scope.js` writes the ledger in
  `hooks/ledger-fixtures.ts`'s `LEDGER_REVIEWED_LINES`, with its own sha and digest in the record's place.
- The trace pins hold `hooks/trace-fixtures.ts`'s `TRACE_RECORDS`: `tests/scope-trace.test.js` asserts that the step
  verbs write exactly its `step` records, and `tests/scope-test-verb-record.test.js` asserts that its `run` records
  carry exactly the keys `scope.js test` writes.
- The DoD line pin in `tests/scope-dod-line.test.js` asserts that `scope.js dod-line` writes the lines in
  `hooks/dod-fixtures.ts`, one per verdict, tagged and untagged (INV-0190). `tests/scope-dod-open.test.js` also reads
  `hooks/dod-fixtures.ts` and asserts that `scope.js dod-open` agrees with `dod-line` on every line in it.

`hooks/parse.test.ts` parses each fixture file. A change to the ledger, trace, or DoD line layout fails one of these
suites, so the change updates `hooks/parse.ts` and the fixture file together.

To type-check the mod, copy the main checkout's `mods/superdev-view/.claude-plugin/types/` into the working
checkout's same path, then run `npx -y -p typescript@5.6.3 tsc --noEmit -p mods/superdev-view/tsconfig.json`. The
tsconfig extends `.claude-plugin/types/tsconfig.json`, which exists only once the engine has loaded the mod. The
directory is gitignored, so nothing from it is committed. No CI job and no `run-tests.js` step runs the type check.

## Child DOX Index

None.
