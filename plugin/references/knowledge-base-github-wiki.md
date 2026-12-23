# Knowledge base: GitHub repository wiki

Durable, **human-first** reader-facing docs (guides, topic pages, concepts) published to the wiki of a
GitHub repository, reached through `git` and the `gh` CLI. In-repo docs (`docs/agents/documentation.md`)
remain the source of truth; the wiki is a published view.

## Configuration

- **Backend:** GitHub repo Wiki, reached as the git repository `https://<host>/<owner>/<repo>.wiki.git`.
  `<host>` is the host name with no scheme, such as `git.example.org`. GitHub offers no wiki API, so every command
  clones that repository, changes one file, and pushes.
- **Auth:** the `gh` CLI's stored login for `<host>`. Every clone and every push passes
  `gh auth git-credential` as its credential helper and runs with `GIT_TERMINAL_PROMPT=0`, so no command
  waits on a password prompt. No token environment variable is read. No `gh`, or a `gh` with no login for
  `<host>`, stops the step: each template below answers exit 2, "could not answer", and
  the publishing step leaves the page staged.
- **Audience:** `<end-users | internal developers | ops/support | stakeholders | …>`
- **Language:** `<e.g. English | German>`. All wiki prose is written in this language.
- **Hierarchy:** links. The wiki nests no pages. Each child page links from a list item in its parent's
  body, and the publishing step writes that link.

- **Decisions:** stay in the repository's ADRs. The knowledge base carries no ADR digest and no ADR
  summaries.

## Outline

A living skeleton. The documentation pass extends it. The entries below are examples: setup replaces them
with the repository's own topics, each named by its exact title.

- **`Home`.** The root page, with no parent. Hand-written. Each section below holds one link list that
  the publishing step maintains.
- **`Guide: Getting started`.** One task a reader does, step by step. Parent: `Home`, section `Guides`.
- **`Architecture`.** One subject a reader looks up: how the parts fit together and why. Parent: `Home`,
  section `Topics`.
- **`Configuration`.** One subject a reader looks up: every setting, what it changes, and when to use it.
  Parent: `Home`, section `Topics`.
- **`Concepts`.** `(aggregate)`: one `##` section per term, contributed by the scope that built it.
  Parent: `Home`, section `Concepts`.

**Every outline entry names a topic page**. An entry gives one page's exact title,
and the page holds one subject a reader looks up, such as `Architecture` or `Configuration`. An entry holding a placeholder (`<...>`)
names no page, and the documentation pass writes no page under it. That pass extends the topic page a change touches. Only when no topic fits does it
add one explicit entry here, in that change's documentation commit, with its reason. A page per feature is no entry.

**Create the root page first.** A child published before its root lands, but stays staged as not linked,
because its parent has no page to carry the link yet.

**`(aggregate)` marks a page many scopes contribute to.** Such a page is staged one section at a time
(`action: patch`) and merged into the live page by that section's heading. Every other page is staged
whole.

**Links.** A parent's link line has the form `- [<title>](https://<host>/<owner>/<repo>/wiki/{sub_url}): <one line>`.
`<title>` is the child's full title. `{sub_url}` is written literally. The documentation pass writes the whole line,
placeholder included, and the publishing step replaces `{sub_url}` with the value the find call returns
for the child once the child has landed. That value is not the title slugged by hand (see Wiki git
conventions). The publishing step then places the line after the last top-level list item of the named
section's own content, or below the heading as its first list item when that content holds none yet.

## Staging

This is a **remote** backend. Pages reach it through the publishing step alone. The documentation pass of the
automated workflow stages each page and writes nothing to the wiki. A person starts the publishing step once
the feature has reached the readers this wiki is written for.

## Wiki git conventions

- **A page is one file.** A page titled `<title>` is the file `<title with each space as ->.md` at the
  root of the wiki repository. GitHub renders the file name, with each `-` shown as a space, as the page
  title. That file name without `.md` is the page's `sub_url`, and its URL is
  `https://<host>/<owner>/<repo>/wiki/<sub_url>`.
- **A title holds no `/`.** A `/` cannot be part of a file name at the wiki root. Each template reads the
  title with `jq -er` on its own, checks that status, and refuses a missing, non-string, empty, or `/`-holding title
  with exit 2 and its cause on stderr, before it clones anything.
- **A page never touches the file system.** Each template clones without a checkout and reads and writes
  the page through git objects, so a title holding `:` or another character a Windows file name cannot
  hold still works. The page file name matches exactly, case included, on every file system. A title that differs only in case from an existing page (`home`
  beside `Home.md`) therefore reads absent, and `create` adds a second page.
