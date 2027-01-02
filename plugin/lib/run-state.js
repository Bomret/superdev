'use strict';

// run-state.js: the anchor's published snapshot of a ledger, rendered by `publish` and read back by `adopt` (ADR 0042, ADR 0368).

const fs = require('fs');
const path = require('path');
const { fail } = require('./refusal.js');
const { checkSliceId, SLICE_STATUSES, STAGES, APPENDED_HEADERS, headerRe, ledgerPath, readLines, splitLines, writeLines, getHeader, readBullets, refuseUnderRevision, tableRowIndexes, splitRow } = require('./ledger.js');
const { historyOf, compareHistories, otherPlan, carryAborted } = require('./revision-history.js');
const { readRecord } = require('./revision-record.js');
const { headingKeyOf, maskFencedLines, merge } = require('./md-sections.js');
const { validateLabel, STEPS } = require('./ledger-lifecycle.js');
const { checkDocsValue, checkPrValue, checkDeployValue } = require('./ledger-records.js');
const { tierRecord } = require('./tier.js');
const { checkDodWritten } = require('./dod-gate.js');
const { readOptionFile } = require('./dod-line.js');
const { scopesDirFor } = require('./main-work-tree.js');
const { SIDECAR, withRunLock, readSide, writeSide } = require('./run-digest.js');
const { readRunTrace, TRACE_FILE } = require('./trace-log.js');
const { checkPrototypeRecord } = require('./prototype-branch.js');
const { moveAside, setAside } = require('./review-log.js');
const { recordPending, clearPending } = require('./fetch-pending.js');
const { printable, readBack } = require('./printable.js');
const { takeOption, takeSwitch } = require('./options.js');
const { adfOrMarkdown } = require('./adf-paragraph.js');
const { runStateSection } = require('./adf-run-state.js');

// scope.js performs no store I/O here — slice-store I/O stays in-agent (ADR 0022). `publish`
// renders the ledger as a single run-state section of the anchor body it is given; `adopt` reverses that,
// reconstructing a ledger from a whole anchor body. The ledger stays the single source of truth; the snapshot is a
// mirror.
//
// The payload's boundary is marked, never inferred. Bounding it by heading structure — reading the
// section as ending at the next heading, the way kb-patch.js's merge() bounds a knowledge-base
// section — cannot be made correct: two fix cycles moved the failure between a bare `#`-led line
// inside the payload silently truncating it, and refusing whenever content past a heading still
// looked like ledger data, which made an unrelated table or a stray "**Degraded:**" mention
// elsewhere on the anchor permanently un-adoptable — a truncated ledger is itself a well-formed
// ledger, so nothing in the payload distinguishes the two cases. A marked boundary removes the
// question rather than answering it. The two markers alone bound the payload. In a Markdown body `adopt` disregards
// every heading, and in an ADF document a heading only finds the section (adf-run-state.js). The markers land in the
// slice store, so they name no tool (ADR 0343, INV-0269).
const RUN_STATE_OPEN = '<!-- scope-run-state -->';
const RUN_STATE_CLOSE = '<!-- /scope-run-state -->';

const isMarker = (line) => [RUN_STATE_OPEN, RUN_STATE_CLOSE].includes(line.trim());

// The ledger as the payload with its two markers: its `# Ledger — <slug>` title line dropped,
// every other byte — including the blank line that followed the title and the trailing blank line
// writeLines leaves — wrapped unchanged between the two markers. `published` is the history of plan revisions the anchor shows,
// whose aborted revisions the text keeps (`carryAborted`).
function markedText(ledger, published = []) {
  const lines = carryAborted(ledger, published);
  return [RUN_STATE_OPEN, ...lines.slice(1), RUN_STATE_CLOSE].join('\n');
}

const markdownSection = (text) => `## Run state\n${text}`;

// The Markdown section of the run at `root`, with no history to keep.
const publishText = (root) => markdownSection(markedText(readLines(root)));

