---
name: sweep
description: Sweep a repository across code, docs, tests, and config into one merged, ranked report and a single plan-ready intent record. Read-only on the repository.
argument-hint: "[path]"
---

# superdev sweep

## Role and terms

Applies to every start. You chain four read-only surfaces into one **sweep** of a whole tree, and turn what they find into one plan-ready intent. You report findings and apply none of them.

- **The swept path**: `$ARGUMENTS` read as a path, or `.`, the whole repository, when it is absent.
- **A leg**: one of the four surfaces §2 invokes. Each runs in the **chained posture**: it returns its findings and writes nothing.
- **A fact**: a finding checkable against the repository with no room for disagreement. §3 lists which findings are facts.
- **A judgment**: a call about what is worth acting on. §3 lists which findings are judgments.
- **The intent file**: `.superdev/brainstorm/sweep-<date>-<swept-slug>.md`. `<swept-slug>` is the path argument with each `/` turned into `-`, or `all` when the swept path is `.`.

**Cited sections.** Applies to every cited `## <heading>` section of a document. Read it with `node "${CLAUDE_PLUGIN_ROOT}/scripts/scope.js" section <path>` and the heading on stdin through a quoted heredoc. A repository document an older seed wrote can lack a cited heading, and `section` then refuses: find the cited call by its bold name in that document, and name `/superdev:setup` in the run's report, whose re-run offers the missing section.

## Read-only on the repository

Applies to every start. Your only writes are the intent file under `.superdev/brainstorm/` and the intent record §5 hands it off as. You change no tracked file, the `.gitignore` included.

## The closing message

Applies to every message this command ends on. Close it per `${CLAUDE_PLUGIN_ROOT}/references/response-shapes.md`'s `## The Next block` and `## The chain start`.

## 1. Derive the swept set

**The path.** Applies to every start.

- **The path does not exist** → name it and stop. Dispatch nobody.
- **The path exists and holds no files** → say there is nothing to sweep and dispatch nobody.
- **The path exists and holds one or more files** → proceed. A single file is a valid swept set.

**The swept-set statement.** Applies before any dispatch. State the swept path, or "the whole repository", and how each leg reads it, per the table below.

| Leg | What it reads |
|---|---|
| Code | The swept path as standing code, the whole tree at `HEAD`, on a **clean** path. A path carrying commits against base, or uncommitted changes on it, makes `/superdev:review` review that diff instead; say so when it applies. |
| Tests | The swept path narrows the cost audit's test set and the gap audit's source set. The gap audit still searches the repository's whole test-file list. |
| Docs | Its own fixed set, the doc tree and the live pages a remote knowledge base's outline names, whatever the path. |
| Config | Its own fixed set, `docs/agents/*.md`, the root files' Agent skills block, and the retired file and directories `check` names, whatever the path, small and read whole: it is `exempt` from the size caution and from §3's reconciliation. |

**Size caution.** Applies before any dispatch. Glance at the file count under the swept path (`git ls-files -- <path>`, or the whole tree for `.`). Where one pass over any leg would likely miss things, a judgment call and no line count, say so beside the swept-set statement, name per leg what likely goes unread (which subtrees, roughly how much), and point at the path argument for a narrower sweep next time. Proceed with the sweep either way. The caution is a forecast: §3's reconciled swept-set statement checks it against what each leg reports.

## 2. Dispatch the four legs

**The legs.** Applies once §1 proceeds. Invoke each leg with the Skill tool, in the chained posture. `<path>` is the swept path.

| Leg | Invocation |
|---|---|
| Code | `/superdev:review <path> --chained` |
| Docs | `/superdev:document audit --chained` |
| Tests | `/superdev:review-tests <path> --chained` |
| Config | `/superdev:setup check` |

**A degraded leg.** Applies to a leg dispatch the permission classifier denies, or a leg whose own report names its pass degraded. Name that leg **degraded** in §3's report with the reason it gives, the classifier's refusal or the leg's own stated cause, and continue with the remaining legs. Apply `${CLAUDE_PLUGIN_ROOT}/references/scope-findings.md`'s `## Degraded passes` report half only, and write no ledger entry: this command holds no run root.

**An empty leg.** Applies to a leg that finds nothing to report, returns no `not checked:` line, and whose Unread line reads `none`, or the config leg with no finding. It is no degraded pass: it contributes an empty section in §3, and the sweep continues. A leg with no findings that has unread paths or a `not checked:` line is no empty leg: its section says no finding was found in what it read.

