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
  a quoted heredoc (`title=$(cat <<'TITLE_TEXT_EOF' … TITLE_TEXT_EOF)`) so a backtick or `$(` in it stays
  literal. Build the body file with a heredoc.
- **Ready (non-draft)**: same without `--draft`.
- **Never interpolate a tracker-derived value into a shell string.** The title is composed from a tracker record that
  several people can write, so it is untrusted. Pass it only through the quoted heredoc above, and always use
  `--body-file` for the body. Never build a command line by concatenating a title or body that could carry `"`,
  `` ` ``, or `$( )`.
- **Report**: print the PR URL (`gh pr view --json url --jq .url`).

## Commit messages

The repository's commit convention, filled in once and owned by the maintainers. Every commit, merge commit, and
pull-request title here follows it.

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
  draft.
- **Merge it, pinned**: merge only when the operator says so: reading this document gives no permission to merge.
  The automated workflow runs the script below as `sh -c <script> sh <number> <tested-tip-sha> <title>`, so `$1`, `$2`,
  and `$3` carry the pull request number, the tested tip, and the title as data. The script names `github.com` as the
  host: a GitHub Enterprise adopter edits that hostname to theirs. The sha pins the merge: the host answers 409 when the
  head moved since. The script sends no check or review bypass option. It reads the host's HTTP status from `gh api -i`
  and ends with one of the exits below.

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
  stdout carrying the host's message. Exit 4 means the host gave no answer, so the merge may have happened: read the
  pull request's `merged` state again. Any other status is a failure.
- **Find an open pull request by its head branch** (a fallback, when no number is on hand): `gh pr list
  --head <branch> --state open` (or `GET /repos/<owner>/<repo>/pulls?head=<owner>:<branch>&state=open`).
  Leaving `state=open` off would surface closed and merged pull requests too, including an old one left
  over from a reused branch name — never widen the filter to catch one of those.
- **Find every pull request of a head branch**, to learn whether a branch already has one: `gh pr list --head <branch>
  --state all --limit 100 --json number,state,isDraft,isCrossRepository,headRefOid,title,url`. Leave out an entry with
  `isCrossRepository` true, because its branch is another repository's. `state` reads `OPEN`, `CLOSED`, or `MERGED`. An old
  one of a reused branch name is listed too, so compare each `headRefOid` with the branch's own commits. A failed call, or
  one that returns 100 entries, is a failed listing and never "none".
- **`<tested-tip-sha>` above is never read from the host.** It is the local tip of the branch whose tests passed, or whose
  local suite result the operator waived for that commit, resolved with `git rev-parse <branch>`. The host's own head
  sha is never the merge's pin.

## Check status

The read script below prints the latest check status of one commit: one `name<TAB>state<TAB>link` line per latest
check run and per latest commit-status context, across every page. It writes every line to a temporary file first and
prints the file only once both reads succeeded, so a failed `gh api` call exits non-zero and prints no line. `<sha>`
stays in the script: whoever runs it fills it with the commit.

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
- Nothing here starts, re-runs, or cancels a CI run.

## Edit the pull request body

Only the automated workflow uses this section, and it gives no permission to edit a pull request unasked.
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
- **Edit the title**: `gh pr edit <number> --title "$title"`, on an open pull request only, `title` set from the quoted
  heredoc of **Open the PR**.

## Close the pull request

Close a pull request only when the operator says so. A close leaves it unmerged.

- **Close it**: read it with `gh pr view <number> --json state` (or `GET /repos/<owner>/<repo>/pulls/<pull_number>`
  for `state` and `merged`). A `state` of `CLOSED` or `MERGED` (`closed` or `merged` true on the REST read)
  reads as that state and needs nothing more. An `OPEN` one closes with `gh pr close <number>` (over plain
  REST, `PATCH /repos/<owner>/<repo>/pulls/<pull_number>` with `{"state":"closed"}`). A close that fails
  stays a failed host call for its caller.
