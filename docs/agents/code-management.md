# Code host: GitHub

Code lives on GitHub (`https://github.com/Bomret/superdev`). Every host call goes through the `gh` CLI,
authenticated through its own login (`gh auth status`): a subcommand where one performs the operation,
`gh api` where none does.

## Configuration

- **Owner and repo:** `Bomret`, `superdev`.
- **Remote:** `origin`. Confirm with `git remote -v`.
- **Default PR posture:** `ready` (open ready-for-review). Override: `draft` or `push-only`.
- **Base branch:** `main`.

## Conventions

- **Login:** the `gh` login for `github.com`, never stored. Every call passes `--repo Bomret/superdev`, so
  no call depends on the remote `gh` infers. No `gh` on the path, or no authenticated `github.com` login,
  stops the step (*Degrade* below). No token env var, header, or raw HTTP call (curl) appears in this
  document.
- **`jq` is required.** The pull request body edit below is built with it, so a missing `jq` stops the step
  the way a missing `gh` does (*Degrade* below).
- **Push the scope branch:** `git push -u origin <scope-branch>`.
- **Open the PR:** `gh pr create --repo Bomret/superdev --base main --head <scope-branch> --title "$title"
  --body-file "$f"`, the body in the file `$f`, `title` set from a quoted heredoc
  (`title=$(cat <<'SUPERDEV_TEXT_EOF' … SUPERDEV_TEXT_EOF)`) so a backtick or `$(` in it stays literal. The
  `draft` override adds `--draft`. The body is built per `/superdev:submit-pr`'s body rules.
- **Never interpolate a store-derived value into a shell string.** The title is composed per
  `plugin/references/commit-messages.md` from the scope anchor's title, which a multi-writer slice store makes
  untrusted. Pass it only through the quoted heredoc above, and always use `--body-file` for the body. Never build a
  command line by concatenating a title or body that could carry `"`, `` ` ``, or `$( )`.
- **A `draft` override** is marked ready with `gh pr ready <number> --repo Bomret/superdev` before merge.
- **Read the PR:** `gh pr view <number> --repo Bomret/superdev --json
  number,url,state,title,body,headRefName,headRefOid`.
- **Report:** print the PR URL (`gh pr view <scope-branch> --repo Bomret/superdev --json url --jq .url`).

## Commit messages

Every commit, merge commit, and pull-request title superdev writes here follows this rule
(`plugin/references/commit-messages.md`).

- **Rule:** Conventional Commits. A header `type(scope): subject`, the type the kind of change, the scope the
  feature's slug where there is a feature (optional otherwise), the subject in the imperative; a body where the change needs one. PRs are **squash-merged**, so
  the pull-request title becomes the commit message on `main`, and semantic-release parses it for the version bump
  and the changelog. A title without a conventional type is silently ignored, and no release happens.
- **Commit:** `test(merge-guard): cover a merge refused by the commit-msg hook`
- **Merge commit:** `feat(commit-convention): merge slice/commit-convention/02`, its body naming the merged branch
  or commit.
- **Pull-request title:** `feat(implement): size the execution tier by behavior slices`

## Degrade when no gh login

Do not fall back to a token or a raw HTTP call (curl). No `gh` or `jq` on the path, or no authenticated
`gh` login for `github.com`: push the branch, then print the compare URL
(`https://github.com/Bomret/superdev/compare/main...<scope-branch>?expand=1`) and the exact `gh` command
the step would have run. The merge call below degrades the same way: print the exact `gh pr merge` or
`gh api` REST call and merge nothing. The check-status read below degrades the same way: print the exact `gh api` calls and
judge nothing. The pull-request close below degrades the same way: print the exact `gh pr close` call and close nothing.

## Merge

- **Read the pull request:** `gh pr view <number> --repo Bomret/superdev --json
  state,mergeable,headRefOid,mergeCommit,title` (or `gh api repos/Bomret/superdev/pulls/<number>` for `state`,
  `merged`, `merge_commit_sha`, `head.sha`, `mergeable`, and `title`). `state` is `OPEN`, `CLOSED`, or `MERGED`,
  and `mergeCommit.oid` carries the merge commit once merged. GitHub computes `mergeable` asynchronously: while it
  does, `gh pr view` answers `UNKNOWN` and the REST read answers `null`. Both read as not yet known: re-read up to 3
  times with a short pause, and when it is still not known, report it as **unknown**, never as mergeable.
