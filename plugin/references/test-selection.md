# Test selection

Applies to every prose caller that runs a test or reads `docs/agents/verification.md`. Read the section your caller
cites at runtime.

## Every run answers a question

**The question.** Applies before every test run. Make a run only where it answers one question below that no cheaper
source and no earlier run at the same commit answers. Make the smallest run that answers it: one test picked by the
runner's own filter (a test name, a `-t`/`-k`/`--grep` pattern, a `file:line`) where the runner allows one.

- **An increment's run:** one run of the increment's new test alone, after it is written and before the code that
  passes it is. It shows that test failing. No separate passing run follows it.
- **The final run:** the **affected cases** pass at the work's tip. One run over them, after the last commit, as the
  last check (`## The build loop`). Work that affects no case makes none.
- **A gate's run:** the integrated scope passes where no record or carry already shows it, and the scope is no
  Markdown-only scope (**A Markdown-only scope** below).

**A run that answers nothing.** Applies to every other run. Make none of these: a rerun of a passing run at the same
commit on a clean tree, a run after a change to Markdown or prose alone, and a wider run where a narrower one answers
the question. Rerun a failing run only after a change meant to fix it.

## The two commands

**The full command.** Applies to `docs/agents/verification.md` in a repository with a suite. Its first fenced block
outside the `## Prepare command`, `## CI`, and `## Complete selector` sections is the **full
command**, run verbatim, and the only fence that runs as a test command. It runs whatever the repository calls its full
suite, an affected form included. A repository with no suite has no full command: its `docs/agents/verification.md`, where it has one, holds no such block.

- **An excluded test framework.** An unfenced line beside the first fence, `Excludes: <framework> — <why>`, names a
  test framework the repository holds that the full command leaves out by the operator's choice, one line per
  framework. `<framework>` is the name `/superdev:setup` reported for it (such as `bats`), and setup's check matches
  it to a detected framework without regard to case.
- **Everything else stays unfenced.** A second fence anywhere runs nowhere. A watch command, a coverage command,
  sample failure output, and every other text is prose or a backtick span.
- **A leftover section.** A `## Test runners` section an earlier setup run wrote is cut out of that read like the
  sections above and is read as nothing else: setup neither writes nor asks for it, and no command is taken from it.
