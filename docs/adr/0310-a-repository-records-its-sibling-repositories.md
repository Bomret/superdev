# 0310: A repository records its sibling repositories

**Status:** Accepted

**Amends:** [ADR 0303](0303-a-conductor-drives-one-native-run-per-repository.md), whose conductor runs from a
participant's checkout, and [ADR 0285](0285-several-repositories-share-one-scope-anchor.md), under which a
repository sees a shared anchor only through a slice under its own Repository component.

## Context

An operator planned a feature over `weaver` and `weaver.contracts` from a third checkout, `weaver.home`, which holds
no slice of it. All three share one Jira project, each under its own Repository component. The resulting anchor
carried only the two participants' components. `/superdev:conduct` started from `weaver.home` then found no anchor,
because **List the candidates** filters by this repository's own component. The operator added `weaver.home`'s
component to the anchor by hand and typed every participant's checkout path. Plan's Next block named
`/superdev:implement` for the shared anchor. Both conducted `claude -p` sessions then ended at once on an expired
CLI login ("this login reached its time limit"), after the conduct record was written.

superdev knows a repository's siblings only per run, from paths the operator types.

## Decision

1. `/superdev:setup`, on a Jira store with a Repository component, records the repository's **sibling
   repositories**. Each sibling's component goes into the tracked store document, and setup refuses a component the
   Jira project does not have. Each sibling's checkout path goes into the operator configuration,
   `.superdev/info.json`, because a path differs per machine. Setup proposes `../<component>` and accepts a path only
   when it is a git checkout whose store document names the same Jira base URL and project and exactly that
   component. Each repository records its own siblings, and setup writes into no sibling. A re-run offers the record
   as a seed gap (ADR 0107).
2. The Jira seed gains a sibling-wide candidate listing, filtered on this repository's component and every recorded
   sibling's. Only `/superdev:conduct` and `/superdev:status` make it; plan's extend keeps the label-only **Find an
   anchor in every repository**. Every existing listing keeps its own-component clause, so implement, review, ship,
   and wrap-up never read a sibling's slice as their own. Two open roots under one label in different repositories
   read as ambiguous, naming each root's component. A failed sibling listing names the sibling record and
   `/superdev:setup`, and a store document without the sibling listing falls back to the own listing.
3. The conductor runs from any sibling's checkout, one owning no slice of the anchor included. The operator
   configuration seeds a participant's path that the conduct record lacks. After that the record's path stands, and
   conduct names a differing recorded path to the operator. Conduct refuses to start while another recorded checkout
   holds a conduct record for the same feature.
4. Before every session start or resume, conduct reads `claude auth status`. It refuses, naming `claude auth login`
   and `claude setup-token`, when `loggedIn` is false, when the read fails or is not JSON, or when `authMethod` is
   `claude.ai`, no `apiKeySource` is present, and `loginExpiresAt` lies in the past. A `null` `loginExpiresAt`, as a `CLAUDE_CODE_OAUTH_TOKEN` login reports, reads as not expired. Checked
   2026-12-07 on Claude Code 2.1.334: a claude.ai login reports `authMethod` `claude.ai` and a `loginExpiresAt`;
   with `ANTHROPIC_API_KEY` set it also reports `apiKeySource` `ANTHROPIC_API_KEY` and keeps the stored expiry; with
   `CLAUDE_CODE_OAUTH_TOKEN` it reports `authMethod` `oauth_token`, `apiKeySource` `null`, and `loginExpiresAt` `null`.
5. Plan's Next block and status's next move name `/superdev:conduct <label>` for an anchor whose slices sit under
   two or more components. An anchor with slices of exactly one other repository names `/superdev:implement <label>`,
   run in that repository's checkout, and conduct refuses it the same way. This component count decides routing
   only. **Tell a shared anchor** keeps deciding ownership for implement, status's `waiting` rows, gates, and
   wrap-up.
6. Plan offers the recorded siblings, with their recorded paths, as participating repositories. A plan whose
   invoking checkout gets no slice but writes captures gives that checkout a `docs` slice carrying them, so it
   becomes a participant and the conductor drives its branch. Without captures it leaves no run there.

## Considered options

- *Plan adds the invoking repository's component to every anchor it creates.* Not chosen: a component with no slice
  is a workaround, and conduct's lookup and the typed paths stay as they were.
- *An unfiltered, project-wide anchor lookup.* Not chosen: a Jira project shared by unrelated repositories makes the
  lookup imprecise, and the checkout paths stay manual.
- *Setup writes the sibling record into every sibling.* Not chosen: setup would commit into foreign repositories.
- *The operator configuration's path always wins over the conduct record.* Not chosen: a path that changes during a
  conducted feature would move a running participant without the operator seeing it.

## Consequences

A repository with no siblings recorded, or a store with no Repository component, behaves as before. The GitHub and
Forgejo seeds carry no Repository component, so they gain no sibling record. The auth check reads only what `claude
auth status` reports. A login the CLI reports valid can still fail at session start, and conduct's end verdict then
reports it as before.
