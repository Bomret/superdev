# Code host: Forgejo / self-hosted (Gitea-compatible)

Code lives on a Forgejo (or Gitea) instance. Every host call goes through the `tea` CLI: a subcommand
where one performs the operation, `tea api` where none does.

## Configuration (fill in at setup)

- **Base URL**: `<https://git.example.com>`
- **Owner / repo**: `<owner>/<repo>` (confirm with `git remote -v`).
- **Remote**: `origin`. Confirm with `git remote -v`.
- **Default PR posture**: `draft` (override: `ready` | `push-only`).
- **Base branch**: the branch the scope branch was cut from (default `main`).

## tea conventions

- **Login**: resolved, never stored. It is the one entry of `tea login list -o json` whose `url` equals the
  Base URL. Every call passes `--login <login> --repo <owner>/<repo>`: without `--login`, `tea` falls back
  to another host's login when none matches the current remote. Zero matching entries, or no `tea` on the
  path, stops the step (*Degrade* below). Two or more matching entries are named, and the operator picks.
- **`jq` is required.** The pinned merge body below is built with it, so a missing `jq` stops the step the
  way a missing `tea` does (*Degrade* below).
- **A deciding `tea api` call passes `-i`** and reads the HTTP status from stderr, because `tea api` exits
  0 on a 4xx or 5xx answer.
