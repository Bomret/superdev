# 0335: A file run lists its changed test files, and the caller names them

**Status:** Accepted

**Amends:** [ADR 0259](0259-a-test-run-takes-its-changed-paths-from-a-ref.md): a file run takes its changed test files
from a listing, and the caller names them.

## Context

`scope.js test path --since <ref> -- <command>` appended the changed test-path files to the command. That assumes the
runner takes test files as trailing arguments. `dotnet test` rejects a `.cs` path and exits 5. A bats command that
already names its files runs them twice and aborts. Every file run over changed test files used that form.

`isTestPath` matches helpers and test files alike, so a listed file can be a helper. The carry ladder counts a test
file as run by name only when a `path` run record without a `since` field names it. A record that names a helper by
name would let a later change to that helper carry on a file run.

## Decision

`scope.js test files --since <ref>` prints the test-path files changed since `<ref>` that exist, relative to the
current directory, one per line. It runs nothing and writes no record. An empty list prints nothing and exits 0.

`scope.js test path --listed <ref> <file>… -- <command>` runs the command as given and writes the record's `since`
field. The caller names the listed files literally, and the command filters to them by the runner's own means. The
carry ladder reads a record with a `since` field as naming no file, whichever release wrote it.

`scope.js test path --since` is refused, naming `test files --since` and `test path --listed`.

## Considered options

- *A `{paths}` placement token in the `test path` command.* Deferred: it saves one call per final run on runners that
  take paths, at the cost of two forms and a per-runner choice in each call site. Revisit if run traces show the
  extra call costs.
- *Deduplicate appended files against the command's own words.* Rejected: it reads shell words (ADR 0227).
- *A `verification.md` declaration that the runner takes no file arguments, refusing `--since`.* Rejected: it refuses
  instead of running, and grows the run configuration ADR 0313 keeps small.
- *A prose rule that a caller names only test files, with no mark.* Rejected: nothing checks it, and a helper named by
  mistake makes an unsound carry.
- *A listing that drops helpers.* Rejected: the test-path patterns cannot tell a helper from a test file.

## Consequences

A file run over changed test files takes two calls. The listing is runner-agnostic, so the same prose serves every
runner. A wrong `--listed` mark only makes the carry more conservative, so the verb does not check the named files
against the listing.