// --- an anchor body (domain shape) has these members. Every reader and writer of the published state takes one.
// `markdown` is its form. `present` says whether it holds a run state of the caller's. `others` holds the quoted names of the
// run states of other repositories. `payload()` returns the ledger lines between the markers, or refuses. `publish(text)`
// returns the whole body with `text`, a payload with its markers, as its run state.

// The anchor body `raw`, Markdown or an ADF document, told apart by content. `component` names the caller's section of an ADF
// document (INV-0287). A Markdown body holds one run state, so a component is refused there. Where the caller's section is absent
// from a document, a root-level run-state block that no section owns is named on stderr.
function anchorBody(raw, verb, component) {
  if (component !== undefined && !component.trim()) fail(`${verb}: --component needs a component name`);
  const doc = adfOrMarkdown(raw, verb);
  if (!doc) {
    if (component !== undefined) fail(`${verb}: --component names a section of an ADF document, and the body is Markdown`);
    return { markdown: true, present: hasRunState(raw), others: [], payload: () => extractRunState(raw), publish: (text) => merge(raw, markdownSection(text)) };
  }
  const section = runStateSection(doc, component, isMarker);
  if (!section.present && section.unowned) process.stderr.write(`${verb}: the body holds a run-state block that no run-state section owns\n`);
  return {
    present: section.present,
    others: section.others,
    payload() {
      const lines = splitLines(section.text());
      const payload = payloadBetween(lines, lines);
      const closes = lines.filter((line) => line.trim() === RUN_STATE_CLOSE).length;
      if (closes > 1) fail(`anchor body carries "${RUN_STATE_CLOSE}" ${closes} times — where the run state ends cannot be resolved`);
      return payload;
    },
    publish(text) {
      section.replace(text);
      return JSON.stringify(doc);
    },
  };
}

// `anchorBody` for a verb that goes on where the body holds only run states of other repositories: it names them on stderr.
function readAnchorBody(raw, verb, component) {
  const body = anchorBody(raw, verb, component);
  if (!body.present && body.others.length) process.stderr.write(`${verb}: the body holds only ${body.others.join(', ')}\n`);
  return body;
}

// The history of plan revisions the anchor body `body` shows for the run on `branch`. It is empty where the body holds no state of that
// run, a closed run's, or one that no adopt and no follow can read, so a publish puts a damaged section right.
function publishedHistory(body, branch) {
  try {
    const payload = body.payload();
    return getHeader(payload, 'Stage') === 'closed' || getHeader(payload, 'Branch') !== branch ? [] : historyOf(payload);
  } catch (e) {
    if (!e.isRefusal) throw e;
    return [];
  }
}

// Refuses `verb` where the anchor `body` shows a plan revision, or an event of one, that the ledger `lines` at `root` lacks:
// this run is then the older one, and `unwritten` says what the refusal leaves unwritten (ADR 0356). Another plan of the
// standing revision counts too on a machine without its record, because only the machine that holds it changes the plan.
function newestHistory(verb, root, lines, body, unwritten) {
  const published = publishedHistory(body, getHeader(lines, 'Branch'));
  const mine = historyOf(lines);
  if (!['same', 'earlier'].includes(compareHistories(mine, published)) || (otherPlan(mine, published) && readRecord(root, lines) === null)) {
    fail(`${verb}: the anchor shows a plan revision, or a step of one, that this run does not hold; ${unwritten}, and the next start of a step follows the anchor`);
  }
}

// Takes `--component <name>` from `args`, the last option `verb` reads, and refuses every argument left.
function takeComponent(args, verb) {
  const component = takeOption(args, '--component', `${verb}: `);
  if (args.length) fail(`${verb}: unrecognized argument "${args[0]}"`);
  return component;
}

