# 0340: Plan cuts large work into a chain of features

**Status:** Accepted

**Context.** A scope ends in one pull request (ADR 0083). On a large scope that pull request is too large for its
human reviewer to review meaningfully, although every slice passed its own review. Finished slices also wait on the
scope branch until the whole scope is done, so they reach `main` late. The way around both, several features linked
by an **Anchor dependency**, costs one plan interview per feature and splits the shared Definition of Done by hand.

**Decision.** `/superdev:plan` may cut a new, single-repository, multi-slice plan into a **Chain** at its breakdown.

- **The cut is judged, never counted.** Plan proposes cut lines along the slice DAG with a reason each, and the
  operator accepts, changes, or declines them at the existing approval. The first link is a set of slices that
  depends on no later slice, and it keeps at least one Definition-of-Done criterion of its own.
- **Only the first link gets a scope.** It is planned as an ordinary feature: anchor, Definition of Done, slices,
  scope branch, and scopetree. Its `Reachable:` and release-risk lines are pinned for it alone.
- **Every later link is an intent record.** It carries brainstorm's intent sections, the criteria moved to it, the cut
  slices' titles as a starting cut, and a **Predecessor line**. A criterion goes to the latest link holding a slice
  it is tagged with, and a `scope` or `docs` criterion and the whole-feature `Reachable:` line go to the last link.
- **The predecessor check advises.** A plan seeded from a link record judges its predecessor with the store's
  anchor-state rules, and recommends waiting while it is open. A predecessor that is an intent record resolves through
  the fixed `Planned: <anchor reference> (<scope name>)` line that settling a seeded record posts. Every reference is written in the store's own form.
- **Abandon names the waiting links.** Abandoning an anchor lists the open link records whose Predecessor line names
  it or an intent record its Intent line names, and closes none.

**Considered options.**

- *Later links as scope anchors with a Definition of Done, planned through extend.* It lost because that Definition of
  Done is written before its predecessor changes the code: its tags, its `dod-check --plan` lines, and its captures go
  stale, and an abandoned predecessor strands it. Deferred until a way to write it late exists.
- *Tranches, several pull requests under one anchor.* It lost because it reopens ADR 0083's single Definition of Done
  and the once-per-scope stage machine, ship's pinned head, and the once-cut scope branch (ADR 0028). Deferred.
- *Stacked pull requests.* It lost because nothing lands on `main` early, and it is hard to keep code-host-neutral.
  Deferred.
- *A review aid in the one pull request's body.* It lost because the diff stays as large and the integration latency
  stays. Deferred.
- *A `**Next link:**` line that settling rewrites on the successor record.* It lost to the `Planned:` comment, which
  needs no write to another record and mirrors abandon's fixed `Abandoned:` form.
- *A hard ordering gate.* It lost because the operator may know the predecessor's merged code is not in the way.
  Deferred.

**Consequences.** A chain is several features, so ship, verify-ship, wrap-up, extend, the ledger stages, and the
Anchor dependency stay unchanged, and `/superdev:status` shows each later link as `intent`. Every later link still
runs a full plan interview, derive pass, and readiness check: the chain saves writing the later intents by hand and
keeps each pull request small. A link cut again into a chain of its own leaves its successor checking only the first
anchor of that sub-chain. Captures written during the cutting interview merge with the first link.
