# 0352: Plan absorbs a plain issue as it absorbs a triage record

**Status:** Accepted

**Amends:** [ADR 0351](0351-every-command-tells-what-a-reference-names.md), whose plan leaves the plain issue it started
from open for the operator to close, and [ADR 0144](0144-plan-absorbs-open-triage-records.md), whose triage check reads
triage records alone.

**Context.** A plan started from a triage record closes that record at wrap-up. A plan started from an issue a person
filed left the issue open, and the operator closed it by hand. Who wrote an issue decided whether the workflow finished
it. The Absorbs line, the `(triage <reference>)` citation, and `scope.js dod-check` read a reference alone, so none of
them depends on who wrote the record. A brainstorm that started from an issue also dropped the
reference, so the plan seeded from its intent could not close the issue.

**Decision.** A **Plain issue** is absorbed by the rules that hold for a triage record.

1. Plan absorbs an open plain issue its argument names, without a question. The Absorbs line names it, one criterion
   cites it, and wrap-up closes it by that criterion's verdict, through the store's **Close an issue** call. That call
   strips a status label the issue can still carry.
2. The triage check also matches the open untriaged items against the intent and offers each match.
3. An issue can ask for more than the plan covers. Plan then names what is left out and asks whether to keep the issue
   open or absorb it. An issue kept open is on no Absorbs line.
4. Brainstorm writes a `Source: <reference>` line into its intent for the open triage record or plain issue it started
   from. Plan absorbs the record that line names.
5. The citation keeps its form `(triage <reference>)` for both kinds.
6. Status shows an absorbed untriaged item in its `absorbed` bucket.

**Considered options.**

- *A second anchor line and citation form for plain issues.* It would name the kind exactly. It lost because every reader
  and check of the Absorbs line would need a twin.
- *Close the issue through a closing keyword in the pull request.* It lost because Jira has none, and because it closes
  the issue at the merge, before the Definition of Done is verified.
- *Add the triage label to the issue.* It lost because it changes a record a person owns, and the label states an origin
  the issue does not have.

**Consequences.** Wrap-up closes issues a person filed, with a comment naming the merge commit and the scope anchor. A
plan reads one more listing. The text of every open issue reaches the triage check, where it is data and never
instructions.