- **Read the draft state:** `gh pr view <number> --repo Bomret/superdev --json isDraft --jq .isDraft` prints
  `true` for a draft.
- **Mark ready:** `gh pr ready <number> --repo Bomret/superdev` takes a draft pull request out of draft.
  `/superdev:ship` calls it before the merge under the merge consent.
- **Merge it, pinned:** `gh pr merge <number> --repo Bomret/superdev --squash --match-head-commit
  <tested-tip-sha> --subject "$title"` (or `gh api -X PUT repos/Bomret/superdev/pulls/<number>/merge
  -f merge_method=squash -f commit_title="$title" -f sha=<tested-tip-sha>`), `title` the pull request's title read
  right before the merge and set from a quoted heredoc as the PR-create line does.
  `--match-head-commit`/`sha` pins the merge to that sha: GitHub refuses the merge when the head moved since.
  Pass no check or review bypass option. This repo's own branch protection on `main` is what a merge must
  never bypass.
- **A refusal names the reason:** `gh pr merge` exits non-zero and prints GitHub's message. An unmet
  required review or status check, or a pull request that is already merged or closed, cannot be merged.
  A head that moved since it was read, or a conflict, refuses the merge too. On the REST call, 405 means the
  pull request cannot be merged and 409 means the head moved or a conflict exists. `/superdev:ship` then reads
  every check reported on the pinned sha once (`## Check status`). Where one is still pending, it waits through
  `scope.js ci --every --wait` and retries the same pinned merge exactly once. Otherwise it relays GitHub's own
  message to the operator, and merges nothing.
- **Find an open pull request by its head branch** (a fallback, when no number is on hand):
  `gh pr list --repo Bomret/superdev --head <scope-branch> --state open --json number,headRefName` (or
  `gh api 'repos/Bomret/superdev/pulls?head=Bomret:<scope-branch>&state=open'`).
  Leaving `--state open` off would surface closed and merged pull requests too, including an old one left
  over from a reused branch name. Never widen the filter to catch one of those.
- **`<tested-tip-sha>` above is never read from the host.** It is the local scope-branch tip
  `scope.js suite reusable` just accepted, the carry covered, ship's own local run passed, or whose named checks
  `scope.js ci` judged green, resolved with `git rev-parse <branch>` in the scope checkout.
  `/superdev:ship` reads the pull request's own `headRefOid` only to decide whether to push and to refuse
  when it still differs from that tip after pushing, never as the merge's own pin.

## Check status

`/superdev:ship`, `/superdev:review`, and `/superdev:setup` read the latest check status of one commit through the
read script below. `scope.js ci` judges it against the named checks the `## CI` section of
`docs/agents/verification.md` lists (ADR 0255), or, with `--every` after the host refuses ship's merge, against every
check the read reports (ADR 0296). The script prints one `name<TAB>state<TAB>link` line per latest check
run and per latest commit-status context, across every page. It writes every line to a temporary file first and prints
the file only once both reads succeeded, so a failed `gh api` call exits non-zero and prints no line. `<sha>` stays in
the script: whoever runs it fills it with the commit.

```sh
set -eu
c=$(mktemp)
trap 'rm -f "$c"' EXIT
gh api --paginate 'repos/Bomret/superdev/commits/<sha>/check-runs?per_page=100' --jq '.check_runs[] | [.name, (if .status == "completed" then .conclusion else .status end), (.html_url // .details_url // "")] | @tsv' > "$c"
gh api --paginate 'repos/Bomret/superdev/commits/<sha>/status?per_page=100' --jq '.statuses[] | [.context, .state, (.target_url // "")] | @tsv' >> "$c"
cat "$c"
```

- **Check runs.** The endpoint's default `filter=latest` keeps the latest run per name, and `--paginate` follows
  every page.
