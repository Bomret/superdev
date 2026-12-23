# 0341: The step agent registers its ship question, and its yes label counts typed

**Status:** Accepted

**Amended by:** [ADR 0345](0345-a-merge-approval-in-the-operators-own-words-is-recorded-with-transcript-proof.md),
which adds an approval in the operator's own words beside the fixed label.

**Amends:** [ADR 0338](0338-a-question-goes-on-the-card-only-when-it-fits-a-click.md), whose decision 5 has the ship
question name a typed `/superdev:ship <slug>` as the yes and records no typed reply equal to a yes label: the ship
question's registered yes label `Yes, ship it` now counts typed. [ADR 0334](0334-the-merge-is-the-one-enforced-act-and-no-hook-reads-command-text.md),
whose main loop registers the ship question and whose typed yes label counts on conducted runs only: the step agent
registers it, and the typed label counts on an attended run too.

**Context.** ADR 0334 records a yes to the ship question only after `scope.js consent pending` registered that
question. The main loop ran the registration, after a step agent ended `step: ship-question`. Late in long attended
runs it skipped the registration and asked the question in the Claude desktop app's next-step box, whose button
reaches Claude Code as a typed prompt. The consent hook recorded a typed prompt equal to the yes label on conducted
runs only, so the operator's yes recorded nothing and the operator was asked again.

**Decision.**

- **The step agent registers.** Every step agent that ends `step: ship-question` runs `consent pending` itself, just
  before the marker, with the marker's question line, the fixed yes label `Yes, ship it`, and `--session` naming the
  main session. The main loop registers nothing and asks the marker's question unchanged.
- **The pending record names its session.** `consent record` records a typed prompt as a yes on an attended run when
  the prompt, trimmed, equals the pending yes label, the prompt comes from the session the pending record names, and
  that session's transcript shows the prompt as a typed entry written since the question was registered. Where one
  session holds pending questions on several runs, only the newest answers. A conducted run keeps its run-lock check.
- **One fixed label.** `Yes, ship it` fits a card option and a next-step box button whole, and the operator can type
  it. The question text names the scope and the pull request.

The model still never writes the consent record: the hook does, from what Claude Code received (ADR 0334).

**Considered options.**

- **The model writes the consent record from the operator's words, and the hook goes.** Lost: the merge verb would
  check a record the model wrote (ADR 0334's own rejected option), and the failure was a skipped prose step, which
  the model would still have to follow.
- **A typed yes label from any session, where exactly one run's pending label matches.** Lost: a matching message in
  an unrelated session would grant the merge.
- **A yes label each step words itself.** Lost: each step agent would word the label itself, and the consent hook
  would match a label that varies per step.
