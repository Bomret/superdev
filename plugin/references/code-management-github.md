# Code host: GitHub

Code lives on GitHub. Use the `gh` CLI for push + pull requests. `gh` infers the repo from
`git remote -v` when run inside a clone.

## Configuration

- **Remote**: `origin` (GitHub). Confirm with `git remote -v`.
- **Default PR posture**: `draft` (open as draft; the user flips to ready). Override: `ready` | `push-only`.
- **Base branch**: the branch the scope branch was cut from (default `main`; confirm per repo).

## Conventions

- **Push the scope branch**: `git push -u <remote> <scope-branch>`, `<remote>` the **Remote** value above.
- **Open the PR** (default draft):
  `gh pr create --draft --base <base> --head <scope-branch> --title "$title" --body-file <file>`, `title` set from
  a quoted heredoc (`title=$(cat <<'SUPERDEV_TEXT_EOF' … SUPERDEV_TEXT_EOF)`) so a backtick or `$(` in it stays
  literal. Use a body file (heredoc) built per `/superdev:submit-pr`'s body rules.
- **Ready (non-draft)**: same without `--draft`.
- **Never interpolate a store-derived value into a shell string.** The title is composed per
  `references/commit-messages.md` from the scope anchor's title, which a multi-writer slice store makes untrusted.
  Pass it only through the quoted heredoc above, and always use `--body-file` for the body — never build a command
  line by concatenating a title/body that could carry `"`/`` ` ``/`$( )`.
- **Report**: print the PR URL (`gh pr view --json url --jq .url`).

## Commit messages

The repository's commit convention, filled in at setup and owned by the operator. Every commit, merge commit, and
pull-request title superdev writes here follows it (`references/commit-messages.md`).

- **Rule**: Conventional Commits. A header `type(scope): subject`, the type the kind of change, the scope the feature's
  slug where there is a feature (optional otherwise), the subject in the imperative; a body where the change needs one.
- **Commit**: `test(lite-perf): cover the tier switch at four behavior slices`
- **Merge commit**: `feat(lite-perf): merge slice/lite-perf/02`, its body naming the merged branch or commit.
- **Pull-request title**: `feat(lite-perf): size the execution tier by behavior slices`

## Degrade when `gh` is absent

Do not fail. Push the branch, then print the compare URL
(`https://github.com/<owner>/<repo>/compare/<base>...<scope-branch>?expand=1`) and the exact
`gh pr create ...` command the user can run once `gh` is available.
The merge script below degrades the same way: with no `gh` or no authenticated login, it prints the call it would make and merges nothing.
The check-status read below degrades the same way: print the exact `gh api` calls and judge nothing.
The pull-request close below degrades the same way: print the exact `gh pr close` call and close nothing.

## Merge

- **Read the pull request**: `gh pr view <number> --json state,mergeable,headRefOid,mergeCommit,title` (or
  `GET /repos/<owner>/<repo>/pulls/<pull_number>` for `state`, `merged`, `merge_commit_sha`, `head.sha`,
  `mergeable`, and `title`). GitHub computes `mergeable` asynchronously: while it does, REST answers `null` and
  `gh pr view --json mergeable` answers `UNKNOWN`. Both read as not yet known: re-read up to 3 times with a short
  pause and, if it is still not known, report it as **unknown** — never as mergeable.
- **Read the draft state**: `gh pr view <number> --json isDraft --jq .isDraft` prints `true` for a draft.
- **Mark ready**: `gh pr ready <number>` takes a draft pull request out of draft. GitHub refuses to merge a
  draft, so `/superdev:ship` calls it before the merge under the merge consent.
- **Merge it, pinned**: `scope.js merge` checks the operator's consent for the scope in the same call and
  runs the script below as `sh -c <script> sh <number> <tested-tip-sha> <title>`,
  so `$1`, `$2`, and `$3` carry the pull request number, the tested tip, and the title as data. It reads the script from the base branch's copy of this document, the base being the remote's default branch (`refs/remotes/<remote>/HEAD`, `<remote>` from the `Remote:` bullet), read at `refs/remotes/<remote>/<base>`: neither the scope branch's copy nor an edited working copy chooses it, and a remote with no default branch refuses the merge. The script names `github.com` as the host: a GitHub Enterprise adopter edits that hostname to theirs. The `Remote:` bullet is read from the working copy: with several remotes it selects among the configured ones only. `<title>` is the pull
  request's title read right before the merge, so the squash commit on base carries the title `/superdev:submit-pr`
  composed. The sha pins the merge: the host answers 409 when the head moved since. The script sends no check or
  review bypass option. It reads the host's HTTP status from `gh api -i` and ends with one of the exits below.

