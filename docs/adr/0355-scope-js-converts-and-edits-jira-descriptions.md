# 0355: scope.js converts and edits Jira descriptions

**Status:** Accepted

**Amends:** [ADR 0206](0206-the-anchor-receives-ticks-from-the-review-on.md), whose anchor sync costs one store tick
call for each differing line.

**Context.** Jira holds an issue description as Atlassian Document Format (ADF), a JSON tree. The Jira seed describes
the edits of that tree as `jq` programs, and no shipped code converts Markdown to ADF. Sessions in adopter repositories
therefore write throwaway converters and sync scripts. Those lose untagged lines, inline code, and lines whose text holds
a dash. The target architecture places backend specifics in the seeds.

**Decision.** The ADF code lives in `plugin/lib/`, behind `scope.js` verbs, as the module *lib: store formats*.

1. One verb converts Markdown to ADF, for a new issue and for a comment. Another converts ADF to Markdown, for reading.
2. An edit of an existing description works on the ADF tree and changes only the paragraphs it targets. No edit converts
   a description to Markdown and back, because that loses mentions, panels, and attachments a person added.
3. `dod-line` and `dod-tags` read and write an ADF body themselves.
4. The anchor sync is one verb, `dod-sync`, on every store. It writes all differing lines in one store edit.

**Considered options.**

- *Ready `jq` programs in the Jira seed.* It keeps the target architecture unchanged. It lost because no test runs over
  a seed's program, and because a correction reaches a repository only through a new run of `/superdev:setup`.
- *`dod-sync` on Jira alone.* It leaves GitHub and Forgejo untouched. It lost because the same operation would then have
  two procedures.

**Consequences.** A Jira fix reaches every adopter with a plugin upgrade. The seeds keep the store's calls and name no
script (ADR 0348), so the generic contracts state the verbs.