- **Fence syntax.** A fence opens on a line of three or more backticks or tildes, indented by up to three spaces,
  with any info string after them (a backtick fence's info string holds no backtick). It closes on a line of the same
  character at least as long as the opener. A fence that never closes holds no block.

**The file run.** Applies to every run of named test files. `scope.js test path <file>... -- <command>` runs the
command as given from the current directory against the files it names. The command filters to those files by the
runner's own means, and the verb appends nothing to it.

**A case run.** Applies to every file run that needs only some cases of its files. `<command>` picks those
cases by the runner's own filter, such as `node --test-name-pattern="<pattern>" <file>`, `pytest <file> -k <expr>`, or
`dotnet test --filter <expr>`.

- **Check that it ran them.** Read the output for the number of cases that ran. A filter that matches no case can still
  exit 0, and such a run proves nothing.
- **A case that needs an earlier case's state** fails alone. Run the smallest set that holds both.
- **A runner with no filter**, or a filter that cannot single the cases out → run their whole test file.
- **It backs no whole file.** Give it no `--listed` mark. The carry ladder reads a `--listed` run alone as proof that a
  test file passed.

**A run over the changed test files.** Applies to every run of the whole test files changed since a ref `<ref>`.
Take these steps in order, from the one directory the run uses.

1. **List.** Run `node "${CLAUDE_PLUGIN_ROOT}/scripts/scope.js" test files --since <ref>` in the foreground. It prints
   each changed test-path file that exists, one per line, relative to the current directory, and takes no test slot.
2. **Check its exit.** A non-zero exit is a refusal (a changed file name holding a newline is one): report its stderr,
   and make no run.
3. **An empty list.** Empty stdout runs no test. Report it as the calling site reports no changed test file.
4. **Run.** Run `node "${CLAUDE_PLUGIN_ROOT}/scripts/scope.js" test path --listed <ref> <file>... -- <command>` from the
   same directory, in the background (**The background wait**). Type each listed file as its own quoted argument,
   literally, with no command substitution. `<command>` filters to exactly those files by the runner's own
   means, and runs every case in them. The `--listed` mark records the run as naming no file for the carry ladder, so a
   helper on the list never counts as a file a file run named.

**The runner.** Applies to every full and file test run. Run it through `scope.js test` from the tree the work lives
in: `node "${CLAUDE_PLUGIN_ROOT}/scripts/scope.js" test full`, or the file run above. The runner runs the configured
command as configured, `test path` runs its command as given from the current directory, `test selector --since <ref>`
runs the declared complete selector's command over the paths changed since `<ref>` (the carry ladder of `## Complete selector`), and each
records one `run` record with the command's own exit status however the call is piped, redirected, backgrounded, or wrapped. `test focused`
and `test whole` are refused with a message naming `test path` and `test full`, run nothing, and write no record.

- **Secrets.** A test command is recorded as typed in the run trace. Keep a secret in the environment.
- **Trimming output.** Pipe the runner into `tail`, or redirect it to a file outside the working tree, such as one
  from `mktemp` under `$TMPDIR`, and read the file afterwards. A redirect into the working tree leaves an untracked
  file, and on a passing run it also records an implementation edit.
- **A terminal check.** The runner pipes the command's stdout and stderr through its watcher, so a test command that checks for a terminal finds none and prints no colour and no live progress.
- **A run outside the runner.** The run trace records it as `unknown` whenever its exit status does not reflect the
  test. An `unknown` run is no passing run: `scope.js suite reusable` never reuses it, and the suite runs again at
  the next gate.

**The background wait.** Applies to every test run and every `scope.js prepare`
call, in the main session and in a dispatched subagent alike. Run it in the background, redirected to a file outside
the working tree, with its exit status appended: `<run> > "<output file>" 2>&1; echo "exit=$?" >> "<output file>"`. Wait
with Bash calls that each end within 170 s:
`timeout 170 sh -c 'until grep -q "^exit=" "$1"; do sleep 5; done' _ "<output file>"`. Set the Bash tool's own `timeout`
parameter to 175000 on each wait call. Repeat the call until the file holds the `exit=` line. Then read the file.

- **A run may first wait for a test slot.** A **Test slot** is one place in the pool of concurrent test runs that
  a repository's main checkout and all its worktrees share. The `test` and `prepare` verbs each hold one while their
  command runs, and wait while none is free. A waiter prints one stderr line naming the run that holds the slot and its
  record.
- **The Bash ceiling never ends a run.** The ceiling is 600000 ms unless `BASH_MAX_TIMEOUT_MS` raises it, and a run
  that waits for a slot, or one whose run and preparation outlast it, would end at it in the foreground. Claude
  Code also moves a subagent's foreground Bash call to the background after about 180 s, whatever its `timeout`, and
  stops it when the subagent's run ends.
- Start no second copy of a running run, and end no turn while it runs.

## Prepare command

**The section.** Applies to an optional `## Prepare command` section of `docs/agents/verification.md`. It holds the
one shell command that makes a new worktree of the repository ready to run its tests, such as a dependency install. A
fence inside the section is no command and never shifts which fence is the full command.

- **Three states.** The section's first backtick span is the command. The span `` `none` ``, or with no span a line
  holding the bare word `none` in lowercase, states that a new worktree needs no preparation. No section, or a
  section holding neither, is absent.
- **No preparation is a test command.** It never changes which command runs as the full command.

**`scope.js prepare`.** Applies to every worktree superdev creates or reuses for a test run. Call
`scope.js prepare <tree>` before its first test run (`scope-branch.md`'s `## Preparing a worktree`); the verb runs
the command at the worktree's root, reading `<tree>`'s own `verification.md`. The call is no test run. A command
that fails, is ended by a signal, cannot start, or changes a tracked file exits 3.

- **A prepared tree skips it.** A run that succeeds on a tree with no tracked change leaves a stamp in the tree's git
  directory. The next call on that tree skips the command and prints one note while the command is the same, every
  untracked path the run left is still there, and every tracked change and every new untracked file git does not
  ignore is a Markdown file. A test, source, or manifest change runs the command again.

## CI

**The section.** Applies to an optional `## CI` section of `docs/agents/verification.md`. It lists the **Named
check**s, the code host's checks that together run the full suite on every pull request, or reads `none`.
`/superdev:setup` writes it, and `scope.js ci` reads it at a commit through git, never from a working tree.

- **Names.** Each name sits in a backtick span, one list item each. Every backtick span outside a fenced block other
  than `none` counts as a name, and a bare `none` line counts as `none`, so prose in the section carries no span. The
  reader cuts the section out before it reads the fences, so a fence placed there is never the full command.
- **Matching.** A name matches the code host's check-run names and commit-status contexts exactly and
  case-sensitively. A name listed twice is one requirement.

**What it decides.** Applies to every reader of the section.

- **Absent, `none`, or holding no name** → no named checks: `/superdev:ship` runs the full command locally on the head
  it merges, unless standing evidence covers that head or the scope is a Markdown-only scope (**A
  Markdown-only scope** below). Where the repository records no full command either, no suite runs before the
  merge.
- **Names present** → no full run happens locally during a scope, and `/superdev:ship` merges only when every named
  check reads green on the exact head it merges, running no local suite. A check not named counts for
  nothing, so a CI that runs part of the suite records `none`.
- **An affected form.** A named check may run an affected form of the full command: the repository's own
  dependency-graph tool (nx, turborepo, pnpm, or dotnet-affected) selects the changed projects and every project
  depending on them, and the check runs each selected project's whole suite. A change the graph cannot attribute to one
  project selects every project, and selection by path prefix does not qualify.
- **Both `none` and a name** → a configuration error `scope.js ci` cannot judge: ship refuses, submit-pr reports it
  and asks no ship question, and review says so once and continues.

## Timing command

**The section.** Applies to an optional `## Timing command` section of `docs/agents/verification.md`. It holds one
command, in a backtick span and never in a fence, that reports what the suite's tests cost: per-test durations where
the runner gives them, total wall clock otherwise. `/superdev:review-tests` is its reader and ranks its findings by
the measured cost. `scope.js test timing` is its runner: it runs the command from the tree root under a test slot,
records a `timing` run record inside a run tree, and prints `test: timing ran <ms> ms`, the command's own run time with
the slot wait excluded. A timing run is never reused at an unchanged tree: each call runs the command and
prints its output. No gate counts a `timing` run record as a full run.

- **An absent section** leaves the audit `unmeasured`, ranking by judgment instead. A repository states the reason
  it configures none as prose beside the section's absence.

## Test paths

**The section.** Applies to an optional `## Test paths` section of `docs/agents/verification.md`. It lists the glob
patterns that name the repository's test files, as an unfenced list, one pattern per list item, optionally in a
backtick span. `scope.js` reads it to tell a test file from any other path: `test files --since` lists the changed
test files it names, and `suite reusable` carries a green record across a test-file delta by it.

- **Pattern syntax.** `*` matches within one path segment, `**` across segments, and a trailing `/` marks a
  directory. A pattern holding a `/` matches from the repository root. A pattern without one matches a file name at
  any depth.
- **A malformed entry is skipped**, and the others still apply: an entry with whitespace, a leading `/`, or a `..`
  segment.
- **The defaults** apply to an absent section and to a section with no usable entry: `tests/`, `test/`,
  `__tests__/`, and `spec/` directories at any depth, matched by whole path segment; directories whose name ends in
  `.Tests` or `.Test`; and the file names `*.test.*`, `*.spec.*`, `*_test.*`, `test_*.py`.
- **A lock file is no test path**, under the defaults and a configured list alike: a path whose file name is exactly
  `packages.lock.json`, `package-lock.json`, `bun.lock`, `bun.lockb`, `yarn.lock`, `pnpm-lock.yaml`, `Cargo.lock`,
  `poetry.lock`, `uv.lock`, `go.sum`, `Gemfile.lock`, `composer.lock`, `npm-shrinkwrap.json`, `Pipfile.lock`,
  `gradle.lockfile`, `buildscript-gradle.lockfile`, `Podfile.lock`, `pubspec.lock`, `mix.lock`, `flake.lock`,
  `Package.resolved`, `deno.lock`, `pdm.lock`, `go.work.sum`, `.terraform.lock.hcl`, `paket.lock`, `conan.lock`,
  `pixi.lock`, `MODULE.bazel.lock`, `renv.lock`, `gems.locked`, `rebar.lock`, `shard.lock`, `stack.yaml.lock`,
  `Cartfile.resolved`, `Chart.lock`, `pylock.toml`, `conda-lock.yml`, or `cabal.project.freeze`, at any depth. A lock file counts as a
  non-test file even where a test reads it as fixture data. A manifest under a test path (`*.csproj`,
  `package.json`) and a name that only resembles a lock file (`my-yarn.lock`) stay test files.

## The `{paths}` token

**Substitution.** Applies to the selector's command, the first fence of `## Complete selector`, which contains the token
`{paths}`. The token stands for the changed paths, each path its own shell-quoted argument. `scope.js test selector
--since <ref>` puts the set in place, run from the tree root over every path changed since `<ref>`, and no fence of
`verification.md` other than the selector's carries the token.

**Which runner takes `{paths}`.** Applies to a repository choosing its selector's command. A `{paths}` form belongs to a
runner that maps a source file to the tests covering it, such as `vitest related` or `jest --findRelatedTests`. Such a
form also carries that runner's pass-with-no-tests flag, so a change set holding no tests, such as one of prose or
source files alone, reports green.

**No token.** Applies to a selector command without `{paths}`. It declares nothing, and every delta runs the full
command.

**A path shaped like an option.** Applies to a changed path such as `--config.js`. Quoting keeps the shell from
splitting a path, and it does not keep the runner from reading it as an option. Rely on a `--` separator only where
the runner's own CLI reference documents one; neither `vitest related` nor `jest --findRelatedTests` documents one.

## Complete selector

**The declaration.** Applies to an optional `## Complete selector` section of `docs/agents/verification.md`. It holds
the selector's own command in its first fenced block, and declares that the command, given the changed-path set,
selects every test any changed path can affect. It takes effect only where the command carries `{paths}`. The
section's fence is no full command.

- **Listed files.** The section may list the selector's own files as list items (marker `-`, `*`, `+`, or an ordered
  `1.`), one path from the repository root in the item's first backtick span; text after the span is a comment. A
  listed path covers itself and every path under it, a trailing `/` being optional. A span in a list item is a listed
  file and never the command.
- **Reading.** The heading is read outside code fences, and the section runs to the next heading of level 2 or above.

````markdown
## Complete selector

The selector selects every test a changed path can affect.

```sh
node scripts/run-tests.js --related {paths}
```

- `scripts/run-tests.js`
````

**The carry ladder.** Applies to `scope.js suite reusable` for a green record at an ancestor A and the tip T, read from
the tip commit, never a working tree. The run trace backs A as it does at an exact tip. The paths changed in A..T take
the first rung that fits. A rename counts both its sides, a deletion counts, and the paths are listed from the root
whatever the working directory and `diff.relative`.

1. **Markdown only.** Every changed path ends in `.md` and none is a test path at T. The carry needs no run at T, and
   a passing run on a dirty tree refuses nothing.
2. **Markdown and named test files.** Every changed path is a `.md` file that is no test path, or a test-path file that
   exists at T and that a `path` run record of the run trace names from an earlier commit: a file run ran it by name,
   which a helper is not. A `test path --listed` record runs a listing of every changed test-path file, helpers
   included, so it holds a `since` field and counts as naming no file; a `since` record an older release wrote reads the
   same way. The carry needs a passing clean `--listed` run of the changed test files at T from the tree root, which a
   `--listed A` run over the changed test files makes (`## The two commands`' **A run over the changed test files**).
3. **Any other delta.** A code path, a deleted or renamed-away test file, a test helper, and a test file no run record
   names take this rung. The carry needs the declared selector: a passing clean `scope.js test selector --since A` run
   at T whose recorded path set covers every changed path, under a `## Complete selector` at T whose command carries
   `{paths}`.

- **Coverage.** The selector run covers a changed path only where its recorded set names that path itself: a
  directory, the repository root included, covers no file under it. Recorded paths are normalized to repository-root
  paths before they are compared.
- **No chain.** A rung is judged from A to T alone. A run over only the paths since an intermediate tip carries
  nothing.

**The run configuration.** Applies to every comparison of `docs/agents/verification.md` between two commits. The **Run
configuration** is the full command, the prepare command, the `## Test paths` entries, and the `## Complete selector`
command and files. The rest of the file is no part of it.

**Refusals.** Applies to the carry ladder. It is refused, each time with its own reason, when:

- A is not an ancestor of T, or the record is not green or carries a kind an earlier release wrote (`whole`);
- `docs/agents/verification.md`'s **Run configuration** differs between A and T, which refuses every rung;
  the reason names the part that changed;
- rung 2's `--listed` run is missing at T, covers a changed test file by another name, or ran from outside the tree root;
- rung 3 finds no `## Complete selector`, a command without `{paths}`, a changed path that is a listed selector file
  or under one, no selector run at T, or a latest selector run that ran on a dirty tree, read `unknown`, or covered
  fewer paths than changed;
- a full, path, or selector run at T failed, which a later pass never hides, or the latest run at T reads `unknown`;
- a failed run whose commit reads `unknown` stands after the record's backing run, since it could be a failed run at T;
- git cannot answer a step of the decision.

A `whole` suite record an earlier release wrote backs no evidence and stands against nothing, and so does a run trace
an earlier release wrote to `trace.log`.

**A Markdown-only scope.** Applies to `scope.js suite reusable` called with `--base <base-ref>`, where no record and no
ship waiver covers the tip. The verb judges the whole range from the scope's range base to the tip. In a **Markdown-only
scope** that range changes at least one file and only `.md` files that are no test path, and the run configuration and
the named checks are the same at both ends. The verb prints `no full run needed: only Markdown changed` with exit 0 for
one that nothing stands against. It writes no suite record, and no report calls that answer a green or passed suite.
The verb decides every condition and its refusal names the first that failed. Run handoff and each gate of ship pass
`--base`. The calls inside `## The carry run` and `## The recorded rerun` pass none, because a gate reaches them after
its own call refused.

**Read-time only.** Applies to every carry. No verb writes a carried record, and every carry is judged from its
record's own commit.

## The carry run

**Who takes it.** Applies to every gate whose `scope.js suite reusable` call refuses the tip: ship's local suite gate
(§3), and ship's moved-base gate and push gate (§4), each on ship's local path. Run the steps below in order before
the gate runs the full command or refuses. Ship's CI path takes no carry. The run handoff takes none either: where its own `suite reusable` call refuses the tip, it takes `run-handoff.md`'s **The one run**.

1. **Check the preconditions.** One `scope.js state --root <run-root>` call prints the `suite` field. The
   preconditions are all of these, and any one missing goes to step 5:
   - a green record at a commit A that carries no `whole` kind;
   - A differs from the tip;
   - `git merge-base --is-ancestor A <tip>` succeeds;
   - `git diff --name-only --no-renames A <tip>` does not list `docs/agents/verification.md` with a changed **Run
     configuration**: a change to it has the gate run the full command.
2. **Pick the rung.** `git diff --name-only --no-renames A <tip>` lists the delta. Apply the carry ladder's
   rungs in order:
   - **Markdown only** → make no run and go to step 4's second bullet.
   - **Markdown and test files a file run named** → every changed test-path file exists at the tip and appears in a
     `path` run record of the run trace (`scope.js trace --kind run --root <run-root>`) from an earlier commit, a
     `--listed` record (it holds a `since` field) excepted. Step 3
     makes the file run.
   - **Any other delta** → the tip's own `docs/agents/verification.md` (`git show <tip>:docs/agents/verification.md`)
     must hold a `## Complete selector` section whose command carries `{paths}`, and none of the delta's paths is a
     listed selector file; otherwise go to step 5. Step 3 makes the selector run.
3. **Run the carry.** From the tree the gate works in, at the tip on a clean tree, take the file rung's run as
   `## The two commands`' **A run over the changed test files** states, with `A` as the ref, both calls from the tree
   root. The file rung only arises over changed test files, so its listing is never empty. Take the selector rung's
   run as `scope.js test selector --since A`, in the background (`## The two commands`). A path set too large for the command to start leaves no passing
   run: go to step 5.
4. **Judge it.**
   - **It fails** → the gate's red result. Record it with `scope.js suite set red <tip> --root <run-root>`, and the
     gate goes on as `agents/ship-step.md`'s **A failing carry** states. A failing carry run takes no `## The recorded
     rerun`.
   - **It passes** → call `scope.js suite reusable` again. Exit 0 → the tip is carried, and the gate runs no full
     command.
5. **No carry.** A missing precondition (such as a record at the tip itself), a refused second call, a killed or
   `unknown` carry run, a changed run configuration, or a path set too large: the gate takes its own no-carry exit.
   - **Ship's moved-base gate** runs the full command and records its result as the gate states.
   - **Ship's local suite gate** runs the full command after its standing-finding check.
   - **Ship's push gate** takes the local full run on the tip. On a red, denied, or unfinished run it pushes only under a
     ship **Suite waiver** (`run-state.md`'s **The waiver line**) for the tip.

**The record stays.** Applies to a tip reached by carry. Write no suite record for it: the record stays at A, and the
next gate judges its own tip from A.

## The recorded rerun

**Who takes it.** Applies to every gate that records a failed full run at a tip T. Run the steps below in order, once
per tip. A full run at T that failed in exactly one test file counts green once that file passes alone at T after the
failure, with no wider run. A full run that names no failing file stays red, and step 1 records the failing test
files of every attributable failed full run, which review's red evidence reads.

1. **Attribute the failure.** Read the failed run's own output.
   - **It ran to its end**, closing on a summary that covers the whole suite, and names one or more test files and no
     failure outside them → after `scope.js suite set red <tip> --root <run-root>`, record them with
     `scope.js suite failed <file>... --root <run-root>` from the checkout at the tip. Exactly one file → step 2.
     Several files → the failure stays red at this tip, and the gate takes the exit a failing full run takes.
   - **No file named, a failure outside any test file, or a run that stopped at its first failure** (a fail-fast
     option such as `--bail`, `-x`, or `-failfast`) → the failure is unattributable. It records no files and stays
     red, and the gate takes the exit a failing full run takes.
2. **Write the triage record.** File it through the repository's triage flow with the failing lines quoted verbatim,
   word it as `neutral-text.md`'s `## The rule` states, and keep its reference (`#<n>` or the record's id, one token).
3. **Record the rerun.** Run `scope.js suite rerun <test-file> <triage-ref> --root <run-root>` from the checkout at
   the tip. The verb refuses a tip that already carries a rerun record, so a second failure at the tip stays red.
4. **Run the file alone.** Run `scope.js test path <file> -- <command running only that file>` at the tip on a clean
   tree, from the tree root, through the runner. A failing or dirty rerun stays red.
5. **Check reuse.** Run `scope.js suite reusable --branch <branch> --root <run-root>`. Exit 0 → the gate takes its
   green exit, and the suite record stays `red` at T. Exit 1 → the gate takes the exit a failing full run takes.

**What `scope.js` checks.** Applies to the rerun's reuse decision. It checks the ledger and the run trace for all of
these:

- the failed-files record for the tip names exactly one test file, and the rerun record names that file;
- the file alone, and no other file in the same run, passing clean at the tip after the failed full run, run at the
  tree root;
- every run of it alone recorded there after that failure, from any directory, passing clean; a run of it before the
  failure counts for nothing;
- exactly one failed full run at the tip, and no failed run of another test file at the tip;
- no failed run whose commit reads `unknown` after the failed full run.

A recorded file name is read against the directory the run was made in, so `a.test.js` from `tests` is
`tests/a.test.js`. Nothing reruns on its own, and no step reruns a failed suite until it passes.

**A later tip.** Applies to a later tip U that T is an ancestor of. The `red` record at T counts at U when every check
above holds judged at T and T..U passes the Markdown-only rung of the carry ladder, judged at U. A doc pass's
Markdown commits after a gate that passed on the rerun need no test run at U.

## A fix cycle's runs

**File runs only.** Applies to review's fix loop. The loop itself runs no test. The cycle's implementer runs the test
cases that verify its fix, per `## The build loop`, and makes one full run only where a red local record names no
failed test file and the repository names no CI check. The re-review reads those runs from the run trace.

## The build loop

**Every loop run is a file run.** Applies to the implementer's TDD loop, the lite tier's inline loop, and a fix
cycle. No actor in a loop runs `test focused`, `test full`, or `test whole`, and the run trace records every run.

1. **Each increment** runs its new test alone, once, as a case run through `scope.js test path <file> -- <command>`
   (`## The two commands`' **A case run**), after it writes the test and before it writes the code that passes it. That
   run shows the new test failing. No separate passing run per increment follows.
2. **The final run.** Once the last increment is committed, one case run from the tree root covers the **affected
   cases**, as the last passing run and the final check. They are every case the work added or changed since the slice
   base, or since `<cycle-base>` on a fix cycle, and every existing case that checks a behavior the work changed. A
   changed test helper or fixture affects every case that uses it. Work that affects no case makes no run.
3. **A failing final run** is a RED step: fix, commit, and run it again.

**Red evidence in a fix cycle.** Applies to a review fix cycle whose list holds a red-evidence finding.

- **A finding that names failed test files** needs a passing `scope.js test path` run of each whole file at the cycle's
  tip. A final run that ran only some cases of the file does not replace it.
- **A failed named check** takes the runs `agents/implementer.md`'s `### Running tests` states for it.
- **A red suite record whose `failed` field prints no file** needs one `scope.js test full` run at the cycle's tip on a
  clean tree, the one wide run a fix cycle makes, and only where the repository names no CI check. Where it names one,
  the operator names the failing test, per `review-scope-mode.md`'s **The unlocated failure**.

**The documentation step.** Applies to the doc pass. It runs no test command and builds no set. `scope.js suite
reusable` carries a green record across Markdown-only commits with no test run at the tip, from the record's own
commit only: a tip a gate reached by a carry needs that rung's run again at the doc tip (the carry ladder). A `red` record at a tip that passed on
`## The recorded rerun` counts at the doc commits too.

## Fallback to the full command

**No fallback inside a loop.** Applies to a loop run. A run given a ref whose range changed no test file runs
nothing, and the loop never swaps in the full command. The one full run a fix cycle makes is the red-evidence closer
of `## The build loop`.

**Zero fences.** Applies to a `config commands` that prints `none`, a `verification.md` prose-only or gutted by a hand
edit. Read it as `absent`, an absent file: the repository has no suite to run.