- **Push**: `git push -u <remote> <scope-branch>`, `<remote>` the **Remote** value above.
- **Open PR**: `tea pr create --login <login> --repo <owner>/<repo> --base <base> --head <scope-branch>
  --title "$title" --description-file -`, the body on stdin, `title` set from a quoted heredoc
  (`title=$(cat <<'SUPERDEV_TEXT_EOF' … SUPERDEV_TEXT_EOF)`) so a backtick or `$(` in it stays literal. The `draft` posture adds `--draft`, which
  prefixes the title with `WIP:` (Forgejo's draft marker). `tea pr edit <index> --ready` strips that
  prefix.
- **Read**: `tea pr <index> --login <login> --repo <owner>/<repo> -o json`.
- **Report**: the URL `tea pr create` prints.

## Commit messages

The repository's commit convention, filled in at setup and owned by the operator. Every commit, merge commit, and
pull-request title superdev writes here follows it (`references/commit-messages.md`).

- **Rule**: Conventional Commits. A header `type(scope): subject`, the type the kind of change, the scope the feature's
  slug where there is a feature (optional otherwise), the subject in the imperative; a body where the change needs one.
- **Commit**: `test(lite-perf): cover the tier switch at four behavior slices`
- **Merge commit**: `feat(lite-perf): merge slice/lite-perf/02`, its body naming the merged branch or commit.
- **Pull-request title**: `feat(lite-perf): size the execution tier by behavior slices`

## Degrade when no tea login

Do not fall back to a token or a raw HTTP call (curl). No `tea` or `jq` on the path, or no `tea login list -o json` entry
whose `url` equals the Base URL: push the branch, then print the instance compare URL
(`<base-url>/<owner>/<repo>/compare/<base>...<scope-branch>`) and the exact `tea` command the step would
have run. The merge call below degrades the same way: print the exact `tea api` call and merge nothing. The
check-status read below degrades the same way: print the exact `tea api` call and judge nothing.
The pull-request close below degrades the same way: print the exact `tea api` call and close nothing.

## Merge

- **Read the pull request**: `tea api -i '/repos/{owner}/{repo}/pulls/<index>'` with `--login <login>
  --repo <owner>/<repo>` → `state`, `merged`, `merge_commit_sha` (once merged), `head.sha`, and
  `mergeable`. `tea pr <index> -o json` lacks `merge_commit_sha`, so this read is a `tea api` call.
- **Read the draft state**: the same read's `draft` flag (`jq -r .draft`), or a `title` that starts with
  `WIP:` or `[WIP]`, the host's default draft prefixes (`WORK_IN_PROGRESS_PREFIXES`); any one marks a draft.
- **Mark ready**: `tea pr edit <index> --ready --login <login> --repo <owner>/<repo>` takes a draft pull
  request out of draft and strips the `WIP:` prefix from its title. `/superdev:ship` calls it before the
  merge under the merge consent. The merge `title` carries no `WIP:` or `[WIP]` prefix: read it from the
  pull request after the ready call, and strip a leading `WIP:` or `[WIP]` that still stands.
- **Merge it, pinned**: `jq -n --arg t "$title" --arg sha "<tested-tip-sha>"
  '{Do:"squash",MergeTitleField:$t,head_commit_id:$sha}'` piped to `tea api -i -X POST
  '/repos/{owner}/{repo}/pulls/<index>/merge' -d @-`, `title` set from a quoted heredoc as the PR-create
  line does, so a quote or backtick in the title stays literal in the JSON.
  `head_commit_id` pins the merge to that sha: the host answers 409 when the head moved since. `tea pr
  merge` carries no head-pin, so this call is the merge. Never send `force_merge` — that field overrides
  branch protection and required approvals, and this seed never sets it.
- **A refusal names the reason**: the status is on stderr (`-i`). 405 means the pull request cannot be
  merged (an unmet required approval or protection rule, or it is already merged/closed); 409 means the
  head moved since it was read, or a conflict exists. `/superdev:ship` then reads every check reported on the
  pinned sha once (`## Check status`). Where one is still pending, it waits through `scope.js ci --every --wait`
  and retries the same pinned merge exactly once. Otherwise it relays the host's own message, and merges nothing.
- **Find an open pull request by its head branch** (a fallback, when no index is on hand):
  `tea pr list --state open -o json --fields index,head --page <p> --limit 50` — the listing carries no
  head filter, so filter the returned array client-side by `head` matching the scope branch. The list
  paginates: page through every page, until one returns fewer than 50 entries, before counting matches, or
  a match sitting on a later page reads as zero. Leaving
  `--state open` off would surface closed and merged pull requests too, including an old one left over from
  a reused branch name — never widen the filter to catch one of those.
- **`<tested-tip-sha>` above is never read from the host.** It is the local scope-branch tip
  `scope.js suite reusable` just accepted, the carry covered, ship's own local run passed, or whose named checks
  `scope.js ci` judged green, resolved with `git rev-parse <branch>` in the scope checkout.
  `/superdev:ship` reads the pull request's own `head.sha` only to decide whether to push and to refuse
  when it still differs from that tip after pushing, never as the merge's own pin.

## Check status

`/superdev:ship`, `/superdev:review`, and `/superdev:setup` read the latest check status of one commit through the
read script below. `scope.js ci` judges it against the named checks the `## CI` section of
`docs/agents/verification.md` lists (ADR 0255), or, with `--every` after the host refuses ship's merge, against every
check the read reports (ADR 0296). The script prints one `name<TAB>state<TAB>link` line per latest
commit-status context, across every page. Forgejo Actions reports its jobs as commit statuses, so the combined status
covers them. The script writes every line to a temporary file first and prints the file only once every page
succeeded, so a failed page exits non-zero and prints no line. `<sha>` stays in the script: whoever runs it fills it
with the commit.

```sh
set -eu
c=$(mktemp); r=$(mktemp); h=$(mktemp)
trap 'rm -f "$c" "$r" "$h"' EXIT
p=1
while :; do
  tea api -i --login <login> --repo <owner>/<repo> "/repos/{owner}/{repo}/commits/<sha>/status?page=$p&limit=50" > "$r" 2> "$h" || { cat "$h" >&2; exit 1; }
  grep -Eq '^HTTP/[0-9.]+ 200([^0-9]|$)' "$h" || { cat "$h" >&2; exit 1; }
  jq -r '(.statuses // [])[] | [.context, .status, (.target_url // "")] | @tsv' "$r" >> "$c"
  [ "$(jq '.statuses | length' "$r")" -lt 50 ] && break
  p=$((p + 1))
done
cat "$c"
```

- **The combined status.** It holds the latest status per context. The raw `/statuses` list holds every status ever
  posted, and is never read here.
- **The HTTP status.** `tea api` exits 0 on a 4xx or 5xx answer, so the script reads the status line `-i` writes to
  `"$h"`: anything but 200 is a failed read, which prints the answer on stderr and exits 1. A `tea api` call that
  exits non-zero itself fails the read the same way, its error printed on stderr.
- **No statuses.** A commit with none can answer `"statuses": null`, which the script reads as an empty list.
- **The state.** A Forgejo commit status names its state `status`, one of `pending`, `success`, `error`, `failure`,
  `warning`, or `skipped`.
- **Paging.** The script reads from page 1 until a page returns fewer than 50 statuses.
- **A single read.** Write the script to a file with `<sha>` replaced by the commit, run it with `sh` into a second
  file, then judge: `node "${CLAUDE_PLUGIN_ROOT}/scripts/scope.js" ci --sha <sha> < "$c"`. Judge only when the script
  exited 0. A pipe drops the read's exit status, so a failed read would reach the verdict as empty input. No `tea` or
  `jq`, no matching login, a 401, 403, or 404, or a network error ends the read with its error: report it, and pass
  nothing to `scope.js ci`.
- **A waiting read.** Write the script, `<sha>` left in place, to a file, and hand it to `node
  "${CLAUDE_PLUGIN_ROOT}/scripts/scope.js" ci --sha <sha> --wait --read <file>`, which fills `<sha>` itself. After a
  refused merge, `/superdev:ship` adds `--every`, and the wait ends once no reported check is pending.
- The only wait is `scope.js ci --wait`, bounded. Nothing here starts, re-runs, or cancels a CI run.

## Edit the pull request body

A run that resolves a deferred finding after `/superdev:submit-pr` opened the pull request rebuilds that
pull request's `## Deferred to a plan` section (`references/scope-findings.md`'s `## Deferred findings`).
Only an open pull request is edited.