- **Only `.md` pages count.** A page GitHub renders from another extension, such as `.markdown`,
  `.asciidoc`, or `.rst`, reads as absent, and `create` adds a `.md` page beside it.
- **The page is absent** only when a clone succeeds and holds no file for the title. That is the only
  outcome the publishing step treats as positive absence. A failed clone could not answer.
- **The wiki repository exists only once the wiki holds a page.** GitHub creates it when the first page is
  saved in the web editor. Until then every clone fails and every command answers exit 2.
- **A write that changes nothing lands nothing.** `create` and `update` answer exit 0 without a commit when
  the new tree equals the cloned one.
- If `gh` is missing or not logged in, or the wiki cannot be cloned, the publishing step **leaves every
  page staged**, reports why, and deletes nothing. A later run retries exactly the pages that did not land.

## Commands

Only the automated workflow runs these commands: its documentation pass reads pages through them, and its
publishing step writes. This is the **backend command contract**. Each command runs as
`sh -c <template> sh <path>`: `$1` names a JSON file holding `title`, `bodyFile` (`create` and `update`),
the `find` result's fields under `found` (`read`, `update`, and `delete`), and the `knowledge-base`
section of the local operator configuration under `operator`. Every command reads its values from that
file with `jq`. `find` emits the page's `sub_url`, and the publishing step fills a `parent-link`
target's `{sub_url}` from it (`sub_url` is the contract's optional named `find` key). `find`
answers exit 3 only when the clone succeeded and holds no file for the title; any other failure answers
exit 2, "could not answer," so a page never gets created from a clone that failed. Every failure exit
writes its cause to stderr.

Every template opens with the same lines: check the `gh` login for `<host>`, read the title, shallow-clone
the wiki without a checkout into a temporary directory that is removed on exit, and derive the page file from the title. So
each one stands alone under the bound below. The templates use POSIX `sh` and options every platform's
tools accept.

Every command below runs under a **30-second bound**, or whatever
`knowledge-base.timeoutMs` of the local operator configuration names. The publishing step applies it at the spawn.
A command killed at the bound leaves its page staged and **stops the run**: the remaining pages are
reported untried and stay staged for the next one.

### find

```sh
gh auth status --hostname <host> >/dev/null 2>&1 || { echo "gh is missing or not logged in to <host>; run: gh auth login --hostname <host>" >&2; exit 2; }
dir=$(mktemp -d) || { echo "cannot create a temporary directory" >&2; exit 2; }; trap 'rm -rf "$dir"' EXIT
title=$(jq -er '.title | select(type == "string" and length > 0)' "$1") || { echo "the values file holds no title" >&2; exit 2; }
case "$title" in */*) echo "the title holds /, which a wiki file name cannot: $title" >&2; exit 2 ;; esac
file="$(printf '%s' "$title" | tr ' ' '-').md"
GIT_TERMINAL_PROMPT=0 git -c credential.helper= -c credential.helper='!gh auth git-credential' clone -q --depth 1 --no-checkout https://<host>/<owner>/<repo>.wiki.git "$dir/w" 2>"$dir/err" || { echo "cannot clone https://<host>/<owner>/<repo>.wiki.git: $(cat "$dir/err"); check the wiki is enabled and holds a page" >&2; exit 2; }
git -C "$dir/w" cat-file -e "HEAD:$file" 2>/dev/null || exit 3
jq -cn --arg s "${file%.md}" '{sub_url: $s}'
```

### read

```sh
gh auth status --hostname <host> >/dev/null 2>&1 || { echo "gh is missing or not logged in to <host>; run: gh auth login --hostname <host>" >&2; exit 2; }
dir=$(mktemp -d) || { echo "cannot create a temporary directory" >&2; exit 2; }; trap 'rm -rf "$dir"' EXIT
title=$(jq -er '.title | select(type == "string" and length > 0)' "$1") || { echo "the values file holds no title" >&2; exit 2; }
case "$title" in */*) echo "the title holds /, which a wiki file name cannot: $title" >&2; exit 2 ;; esac
file="$(printf '%s' "$title" | tr ' ' '-').md"
GIT_TERMINAL_PROMPT=0 git -c credential.helper= -c credential.helper='!gh auth git-credential' clone -q --depth 1 --no-checkout https://<host>/<owner>/<repo>.wiki.git "$dir/w" 2>"$dir/err" || { echo "cannot clone https://<host>/<owner>/<repo>.wiki.git: $(cat "$dir/err"); check the wiki is enabled and holds a page" >&2; exit 2; }
git -C "$dir/w" cat-file blob "HEAD:$file" 2>"$dir/err" || { echo "cannot read the wiki file $file: $(cat "$dir/err")" >&2; exit 1; }
```

