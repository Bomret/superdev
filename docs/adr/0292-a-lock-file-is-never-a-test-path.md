# 0292: A lock file is never a test path

**Status:** Accepted

**Amended by:** [ADR 0295](0295-the-lock-file-list-holds-every-tool-written-lock-basename.md), which widens the
fixed list to every tool-written lock basename.

**Context.** A slice that bumps a package pin regenerates the lock files of every project, test projects included.
The fail-to-pass put-back returns each file outside the test paths to the base and keeps each test-path file at the
tip, so a test project's lock file stays at the new pin while its manifest returns to the old one. A locked restore in
the prepare command then fails, and the run records `unknown` with no verdict (triage #527, #601). The `## Test paths`
glob language has no exclusion, so a repository cannot carve the lock files out itself.

**Decision.** A file whose basename is on a fixed list of lock-file names is never a test path, wherever it sits:
`packages.lock.json`, `package-lock.json`, `bun.lock`, `bun.lockb`, `yarn.lock`, `pnpm-lock.yaml`, `Cargo.lock`,
`poetry.lock`, `uv.lock`, `go.sum`, `Gemfile.lock`, and `composer.lock`. The rule lives in the one test-path
classifier, so every reader follows it: the fail-to-pass put-back and its test files, `fail-to-pass-check`, a test
run's appended test files, red evidence, suite reuse, and the run trace's edit kind. A manifest under a test path,
such as a test project's `*.csproj` or `package.json`, stays a test file: putting it back would fail the compile of a
new test that uses a new dependency, and that failure would read as a false `fail-to-pass`.

**Considered options.**

- The rule inside the fail-to-pass verb only: leaves a test run appending a lock file to the runner's arguments.
