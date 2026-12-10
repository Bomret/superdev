# 0327: A Jira transition is resolved by its target status

**Status:** Accepted

## Context

The Jira slice-store seed recorded one transition id per lifecycle status, read once at setup from one issue's
`GET /rest/api/3/issue/<key>/transitions`. A project's workflow scheme can associate its work types with different
workflows ([Configure workflow schemes](https://support.atlassian.com/jira-cloud-administration/docs/configure-workflow-schemes/),
checked 2026-12-10), so the anchor type, the slice types, and the record type can each move through a workflow of
their own. That a transition id is scoped to its workflow is an assumption this ADR does not verify. Under it, one
recorded id fits some issues and not others, and the seed defined no outcome for an id the issue's workflow lacks.
The decision below holds whether or not the assumption does.

## Decision

The Jira store document records a **status name** per lifecycle status. **Perform a transition** reads the issue's own
`GET /rest/api/3/issue/<key>/transitions` and takes the transition whose `to.name` equals the mapped status. An issue
already in that status needs no transition. No matching transition is a failed transition, reported naming the issue
and the status. `/superdev:setup`'s status map records status names for Jira.

## Why

The issue's own transition list is the one answer that holds for every workflow scheme, and it follows a scheme
change without a setup re-run.

## Considered options

- **One id column per issue-type role.** Saves one read per transition. Rejected: setup must read every role's
  workflow, and a later scheme change breaks the recorded ids again.

## Consequences

Every status move on Jira costs one extra read. An existing Jira store document that records ids receives the
status-name rule through setup's seed-gap offer.