### create

```sh
gh auth status --hostname <host> >/dev/null 2>&1 || { echo "gh is missing or not logged in to <host>; run: gh auth login --hostname <host>" >&2; exit 2; }
dir=$(mktemp -d) || { echo "cannot create a temporary directory" >&2; exit 2; }; trap 'rm -rf "$dir"' EXIT
title=$(jq -er '.title | select(type == "string" and length > 0)' "$1") || { echo "the values file holds no title" >&2; exit 2; }
case "$title" in */*) echo "the title holds /, which a wiki file name cannot: $title" >&2; exit 2 ;; esac
file="$(printf '%s' "$title" | tr ' ' '-').md"
GIT_TERMINAL_PROMPT=0 git -c credential.helper= -c credential.helper='!gh auth git-credential' clone -q --depth 1 --no-checkout https://<host>/<owner>/<repo>.wiki.git "$dir/w" 2>"$dir/err" || { echo "cannot clone https://<host>/<owner>/<repo>.wiki.git: $(cat "$dir/err"); check the wiki is enabled and holds a page" >&2; exit 2; }
body=$(jq -er '.bodyFile' "$1") || { echo "the values file holds no bodyFile" >&2; exit 1; }
blob=$(git -C "$dir/w" hash-object -w -- "$body" 2>"$dir/err") || { echo "cannot store $body: $(cat "$dir/err")" >&2; exit 1; }
git -C "$dir/w" ls-tree -z HEAD >"$dir/tree" || { echo "cannot list the wiki tree" >&2; exit 1; }
tree=$({ tr '\000' '\n' <"$dir/tree" | f="$file" awk '{ n = $0; sub(/^[^\t]*\t/, "", n); if (n != ENVIRON["f"]) print }'; printf '100644 blob %s\t%s\n' "$blob" "$file"; } | tr '\n' '\000' | git -C "$dir/w" mktree -z) || { echo "cannot build the wiki tree for $file" >&2; exit 1; }
[ "$tree" = "$(git -C "$dir/w" rev-parse 'HEAD^{tree}')" ] && exit 0
login=$(gh api --hostname <host> user --jq .login 2>"$dir/err") && [ -n "$login" ] || { echo "cannot look up the gh user on <host>: $(cat "$dir/err")" >&2; exit 1; }
commit=$(git -C "$dir/w" -c user.name="$login" -c user.email="$login@users.noreply.<host>" commit-tree "$tree" -p HEAD -m "publish" 2>"$dir/err") && git -C "$dir/w" update-ref HEAD "$commit" 2>"$dir/err" || { echo "git commit failed: $(cat "$dir/err")" >&2; exit 1; }
GIT_TERMINAL_PROMPT=0 git -C "$dir/w" -c credential.helper= -c credential.helper='!gh auth git-credential' push -q origin HEAD 2>"$dir/err" || { echo "git push failed: $(cat "$dir/err")" >&2; exit 1; }
```

### update