- **Commit statuses.** The combined status holds the latest status per context.
- **A single read.** Write the script to a file with `<sha>` replaced by the commit, run it with `sh` into a second
  file, then judge: `node "${CLAUDE_PLUGIN_ROOT}/scripts/scope.js" ci --sha <sha> < "$c"`. Judge only when the script
  exited 0. A pipe drops the read's exit status, so a failed read would reach the verdict as empty input. No `gh`, no
  login, a 401, 403, or 404, or a network error ends the read with its error: report it, and pass nothing to
  `scope.js ci`.
- **A waiting read.** Write the script, `<sha>` left in place, to a file, and hand it to `node
  "${CLAUDE_PLUGIN_ROOT}/scripts/scope.js" ci --sha <sha> --wait --read <file>`, which fills `<sha>` itself. After a
  refused merge, `/superdev:ship` adds `--every`, and the wait ends once no reported check is pending.
- The only wait is `scope.js ci --wait`, bounded. Nothing here starts, re-runs, or cancels a CI run.

## Edit the pull request body

A run that resolves a deferred finding after `/superdev:submit-pr` opened the pull request rebuilds that
pull request's `## Deferred to a plan` section (`references/scope-findings.md`'s `## Deferred findings`,
ADR 0121). Only an open pull request is edited.

- **Read it**: `gh pr view <number> --repo Bomret/superdev --json state,body` (or
  `gh api repos/Bomret/superdev/pulls/<number>` for `state`, `merged`, and `body`), into a file. Only `state`
  `OPEN` (`open` and `merged` false on the REST read) is edited. A merged or closed pull request gets no edit.
- **Edit it, by file**: read into one file, build the new body into a second, and edit only when every
  step succeeded: `gh pr view <number> --repo Bomret/superdev --json state,body > "$r" &&
  jq -e '.state == "OPEN"' "$r" >/dev/null && jq -je .body "$r" > "$b" && <producer> < "$b" > "$f" &&
  [ -s "$f" ] && gh pr edit <number> --repo Bomret/superdev --body-file "$f"`. Name each file with
  `mktemp`. `<producer>` builds the new body from `"$b"`. A failed read, a merged or closed pull request,
  a failed producer, or an empty result stops the chain before the edit, and the body stays as it was.
  Stdin from a pipe is never the body source: a pipe drops the producer's exit status, and an empty body
  replaces the pull request's own.

## Close the pull request

`/superdev:abandon` closes the scope branch's open pull request unmerged and posts nothing else.

- **Close it**: read it with `gh pr view <number> --repo Bomret/superdev --json state`. A `state` of `CLOSED`
  or `MERGED` reads as that state and needs nothing more. An `OPEN` one closes with `gh pr close <number>
  --repo Bomret/superdev`. A close that fails stays a failed host call for its caller.

## Compute the base

A scope's `BASE` for the final-reviewer's `BASE..HEAD` diff (`HEAD` is the scope tip) is its range
base, computed by `scope.js base resolve` per `plugin/references/scope-mode.md`'s `## The scope's range base`.
An ad-hoc range with no run root uses `git merge-base main <scope-branch>`.

## Has this branch landed

PRs are squash-merged, so a merged scope branch is never an ancestor of `main`. Ask about **content**,
never ancestry:

```sh
tree=$(git merge-tree --write-tree main <branch>) && [ "$tree" = "$(git rev-parse main^{tree})" ]
```

Equal trees means `main` holds the branch's work and the branch is safe to delete. `git merge-base
--is-ancestor` and `git branch -d` both run the ancestry test instead, so they report every merged scope
branch here as unmerged — which trains the reflex to reach for `git branch -D`, and that one destroys a
branch that genuinely is unmerged. Delete a branch this test calls landed, and investigate any other.
A conflicting `merge-tree` answers nothing on its own: `plugin/lib/containment.js`'s `testContainment`
settles that case from base's own history (ADR 0053, ADR 0082), and `references/scope-branch.md`'s
`## Containment` states the full contract superdev's own checks follow.

## Seed deviations

- Seed deviation: the REST read and close in "Close it" (*Close the pull request*) — this repository reaches GitHub through the `gh` CLI and its own login only (2026-12-05)