- **Read it**: `tea api '/repos/{owner}/{repo}/pulls/<index>'` with `--login <login> --repo <owner>/<repo>`,
  into a file → `state`, `merged`, and the markdown `body`.
- **Edit it, by file**: read into one file, build the new body into a second, wrap it as JSON in a third,
  and edit only when every step succeeded: `tea api '/repos/{owner}/{repo}/pulls/<index>' > "$r" &&
  jq -e '.state == "open" and (.merged | not)' "$r" >/dev/null && jq -je .body "$r" > "$b" &&
  <producer> < "$b" > "$f" && [ -s "$f" ] && jq -n --rawfile body "$f" '{body: $body}' > "$j" &&
  tea api -i -X PATCH '/repos/{owner}/{repo}/pulls/<index>' -d @"$j"`, with the same `--login` and
  `--repo`. Name each file with `mktemp`. `<producer>` builds the new body from `"$b"`. A failed read, a
  merged or closed pull request, a failed producer, or an empty result stops the chain before the edit,
  and the body stays as it was. Read the HTTP status from stderr (`-i`): `tea api` exits 0 on a 4xx or
  5xx answer.

## Close the pull request

`/superdev:abandon` closes the scope branch's open pull request unmerged and posts nothing else.

- **Close it**: read it with **Read the pull request** (`state`, `merged`). A `state` of `closed` or a
  `merged` of true reads as that state and needs nothing more. An open one closes with `jq -n '{state:
  "closed"}' > "$j" && tea api -i -X PATCH '/repos/{owner}/{repo}/pulls/<index>' -d @"$j"`, with the same
  `--login` and `--repo`. Read the HTTP status from stderr (`-i`): `tea api` exits 0 on a 4xx or 5xx
  answer. A close that fails stays a failed host call for its caller.

## Compute the base

A scope's BASE for the final-reviewer's BASE..HEAD diff is its range base, computed by `scope.js base resolve`
per `${CLAUDE_PLUGIN_ROOT}/references/scope-mode.md`'s `## The scope's range base`. An ad-hoc range with no run
root uses `git merge-base <base> <scope-branch>`.