// Prints the anchor body `raw` with this run's state as its run-state section, the producer of the store's edit. An older state put
// over a newer one would end the revision for every machine that reads the anchor, so `newestHistory` refuses it. `--history-file` holds
// a second anchor body, the one a revision replaces with this one, whose history goes into the result too.
function verbPublish(root, args, raw) {
  const historyFile = takeOption(args, '--history-file', 'publish: ');
  const component = takeComponent(args, 'publish');
  const lines = readLines(root);
  const body = anchorBody(raw, 'publish', component);
  const bodies = [body];
  if (historyFile !== undefined) {
    bodies.push(readAnchorBody(readOptionFile('--history-file', historyFile), 'publish --history-file', component));
    noteDamage('publish --history-file', bodies[1]);
  }
  for (const b of bodies) newestHistory('publish', root, lines, b, 'nothing is published');
  process.stdout.write(publishInto(lines, ...bodies));
  if (component === undefined && !body.present && body.others.length) process.stderr.write(`publish: the body held only ${body.others.join(', ')}\n`);
}

// The anchor `body`, printed with the ledger `lines` as its run-state section. The text keeps the aborted revisions that it and the
// bodies `more` show.
function publishInto(lines, body, ...more) {
  for (const b of more) carryAborted(lines, publishedHistory(b, getHeader(lines, 'Branch')));
  return body.publish(markedText(lines, publishedHistory(body, getHeader(lines, 'Branch'))));
}

// Names on stderr why the run state of the anchor `body` is damaged, for a verb that goes on without it.
function noteDamage(verb, body) {
  if (!body.present) return;
  try {
    readPayload(body);
  } catch (e) {
    if (!e.isRefusal) throw e;
    process.stderr.write(`${verb}: the published state cannot be read: ${printable(e.message)}\n`);
  }
}

// Refuses `verb`, a write of verdicts onto the anchor `body` by the run at `root`, unless that run holds the anchor's newest plan. An
// older run, and one whose revision is not finished, can hold the verdict of a criterion the revision opened again. A run root with
// no ledger holds no plan, so it passes. A damaged run state goes to stderr and shows no plan
// revision to compare. An unfinished revision of the run still refuses.
function checkVerdictWrite(verb, root, body) {
  noteDamage(verb, body);
  if (!fs.existsSync(ledgerPath(root))) return;
  const lines = readLines(root);
  refuseUnderRevision(lines, verb);
  newestHistory(verb, root, lines, body, 'no verdict is written');
}

// The same check for a caller that names no run root: the branch the body publishes names the run, which stands under the main
// working tree of `cwd`. A body that names no branch passes, and any damage in it goes to stderr. A run with no root here
// passes too.
function checkTickedBody(verb, cwd, body) {
  let slug;
  try {
    slug = validateLabel(getHeader(body.payload(), 'Branch') || '').slug;
  } catch (e) {
    if (!e.isRefusal) throw e;
    return noteDamage(verb, body);
  }
  checkVerdictWrite(verb, path.join(scopesDirFor(cwd), slug), body);
}

// The payload between the two markers, out of a whole Markdown anchor body. Only the markers bound it —
// heading structure, and what the payload's own content looks like, play no part. The marker scan
// runs on maskFencedLines()'s output, so a marker shown inside a fenced illustrative example (an
// HTML comment renders invisibly, so a fence is the only way to show one to a human at all — a
// snippet in documentation, a snapshot quoted in an issue comment) is never read as the real payload
// boundary, and a body carrying only such a fenced example — no real markers anywhere — refuses as
// carrying no opening marker rather than silently adopting the example as live state. An unterminated
// fence refuses outright, the same posture kb-patch.js's own extractSection()/merge() take, rather
// than guess where it would have closed and risk masking a real marker past it. Refuses when the
// opening marker is missing, when it appears more than once (which payload to adopt cannot be
// resolved), when the closing marker is missing, or when no closing marker follows the opening one.
function extractRunState(body) {
  const lines = splitLines(body);
  return payloadBetween(lines, maskFencedLines(lines, 'anchor body', 'adopted'));
}

