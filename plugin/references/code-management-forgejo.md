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
have run. The merge script below degrades the same way: with no `tea` or `jq`, it prints the call it would make and merges nothing. The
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
- **Merge it, pinned**: `scope.js merge` checks the operator's consent for the scope in the same call and
  runs the script below as `sh -c <script> sh <index> <tested-tip-sha> <title>`,
  so `$1`, `$2`, and `$3` carry the pull request index, the tested tip, and the title as data. It reads the script from the base branch's copy of this document, the base being the remote's default branch (`refs/remotes/<remote>/HEAD`, `<remote>` from the `Remote:` bullet), read at `refs/remotes/<remote>/<base>`: neither the scope branch's copy nor an edited working copy chooses it, and a remote with no default branch refuses the merge. The `Remote:` bullet is read from the working copy: with several remotes it selects among the configured ones only. The script strips a
  leading `WIP:` or `[WIP]` from the title, builds the request body with `jq` so a quote or backtick in the title stays
  literal in the JSON, and pins the merge with `head_commit_id`: the host answers 409 when the head moved since. The
  host's merge command carries no head pin, so the script calls the API. It sets no field that overrides branch
  protection or required approvals. It reads the HTTP status from stderr (`-i`) and ends with one of the exits below.

```sh
t=$3
case "$t" in 'WIP:'*) t=${t#WIP:} ;; '[WIP]'*) t=${t#'[WIP]'} ;; esac
t=$(printf '%s' "$t" | sed 's/^[[:space:]]*//')
{ command -v tea >/dev/null 2>&1 && command -v jq >/dev/null 2>&1; } || { echo "tea or jq is absent; nothing merged. The call: tea api -i -X POST --login <login> --repo <owner>/<repo> /repos/{owner}/{repo}/pulls/$1/merge with Do=squash, MergeTitleField=<title>, head_commit_id=$2"; exit 1; }
body=$(jq -n --arg t "$t" --arg sha "$2" '{Do:"squash",MergeTitleField:$t,head_commit_id:$sha}') || exit 1
out=$(printf '%s' "$body" | tea api -i -X POST --login <login> --repo <owner>/<repo> "/repos/{owner}/{repo}/pulls/$1/merge" -d @- 2>&1)
status=$(printf '%s\n' "$out" | sed -n 's/^HTTP[^ ]* \([0-9][0-9]*\).*/\1/p' | head -n 1)
case "$status" in
  200|201|204) exit 0 ;;
  405|409) printf '%s\n' "$out" | tr -d '\r' | sed '1,/^$/d'; exit 3 ;;
  '') printf '%s\n' "$out"; exit 4 ;;
  *) printf '%s\n' "$out"; exit 1 ;;
esac
```

- **The script's exit contract**: exit 0 means merged. Exit 3 means the host refused (405: an unmet required
  approval or protection rule, or a pull request already merged or closed; 409: the head moved since, or a conflict
  exists), its stdout carrying the host's message. Exit 4 means the host gave no answer, so `/superdev:ship` reads the
  pull request's `merged` state again. Any other status is a failure. `scope.js merge` answers those with exits 0, 3, 4,
  and 1, and with exit 2 when it refused before it ran the script (no consent, a stage other than `submitted`, no
  script, a conductor's stop, or a sha that is not the local tip).
- **A refusal names the reason**: on exit 3, `/superdev:ship` reads every check reported on the pinned sha once
  (`## Check status`). Where one is still pending, it waits through `scope.js ci --every --wait` and runs the same
  pinned merge exactly once more. Otherwise it relays the host's own message, and merges nothing.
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
