## Slice 01 — the afk record (#751)

- Module `plugin/lib/afk-record.js` exports `{ verbAfk }`. Record file `<main working tree>/.superdev/afk/record.json`: `{status, mode, version, filter?, anchors:[{key,label,state,session?,reason?}]}`, strictly validated on every read; a damaged record refuses every subverb with `afk: <file> is damaged (<why>); ...`.
- `scope.js afk init --mode <auto|acceptEdits|default> --version <v> [--filter <f>] --anchor <key>:<type>/<slug> …` prints nothing on success. A key holds no `:` and no whitespace.
- `scope.js afk get` prints `absent`, or `status <running|ended>`, `mode <m>`, `version <v>`, optional `filter <f>`, and one `anchor <key> <label> <state> <session|-> <reason|->` line per anchor.
- `scope.js afk anchor <key> --state <pending|running|closed|blocked|failed|waiting> [--session <uuid>] [--reason <line>]` prints nothing. Every call REPLACES the anchor's session and reason: omitting `--session` or `--reason` clears it (open Minor; pass `--session` on every write that should keep it). Session stored lowercase.
- `scope.js afk end` prints nothing; refuses with no record.
- `scope.js afk consent <scope> --session <uuid>` prints `consent` or `none`; a malformed session or scope prints `none`; a missing `--session` or `<scope>` refuses.
- No `--root`; `afk` is in scope-trace's read-only verb set and stays out of `writtenRoot`.

## Slice 02 — the unattended-deploy opt-in (#750)

- `scope.js config unattended-deploy [--at <commit>]` prints `allowed` or `absent`; refuses as `config posture` does (unreadable document, unheld commit).
- The opt-in line is `Unattended deploy: allowed` or `` Unattended deploy: `allowed` ``, matched by `^Unattended deploy:\s*`?allowed`?\s*$` (multiline); fenced lines count.
- The seed's rule is `### Unattended deploy` under `## Posture` in `plugin/references/deployment.md`.
- **Read point (operator decision 2026-12-05):** ship reads the opt-in on the base before the merge, the merge commit's FIRST PARENT (`--at <merge>^1`), never the merged tip, so a scope branch cannot grant itself the opt-in. INV-0228, ADR 0306 and the seed state this.

## Slice 03 — submit-pr and ship past the pull request (#753)

- `submit-pr` and `ship` gate their `--unattended` path on `scope.js afk consent <scope> --session ${CLAUDE_SESSION_ID}`; submit-pr starts `/superdev:ship <scope> --unattended` through the Skill tool only on `consent`.
- Ship: `## The afk start` section (standing answers decline; every refusal ends with `step clear` and blocks the anchor with a reason comment); §5 **The afk deploy gate** reads `config unattended-deploy` at `"<merge-commit-sha>^1"` AND at `merge-base <tested-head> <merge-commit-sha>`, deploying only when both print `allowed`. An afk start passes `--unattended` to the verify-ship / wrap-up start.
- `scope-mode.md` `## Unattended` has a **Where it ends** paragraph: an unattended run ends at submit-pr unless afk consent covers its scope.
- Drift `past-pr-skills`: every submit-pr line starting `/superdev:ship` with `--unattended` must name `scope.js afk consent`. `NO_UNATTENDED_SKILLS` (verify-ship, wrap-up) is untouched — slice 04's.

## Slice 04 — verify-ship and wrap-up close an afk anchor (#754)

- verify-ship and wrap-up each carry an **An `--unattended` argument.** paragraph (after **A `--conducted` argument.**) gating the unattended start on `scope.js afk consent <scope> --session ${CLAUDE_SESSION_ID}`, refusing before any write on `none`, and a `## The afk start` section of standing answers.
- verify-ship under afk: the anchor is blocked (naming `/superdev:plan`) only when `scope.js route` answers repair at §6; every other exit leaves it open and unblocked with the reason in the report; the settled exit starts wrap-up with `--unattended`. It writes no afk-record state.
- wrap-up under afk: a `contained` scope branch is deleted locally and on the remote; unresolved entries and absorbed `accepted:` triage records stay open.
- Drift `past-pr-skills`: `AFK_GATED_SKILLS` (verify-ship, wrap-up) — a file naming `--unattended` needs the paragraph whose opening line matches `AFK_CONSENT_VERB`.

## Slice 05 — the afk command (#752)

- `plugin/skills/afk/SKILL.md`: operator-typed `/superdev:afk [<label filter>]`, `disable-model-invocation: true`; refuses `--unattended` and `--conducted`.
- Child start: prompt `/superdev:implement <label> --unattended`, `cd '<main>' && claude -p --session-id '<uuid>' --output-format json --permission-mode <mode>`; every `afk anchor` write passes `--session` again.
- Installed version: `version` of the `superdev@superdev` entry in `claude plugin list --json`, read before every start and compared with the record (open Minor: entry choice and the installPath claim).
- Drift `conduct-permission-modes` covers conduct and afk through `HEADLESS_DRIVER_SKILLS` in `prose-avoid.js`.