```sh
gh auth status --hostname <host> >/dev/null 2>&1 || { echo "gh is missing or not logged in to <host>; run: gh auth login --hostname <host>" >&2; exit 2; }
dir=$(mktemp -d) || { echo "cannot create a temporary directory" >&2; exit 2; }; trap 'rm -rf "$dir"' EXIT
title=$(jq -er '.title | select(type == "string" and length > 0)' "$1") || { echo "the values file holds no title" >&2; exit 2; }
case "$title" in */*) echo "the title holds /, which a wiki file name cannot: $title" >&2; exit 2 ;; esac
file="$(printf '%s' "$title" | tr ' ' '-').md"
GIT_TERMINAL_PROMPT=0 git -c credential.helper= -c credential.helper='!gh auth git-credential' clone -q --depth 1 --no-checkout https://<host>/<owner>/<repo>.wiki.git "$dir/w" 2>"$dir/err" || { echo "cannot clone https://<host>/<owner>/<repo>.wiki.git: $(cat "$dir/err"); check the wiki is enabled and holds a page" >&2; exit 2; }
git -C "$dir/w" cat-file -e "HEAD:$file" 2>/dev/null || { echo "the wiki holds no file $file to update" >&2; exit 1; }
body=$(jq -er '.bodyFile' "$1") || { echo "the values file holds no bodyFile" >&2; exit 1; }
blob=$(git -C "$dir/w" hash-object -w -- "$body" 2>"$dir/err") || { echo "cannot store $body: $(cat "$dir/err")" >&2; exit 1; }
git -C "$dir/w" ls-tree -z HEAD >"$dir/tree" || { echo "cannot list the wiki tree" >&2; exit 1; }
tree=$({ tr '\000' '\n' <"$dir/tree" | f="$file" awk '{ n = $0; sub(/^[^\t]*\t/, "", n); if (n != ENVIRON["f"]) print }'; printf '100644 blob %s\t%s\n' "$blob" "$file"; } | tr '\n' '\000' | git -C "$dir/w" mktree -z) || { echo "cannot build the wiki tree for $file" >&2; exit 1; }
[ "$tree" = "$(git -C "$dir/w" rev-parse 'HEAD^{tree}')" ] && exit 0
login=$(gh api --hostname <host> user --jq .login 2>"$dir/err") && [ -n "$login" ] || { echo "cannot look up the gh user on <host>: $(cat "$dir/err")" >&2; exit 1; }
commit=$(git -C "$dir/w" -c user.name="$login" -c user.email="$login@users.noreply.<host>" commit-tree "$tree" -p HEAD -m "publish" 2>"$dir/err") && git -C "$dir/w" update-ref HEAD "$commit" 2>"$dir/err" || { echo "git commit failed: $(cat "$dir/err")" >&2; exit 1; }
GIT_TERMINAL_PROMPT=0 git -C "$dir/w" -c credential.helper= -c credential.helper='!gh auth git-credential' push -q origin HEAD 2>"$dir/err" || { echo "git push failed: $(cat "$dir/err")" >&2; exit 1; }
```

### delete

```sh
gh auth status --hostname <host> >/dev/null 2>&1 || { echo "gh is missing or not logged in to <host>; run: gh auth login --hostname <host>" >&2; exit 2; }
dir=$(mktemp -d) || { echo "cannot create a temporary directory" >&2; exit 2; }; trap 'rm -rf "$dir"' EXIT
title=$(jq -er '.title | select(type == "string" and length > 0)' "$1") || { echo "the values file holds no title" >&2; exit 2; }
case "$title" in */*) echo "the title holds /, which a wiki file name cannot: $title" >&2; exit 2 ;; esac
file="$(printf '%s' "$title" | tr ' ' '-').md"
GIT_TERMINAL_PROMPT=0 git -c credential.helper= -c credential.helper='!gh auth git-credential' clone -q --depth 1 --no-checkout https://<host>/<owner>/<repo>.wiki.git "$dir/w" 2>"$dir/err" || { echo "cannot clone https://<host>/<owner>/<repo>.wiki.git: $(cat "$dir/err"); check the wiki is enabled and holds a page" >&2; exit 2; }
git -C "$dir/w" cat-file -e "HEAD:$file" 2>/dev/null || { echo "the wiki holds no file $file to delete" >&2; exit 1; }
git -C "$dir/w" ls-tree -z HEAD >"$dir/tree" || { echo "cannot list the wiki tree" >&2; exit 1; }
tree=$(tr '\000' '\n' <"$dir/tree" | f="$file" awk '{ n = $0; sub(/^[^\t]*\t/, "", n); if (n != ENVIRON["f"]) print }' | tr '\n' '\000' | git -C "$dir/w" mktree -z) || { echo "cannot remove $file from the wiki tree" >&2; exit 1; }
login=$(gh api --hostname <host> user --jq .login 2>"$dir/err") && [ -n "$login" ] || { echo "cannot look up the gh user on <host>: $(cat "$dir/err")" >&2; exit 1; }
commit=$(git -C "$dir/w" -c user.name="$login" -c user.email="$login@users.noreply.<host>" commit-tree "$tree" -p HEAD -m "publish" 2>"$dir/err") && git -C "$dir/w" update-ref HEAD "$commit" 2>"$dir/err" || { echo "git commit failed: $(cat "$dir/err")" >&2; exit 1; }
GIT_TERMINAL_PROMPT=0 git -C "$dir/w" -c credential.helper= -c credential.helper='!gh auth git-credential' push -q origin HEAD 2>"$dir/err" || { echo "git push failed: $(cat "$dir/err")" >&2; exit 1; }
```

Human-consumption first: shape pages around the audience, write in the language above, follow the outline.

## Degrade / switching

No `gh`, no `gh` login for `<host>`, or a wiki that cannot be cloned → the publishing step leaves every
page staged, reports why, and deletes nothing; a later run retries exactly the pages that did not land. The
in-repo docs are the record meanwhile. To move to a different knowledge base later, choose the knowledge base
again and replace this document with one for the new choice.