## 3. Merge and rank, attributed by leg

**The report.** Applies once every leg has resolved. Write one report with one section per leg, each naming the command that produced it:

```
### Code — /superdev:review --chained
[relayed verbatim, or "(none)" / "(no finding in what was read)" / "(degraded — <reason>)"]

### Docs — /superdev:document audit --chained
[the reader's findings, most-severe-first, or "(none)" / "(no finding in what was read)" / "(degraded — <reason>)", then each "not checked:" line]

### Tests — /superdev:review-tests --chained
[the cost findings and the gap findings, each ranked and fact/judgment labelled, then the observations, or "(none)" / "(no finding in what was read)" / "(degraded — <reason>)"]

### Config — /superdev:setup check
[the per-document verdicts, seed gaps, extra sections, retired file, named directories, block findings, and tool names left, or "(none)" / "(degraded — <reason>)"]

### Swept set, reconciled
| Leg | Its set | Forecast | Reported unread | Unread, not forecast | Forecast, but read |
[one row per leg, then one narrowing pointer per unread path]
```

`(none)` marks an empty leg only (§2's **An empty leg**).

**The size notes.** Applies to every size note a leg returns (`${CLAUDE_PLUGIN_ROOT}/references/dispatch-sizing.md`'s `## The note`). Print it unchanged as the last lines of that leg's section, an empty leg's included. It is neither a fact nor a judgment, and the intent carries none.

**The reconciled swept-set statement.** Applies to every report, **Nothing survives** included. Reconcile §1's size caution against what each leg reported, one row per leg against that leg's own set. Re-dispatch nothing: the statement only reports.

- **Its set.** Code: the diff it reviewed on a non-clean path, otherwise the swept path at `HEAD`. Docs: its fixed doc tree and the live knowledge-base pages. Tests: the narrowed test set and the source set its gap batches come from. Config: its fixed set. Say where a leg's set differs from the swept path.
- **Forecast.** What §1's size caution named for that leg, or `nothing forecast`.
- **Reported unread.** The leg's returned `Unread:` line: `none`, the paths it left unread, or `not run — <reason>`. A leg whose return carries no such line reads `not reported`, never `none`. A degraded leg reads `degraded`, followed by the `Unread:` line its inline fallback returned where it returned one, and the config leg reads `exempt`.
- **Both directions.** Applies to a leg whose line reads `none` or names paths. Name the paths it reported unread that its forecast missed, and the forecast subtrees it did read.
- **No evidence of what was read.** Applies to a leg whose line reads `not reported`, `not run`, or `degraded` with no fallback line. Both comparison columns read `unknown`, and no forecast subtree is named as read. A degraded leg whose inline fallback returned its own `Unread:` line is compared by that line, as **Both directions** states.
- **A narrowing pointer.** Group the unread paths by their nearest directory where loose files went unread. For each group, name a narrower `/superdev:sweep <path>` where that re-run narrows the leg that left it unread: the code leg and the tests leg. For the docs leg, whose set no path narrows, say that no narrower re-run exists.

**Fact and judgment.** Applies to every finding in the report. Sort it by the table below. Facts go straight to §5's intent with no operator confirmation, and judgments go to §4.

| Leg | Facts | Judgments |
|---|---|---|
| Code | none | every finding |
| Docs | every finding but a `clarity:` one | every `clarity:` finding |
| Tests | every dead-or-ignored-test finding | every other finding, every gap finding included |
| Config | every verdict that names a **drift** or an **absent** document, and every finding on the Agent skills block or a tool name | every seed gap, extra section, retired file, and named directory |

A finding the config leg lists as `recorded` is a recorded seed deviation and is neither.

**The route of a config judgment.** Applies to each judgment below in the report. Name its route beside it.

- **A seed gap, an offered extra section, or a retired file** → a `/superdev:setup` re-run, which offers it.
- **A named directory** → the move by hand to the place the config leg names.
- **An unreadable extra section, or a directory or symbolic link at `.superdev/afk-blocks`** → a fix by hand. The config leg reports it without an offer.

**One block finding.** Applies to a disagreement between the Agent skills block and its document that the Docs and the Config leg both report. It is one finding: list it once, under Config, with both values, and leave it out of the Docs section and of §5's Docs facts.

**Observations.** Applies to every observation a leg returns with its findings, a defect outside that leg's audit. It is neither a fact nor a judgment, and §4 puts none of them to the operator. §5 carries each one into the intent.

**The ranking.** Applies to the merged judgments. Rank them highest-impact first across all legs: a Critical code finding outranks a minor test-cost one, and an untested trust boundary outranks an untested internal helper. Where two are comparably severe, say so instead of forcing an order.

## 4. Put the judgments to the operator

**No judgments.** Applies when no leg produced a judgment. Skip to §5 with the facts alone, which may also be none.

**The agreement round.** Applies when there is at least one judgment. Put every ranked judgment to the operator, in rank order. This command has no `--unattended` mode, so an operator is always there to answer.

- **The form.** Ask per `${CLAUDE_PLUGIN_ROOT}/references/question-form.md`. Keep the rank order across questions and calls in either form, and keep a "comparably severe" note with its pair.
- **On a card.** Ask multi-select questions of 2 to 4 judgments each, up to 4 questions per call, in as many calls as it takes.
- **In prose.** List every judgment as one numbered line in rank order, and ask for the numbers the operator disagrees with, or `none`.
- **The partition.** On a card, fill each question with 4 judgments. Where that would leave the last question one judgment, the last two questions take 3 and 2, so 5 judgments ask 3 + 2. No question offers a single option.
- **A lone judgment.** Only one judgment overall → ask one single-select question, agree or disagree, whose text states what each answer means.
- **The options.** Each option names exactly one judgment, by a short label of its leg and location, unique within its question. Finding ids do not exist until §5 writes the intent (`${CLAUDE_PLUGIN_ROOT}/references/intent-handoff.md`'s `## Finding ids`).
- **The meaning.** Every question says in its text that a picked judgment, a ticked box or a named number, means the operator disagrees with it. Every unpicked judgment joins the facts in §5's intent, and every picked one is dropped. A lone judgment the operator disagrees with is dropped too.
- **An unanswered question.** A declined or cancelled card, or a prose reply that names neither numbers nor `none`, leaves its questions unanswered. Each of their judgments reaches the intent labelled `unanswered`.
- **A free-text answer** → carry it with the judgment it names into the intent. Free text that names no single judgment is carried with every judgment of its question.

## 5. Hand off to plan

**Nothing survives.** Applies when no fact, no surviving judgment, and no observation remain across every leg. Say so, keep §3's reconciled swept-set statement and its narrowing pointers in the report, and write no file. The Next block names no `/superdev:plan` command and says no command follows.

**The intent.** Applies otherwise. Write the intent file, opening with YAML frontmatter `status: ready`, and take the next free name with a `-2` or `-3` suffix when the name is taken. Hand it off as an intent record by `${CLAUDE_PLUGIN_ROOT}/references/intent-handoff.md`, so two sweeps of one swept set on one day leave two records. Word it under `${CLAUDE_PLUGIN_ROOT}/references/neutral-text.md`'s `## The rule`.

- Carry §3's reconciled swept-set statement, and each narrowing pointer as the narrower path a further sweep would cover, the command itself staying in the report.
- Carry each fact with its leg and location.
- Carry each surviving judgment with its leg and location, each `unanswered` one labelled as such, and each with any free-text answer §4 got for it.
- Carry each surviving config judgment with its route in plain words: the configuration step has to run again, the command itself staying in the report, the directory's content has to move by hand, or the finding has to be fixed by hand.
- Carry every observation with its leg under a labelled `Observations` group.
- Name the degraded and empty legs as such.
- Give every finding and observation the intent carries, the tests leg's included, its finding id by `${CLAUDE_PLUGIN_ROOT}/references/intent-handoff.md`'s `## Finding ids`.

**An unignored `.superdev/`.** Applies when the intent is written and `.superdev/` is not in `.gitignore`. Name it in the report as non-blocking.

**The Next block.** Applies once the handoff ends. Name the intent record just written by its store reference:

```
/superdev:plan <record reference>
```

On the handoff's fallback, name the exact file instead, with the date, the slug, and any suffix substituted, and say in the report that the intent exists only in this checkout:

```
/superdev:plan .superdev/brainstorm/sweep-<date>-<swept-slug>.md
```