// The lines of `lines` between the two markers, which the scan looks for in `masked`, its parallel array.
function payloadBetween(lines, masked) {
  const openIdxs = [];
  const closeIdxs = [];
  masked.forEach((line, i) => {
    const t = line.trim();
    if (t === RUN_STATE_OPEN) openIdxs.push(i);
    else if (t === RUN_STATE_CLOSE) closeIdxs.push(i);
  });
  if (openIdxs.length === 0) fail(`anchor body carries no "${RUN_STATE_OPEN}" marker`);
  if (openIdxs.length > 1) {
    fail(`anchor body carries "${RUN_STATE_OPEN}" ${openIdxs.length} times — which run state to adopt cannot be resolved`);
  }
  if (closeIdxs.length === 0) fail(`anchor body carries no "${RUN_STATE_CLOSE}" marker`);
  const start = openIdxs[0];
  const end = closeIdxs.find((i) => i > start);
  if (end === undefined) {
    fail(`anchor body's "${RUN_STATE_CLOSE}" marker appears before its "${RUN_STATE_OPEN}" marker`);
  }
  return lines.slice(start + 1, end);
}

// Whether a Markdown anchor body carries the heading of a run state outside a fence. `hasRunState` decides for a body whose
// fence never closes.
const hasRunStateHeading = (body) => maskFencedLines(splitLines(body), 'anchor body', 'read').some((l) => headingKeyOf(l) === '## Run state');

// The payload validated against the schema this file already owns, and turned back into ledger
// lines. Pure — no filesystem access — so every refusal is reachable without a
// ledger on disk. `**Branch:**` is what the ledger heading is reconstructed from, so its absence is
// the one schema failure that matters (ADR 0042); `Stage` and the slice table get the same checks
// `stage set` and `slice` already apply.
function adoptLines(root, body, shipped = false) {
  const payload = body.payload();
  const { slug, stage } = checkHead(payload);
  const rootSlug = path.basename(root);
  if (rootSlug !== slug) fail(`run root "${rootSlug}" does not match the branch slug "${slug}" — refusing to adopt`);
  // `closed` is terminal (`## The stage never moves backwards`), and `shipped` is a stage
  // run-init.md stops at (a run awaiting wrap-up), and it rotates aside only `closed`. Plain `adopt` refuses both,
  // the same posture every other schema invariant here takes, rather than trust that its caller
  // always checks first. The `shipped` parameter is the `--shipped` opt-in: it adopts a `shipped`
  // payload and no other, for a command recreating a shipped original's missing run root
  // (shipped-run.md's `## Adopting a shipped original`, ADR 0124).
  if (shipped) {
    if (stage === null) fail('--shipped adopts only a run-state payload at stage "shipped", and this one carries no **Stage:** line');
    if (stage !== 'shipped') fail(`--shipped adopts only a run-state payload at stage "shipped", not "${stage}"`);
  } else if (stage === null) {
    fail(NO_STAGE);
  } else if (stage === 'shipped' || stage === 'closed') {
    fail(`run-state payload carries stage "${stage}" — a finished run has nothing to adopt`);
  }
  checkRecords(payload, slug);
  // A covered tip is never adopted: a run adopted on another machine takes one scope review there before ship merges
  // it, whatever the snapshot claims (ADR 0299, INV-0215). A suite waiver is never adopted either: an edit to the anchor's
  // body would open a merge (ADR 0349, INV-0274).
  return [`# Ledger — ${slug}`, ...payload.filter((l) => !headerRe('(Covered|Waived)').test(l))];
}

const NO_STAGE = 'the run-state payload carries no **Stage:** line — a ledger adopted without one could never move its stage';

// The slug of the branch and the stage the payload names, or null where it names no stage. Refuses a value no ledger writer wrote.
function checkHead(payload) {
  const branch = getHeader(payload, 'Branch');
  if (!branch) fail('the run-state payload carries no **Branch:** line — cannot reconstruct the ledger heading');
  const { slug } = validateLabel(branch);
  const stage = getHeader(payload, 'Stage');
  if (stage !== null && !STAGES.includes(stage)) fail(`run-state payload carries unknown stage "${stage}"`);
  const step = getHeader(payload, 'Step');
  if (step !== null && !STEPS.includes(step)) fail(`run-state payload carries unknown step "${step}"`);
  return { slug, stage };
}

