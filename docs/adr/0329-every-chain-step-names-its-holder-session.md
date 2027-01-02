# 0329: Every chain step names its holder session

**Status:** Accepted

**Amended by:** [ADR 0373](0373-a-run-lock-names-the-session-of-the-last-ended-step.md), under
which an ended step leaves its session's id in the lock.

**Amends:** [ADR 0322](0322-a-lock-names-its-holder-session.md), under which only `/superdev:plan` recorded a holder.

**Context.** A run lock that names no holder is live while its mtime is under an hour old. Every trace record
refreshes that mtime (ADR 0220). Under ADR 0328 only `scope.js` writes the trace. A reviewer or doc-writer stretch with
no test run and no step write for an hour therefore reads as stale. A second `scope.js open` can then take the run over.

**Decision.** Every `step set` names the caller's session as the run lock's holder, as plan's pre-run lock does.
`step clear`, `step block`, or a stage write strips it. A step whose session `claude agents --json` lists reads live,
however long ago the trace last grew. A lock with no holder keeps ADR 0220's mtime rule.