```sh
{ command -v gh >/dev/null 2>&1 && gh auth status --hostname github.com >/dev/null 2>&1; } || { echo "gh is absent or holds no login; nothing merged. The call: gh api -i -X PUT repos/<owner>/<repo>/pulls/$1/merge -f merge_method=squash -f commit_title=<title> -f sha=$2"; exit 1; }
out=$(gh api -i -X PUT "repos/<owner>/<repo>/pulls/$1/merge" -f merge_method=squash -f "commit_title=$3" -f "sha=$2" 2>&1)
status=$(printf '%s\n' "$out" | sed -n 's/^HTTP[^ ]* \([0-9][0-9]*\).*/\1/p' | head -n 1)
case "$status" in
  200) exit 0 ;;
  405|409) printf '%s\n' "$out" | tr -d '\r' | sed '1,/^$/d'; exit 3 ;;
  '') printf '%s\n' "$out"; exit 4 ;;
  *) printf '%s\n' "$out"; exit 1 ;;
esac
```

- **The script's exit contract**: exit 0 means merged. Exit 3 means the host refused (405: an unmet required review or
  status check, or a pull request already merged or closed; 409: the head moved since, or a conflict exists), its
  stdout carrying the host's message. Exit 4 means the host gave no answer, so `/superdev:ship` reads the pull
  request's `merged` state again. Any other status is a failure. `scope.js merge` answers those with exits 0, 3, 4, and 1,
  and with exit 2 when it refused before it ran the script (no consent, a stage other than `submitted`, no script, a
  conductor's stop, or a sha that is not the local tip).
- **A refusal names the reason**: on exit 3, `/superdev:ship` reads every check reported on the pinned sha once
  (`## Check status`). Where one is still pending, it waits through `scope.js ci --every --wait` and runs the same
  pinned merge exactly once more. Otherwise it relays the host's own message to the operator.
- **Find an open pull request by its head branch** (a fallback, when no number is on hand): `gh pr list
  --head <branch> --state open` (or `GET /repos/<owner>/<repo>/pulls?head=<owner>:<branch>&state=open`).
  Leaving `state=open` off would surface closed and merged pull requests too, including an old one left
  over from a reused branch name — never widen the filter to catch one of those.
- **`<tested-tip-sha>` above is never read from the host.** It is the local scope-branch tip
  `scope.js suite reusable` just accepted, the carry covered, ship's own local run passed, or whose named checks
  `scope.js ci` judged green, resolved with `git rev-parse <branch>` in the scope checkout.
  `/superdev:ship` reads the pull request's own `head.sha` only to decide whether to push and to refuse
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
gh api --paginate 'repos/<owner>/<repo>/commits/<sha>/check-runs?per_page=100' --jq '.check_runs[] | [.name, (if .status == "completed" then .conclusion else .status end), (.html_url // .details_url // "")] | @tsv' > "$c"
gh api --paginate 'repos/<owner>/<repo>/commits/<sha>/status?per_page=100' --jq '.statuses[] | [.context, .state, (.target_url // "")] | @tsv' >> "$c"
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
pull request's `## Deferred to a plan` section (`references/scope-findings.md`'s `## Deferred findings`).
Only an open pull request is edited.

- **Read it**: `gh pr view <number> --json state,body` (or `GET /repos/<owner>/<repo>/pulls/<pull_number>`
  for `state`, `merged`, and `body`), into a file. Only `state` `OPEN` (`open` and `merged` false on the
  REST read) is edited; a merged or closed pull request gets no edit.
- **Edit it, by file**: read into one file, build the new body into a second, and edit only when every
  step succeeded: `gh pr view <number> --json state,body > "$r" && jq -e '.state == "OPEN"' "$r"
  >/dev/null && jq -je .body "$r" > "$b" && <producer> < "$b" > "$f" && [ -s "$f" ] && gh pr edit
  <number> --body-file "$f"`. Name each file with `mktemp`. `<producer>` builds the new body from `"$b"`.
  A failed read, a merged or closed pull request, a failed producer, or an empty result stops the chain
  before the edit, and the body stays as it was. Never pass the body on stdin from a pipe: a pipe drops
  the producer's exit status, and an empty body would replace the pull request's own.

## Close the pull request

`/superdev:abandon` closes the scope branch's open pull request unmerged and posts nothing else.

- **Close it**: read it with `gh pr view <number> --json state` (or `GET /repos/<owner>/<repo>/pulls/<pull_number>`
  for `state` and `merged`). A `state` of `CLOSED` or `MERGED` (`closed` or `merged` true on the REST read)
  reads as that state and needs nothing more. An `OPEN` one closes with `gh pr close <number>` (over plain
  REST, `PATCH /repos/<owner>/<repo>/pulls/<pull_number>` with `{"state":"closed"}`). A close that fails
  stays a failed host call for its caller.

## Compute the base

A scope's BASE for the final-reviewer's BASE..HEAD diff (HEAD = scope branch tip) is its range base,
computed by `scope.js base resolve` per `${CLAUDE_PLUGIN_ROOT}/references/scope-mode.md`'s `## The scope's range base`.
An ad-hoc range with no run root uses `git merge-base <base> <scope-branch>`.