// Refuses a slice table or a header record of the payload that the ledger's writers would not have written.
function checkRecords(payload, slug) {
  const sliceIds = [];
  for (const i of tableRowIndexes(payload)) {
    const cells = splitRow(payload[i]);
    if (cells.length !== 7) fail('run-state payload carries a slice row without the 7 ledger columns');
    const id = checkSliceId(cells[0]);
    if (!SLICE_STATUSES.includes(cells[5])) fail(`run-state payload's slice row "${id}" has unknown status "${cells[5]}" (${SLICE_STATUSES.join(', ')})`);
    if (sliceIds.includes(id)) fail(`run-state payload names slice id "${id}" in more than one row`);
    sliceIds.push(id);
  }
  // The writers' own value rules, applied to each header's raw text before getHeader's token normalization, and a header line
  // the ledger's writers would never write twice.
  for (const name of [...APPENDED_HEADERS, 'Degraded', 'Unresolved', 'Deferred', 'Related', 'Minors', 'Docs owed']) {
    if (payload.filter((l) => headerRe(name).test(l)).length > 1) fail(`run-state payload carries more than one **${name}:** line`);
  }
  const raw = (name) => { const m = payload.map((l) => l.match(headerRe(name))).find(Boolean); return m ? m[1].trim() : null; };
  if (raw('Revision') && Number.isNaN(Date.parse(raw('Revision')))) fail('run-state payload\'s **Revision:** line holds no time');
  historyOf(payload);
  if (raw('Revised') && raw('Revised').split(', ').some((id) => !sliceIds.includes(id))) fail('run-state payload\'s **Revised:** line names an id its slice table does not hold');
  if (raw('Built at lite') !== null && raw('Built at lite').split(', ').some((id) => !sliceIds.includes(id))) fail('run-state payload\'s **Built at lite:** line names an id its slice table does not hold');
  const tier = tierRecord(payload);
  if (tier.fault && !tier.absent && !tier.unjudged) fail(`run-state payload: ${tier.fault}`);
  if (raw('PR')) checkPrValue(raw('PR'));
  if (raw('Docs')) checkDocsValue(raw('Docs'));
  if (raw('Deploy')) checkDeployValue(raw('Deploy'));
  // A `**Minors:**` bullet names a slice by id (`minors add` enforces it). The anchor body is editable by anyone
  // with issue access and the controller derives `reports/<id>/progress.md` from the bullet, so adopt refuses
  // any bullet the payload's slice table does not hold, the way it refuses an unknown stage.
  for (const b of readBullets(payload, 'Minors')) {
    try { checkSliceId(b); } catch (e) { fail(`run-state payload's **Minors:** bullet: ${e.message}`); }
    if (!sliceIds.includes(b)) fail(`run-state payload's **Minors:** bullet "${b}" is no id in its slice table`);
  }
  checkPrototypeRecord(payload, slug, 'run-state payload');
}

// Whether a Markdown anchor body carries a published state: an opening marker outside a fence. A body whose fence never closes counts
// as one, so `adoptLines` refuses it by name.
function hasRunState(body) {
  try {
    return maskFencedLines(splitLines(body), 'anchor body', 'adopted').some((l) => l.trim() === RUN_STATE_OPEN);
  } catch (e) {
    if (!e.isRefusal) throw e;
    return true;
  }
}

// The published state as `{ stage, branch, lines }`, `lines` the ledger an adopt of it writes, null at stage `closed`, which
// nothing adopts. Refuses what `adoptLines` refuses.
function readPublished(root, body) {
  const payload = body.payload();
  const stage = getHeader(payload, 'Stage');
  const branch = getHeader(payload, 'Branch');
  if (stage !== 'closed') return { stage, branch, lines: adoptLines(root, body, stage === 'shipped') };
  if (!branch || validateLabel(branch).slug !== path.basename(root)) fail('the run-state payload names another run\'s branch');
  return { stage, branch, lines: null };
}

