# 0368: Jira anchors carry one run-state section per repository

**Status:** Accepted

**Amends:** [ADR 0042](0042-run-state-is-mirrored-to-the-scope-anchor.md), which makes every Jira store snapshot-less.
[ADR 0285](0285-several-repositories-share-one-scope-anchor.md), under which no two repositories publish a snapshot to
one anchor. [ADR 0356](0356-a-plan-is-revised-until-its-pull-request-opens.md), under which no verb reads the history of
plan revisions in an Atlassian Document Format (ADF) body.
[ADR 0110](0110-the-local-file-slice-store-is-removed.md) and
[ADR 0124](0124-a-failed-verification-is-repaired-by-its-own-fix-feature.md), whose dated amendments state that every Jira
store is snapshot-less.

**Context.** ADR 0042 states that ADF has no node for the heading or the fence markers a snapshot needs. ADF has both a
`heading` and a `codeBlock` node. A run on a Jira anchor publishes nothing, so another machine cannot resume it (#1129).
The repositories of one Jira project can share an anchor, and each runs its own scope there under the same Scope name
(#1242).

Verified 2027-01-01 on a live Jira Cloud instance, through `/rest/api/3`:

- The text of a `codeBlock` node reads back unchanged after a create and after an edit, and every other node stays equal.
- A description that holds one `codeBlock` is accepted at 65409 characters of text. At 65546 Jira refuses the whole write
  with `400` and `CONTENT_LIMIT_EXCEEDED`.

**Decision.** A Jira anchor carries the snapshot in its description, as a level-2 heading and one `codeBlock` node. The
text of that node is the payload the Markdown stores hold, markers included.

1. A repository with a Repository component names its section `Run state (<component>)`, on a shared and on an unshared
   anchor. A repository without one names it `Run state`.
2. A repository reads and writes its own section alone.
3. The verbs that read or write the published state take an ADF document as they take Markdown. The comparison of plan
   revisions holds on both forms.

**Considered options.**

- *An issue entity property.* It needs no edit of the description. It lost because it holds 32768 bytes, about half of
  what a description takes. A person who reads the issue is also not shown it in any documented place.
- *A snapshot on unshared anchors alone.* It keeps one section per anchor. It lost because an anchor can become shared
  while a run is live. Every read and write would first ask whether the anchor is shared. A run on a shared anchor would
  also stay bound to one machine.

**Consequences.** The snapshots of all repositories on one anchor share the size limit of its description. Two
repositories that write at the same moment can lose one of the two edits, as with every edit of an anchor body. The next
publish of the repository that lost its edit writes its section again.