// The payload of the anchor `body` and its stage, or a refusal of a damaged one. A closed run's payload skips the schema checks, as
// nothing adopts it.
function readPayload(body) {
  const payload = body.payload();
  const stage = getHeader(payload, 'Stage');
  if (stage !== 'closed') {
    const { slug } = checkHead(payload);
    if (stage === null) fail(NO_STAGE);
    checkRecords(payload, slug);
  }
  return { payload, stage };
}

// Prints the stage, the step, and the anchor reference the anchor body `raw` publishes, one line each, or `none` where it holds no
// run state of the caller's. It names no run root, so it compares no branch.
function verbPublished(args, raw) {
  const component = takeComponent(args, 'published');
  const body = readAnchorBody(raw, 'published', component);
  if (!body.present && !(body.markdown && hasRunStateHeading(raw))) {
    console.log('none');
    return;
  }
  const { payload, stage } = readPayload(body);
  const reference = (getHeader(payload, 'Anchor') || '').split(/\s+/)[0];
  console.log([`stage: ${stage}`, `step: ${getHeader(payload, 'Step') || 'none'}`, `anchor: ${reference || 'none'}`].map(readBack).join('\n'));
}

function verbAdopt(root, args, raw) {
  const shipped = takeSwitch(args, '--shipped');
  const component = takeComponent(args, 'adopt');
  const exists = () => { if (fs.existsSync(ledgerPath(root))) fail(`ledger already exists: ${ledgerPath(root)}`); };
  // A standing ledger refuses before the payload is read; the check repeats inside the hold below, where it decides.
  exists();
  let lines;
  try {
    lines = adoptLines(root, anchorBody(raw, 'adopt', component), shipped);
  } catch (e) {
    if (!e.isRefusal) throw e;
    // The reason can quote the payload, which others can write.
    fail(printable(e.message));
  }
  // A snapshot at `implementing` or later needs the Definition of Done run init wrote from the anchor (triage #4).
  // `--shipped` writes its `dod.md` after the adopt (shipped-run.md's `## Adopting a shipped original`), so it passes.
  if (!shipped && STAGES.indexOf(getHeader(lines, 'Stage')) > STAGES.indexOf('planned')) checkDodWritten(root);
  fs.mkdirSync(root, { recursive: true });
  // The absence check and the write share one hold (INV-0202), so of two adopts at once one writes and the other refuses.
  withRunLock(root, () => {
    exists();
    writeAdopted(root, lines, shipped);
  });
}

// Writes the adopted ledger `lines`, for a caller that holds the run's lock. The ledger comes last, so none stands without the
// two records that qualify it. A refusal leaves the ledger and the review log as they were: the log moves aside after the two
// lists, which a refused move can leave aside.
function writeAdopted(root, lines, shipped) {
  let adopted;
  try {
    adopted = readRunTrace(root).length;
  } catch (e) {
    fail(`cannot read ${TRACE_FILE} in ${root} (${e.code || e.message}) — nothing is adopted`);
  }
  // A shipped run has no branch left to continue.
  if (!shipped) recordPending(root);
  // The run's own records start here: what the trace already holds is from before the adopt (ADR 0353, INV-0229).
  writeSide(root, { ...readSide(root), adopted });
  if (readSide(root).adopted !== adopted) fail(`cannot write ${SIDECAR} in ${root} — nothing is adopted`);
  // The findings on this machine belong to the run the ledger replaces (ADR 0359).
  for (const file of ['follow-ups.md', 'sweep.md']) moveAside(root, file, 'adopted');
  setAside(root, 'adopted');
  writeLines(root, lines);
  // Nor may the fetch of an earlier switch that was cut off stop it.
  if (shipped) clearPending(root);
}

module.exports = { publishText, readAnchorBody, publishedHistory, newestHistory, publishInto, verbPublish, checkVerdictWrite, checkTickedBody, verbAdopt, verbPublished, readPublished, writeAdopted };
