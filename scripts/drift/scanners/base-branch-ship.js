'use strict';

// The scanners over the base-branch, ship, and derive wording: no commit to base, no ship that opens a pull request, no past-PR skill left gated, no Definition of Done in derive.

const fs = require('node:fs');
const path = require('node:path');

const { docPath, readDoc, missingDoc, maskFences, maskedSentences, normalizeWhitespace } = require('../lib');
const { walkFiles, NEVER_NEGATION_WINDOW } = require('./walkers');

// INV-0001 (docs/invariants.md): no shipped prose instructs a commit, a push, or a merge to the base
// branch, whether it names the target by the words "base branch" or "default branch" or by the base's own configured name
// (e.g. `main`, read from docs/agents/code-management.md's own `**Base branch:**` bullet). `/superdev:ship`'s
// own merge onto base runs only through `scope.js merge` (ADR 0096, ADR 0334, INV-0092), and `/superdev:setup`'s push
// offer commits onto it (ADR 0282). These are the two sites this scanner admits, each by its file plus its own wording
// below, so the admission is narrow: a literal git merge or push to base written anywhere else, those two files
// included, still fails. The verb and the target have to sit close together, or a legitimate "never
// commit … onto the base branch" caution — `references/prototype.md` carries exactly that shape — would
// itself read as an instruction to do the thing it forbids. A `never` excuses the match only when it
// sits right next to the *verb* ("Never commit … to the base branch") or right next to the *target*
// ("commit … never onto the base branch"), each within NEVER_NEGATION_WINDOW chars — not merely
// somewhere between the verb and the target.
// The window is a small sliding join of consecutive lines rather than the whole normalized document,
// both so a `never` near the target reliably sits inside the same window and so the reported line is
// close to where the instruction actually starts.
// simplicity: the window is 4 lines / 150 chars, a heuristic proximity bound, not a parser — an
// instruction split across 5 or more lines is missed. Widen BASE_BRANCH_COMMIT_WINDOW (and the 150-char
// bound below, in step) if that shape turns up for real.
const BASE_BRANCH_COMMIT_WINDOW = 4;
const BASE_BRANCH_VERB = '\\b(?:commit(?:s|ted|ting)?|push(?:es|ed|ing)?|merge(?:s|d|ing)?)\\b(?!-)';
// The first admitted site: `/superdev:ship`'s own squash-merge onto base, through `scope.js merge` —
// admitted by file AND by this wording sitting within reach forward of the match's own position, never
// by file alone, so a second, unrelated base-branch instruction ship's own file might one day carry
// still fails.
const SHIP_MERGE_ADMIT_FILE = path.join('agents', 'ship-step.md').split(path.sep).join('/');
const SHIP_MERGE_ADMIT_PATTERN = /scope\.js"? merge\b/;
// The second admitted site: `/superdev:setup`'s push offer, which commits its own configuration files to the
// current branch on the operator's choice, the base branch included (ADR 0282). Admitted by file AND by the offer's
// own label opening the line the match starts on, so the label excuses no other line.
const SETUP_PUSH_ADMIT_FILE = path.join('skills', 'setup', 'SKILL.md').split(path.sep).join('/');
const SETUP_PUSH_ADMIT_PATTERN = /^- \*\*Push to the current branch\.\*\*/;
const CODE_MANAGEMENT_DOC = path.join('docs', 'agents', 'code-management.md');
// Sticky (`y`): the scan sets `lastIndex` to each verb position in turn and matches there, so every verb
// in a window is tried as a start, one inside an earlier match's lazy span included.
function verbTargetPattern(targetSource) {
  return new RegExp(`${BASE_BRANCH_VERB}([\\s\\S]{0,150}?)(?:${targetSource})`, 'iy');
}
const BASE_BRANCH_VERB_POSITIONS = new RegExp(BASE_BRANCH_VERB, 'gi');
const BASE_BRANCH_PHRASE_PATTERN = verbTargetPattern('\\b(?:base|default) branch\\b');

// The base's own configured name is a git target only in an unambiguous shape — backtick-quoted (like
// the `**Base branch:**` bullet's own value) or pushed to `origin` — never a bare word, since a base
// branch is commonly named "main" and that word is also ordinary English ("the main checkout", "the
// main working tree").
function baseNamePattern(name) {
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return verbTargetPattern(`\`${escaped}\`|\\borigin\\s+${escaped}\\b`);
}

// negated(): true when a `never` sits right next to the instruction — either right before the
// *target* (the text between verb and target ends in "never", the shape `never onto the base
// branch` carries) or right before the *verb* itself (the text before the verb ends in "never", the
// shape `Never commit … to the base branch` carries). Either shape is a caution. A `never` anywhere
// else in the window, such as an earlier aside or an unrelated clause, is not.
// A verb that closes a verb list (`Never commit, push, or merge …`) shares the list's `never`.
// The earlier verbs are stripped from the text before it, along with their list separators.
// A list separator is a comma, `or`, `and`, or `nor`.
const VERB_LIST_TAIL = new RegExp(`(?:${BASE_BRANCH_VERB}(?:\\s*,)?\\s*(?:\\b(?:or|and|nor)\\b\\s*)?)+$`, 'i');
function negated(beforeVerbText, betweenText) {
  const before = beforeVerbText.slice(-200).replace(VERB_LIST_TAIL, '');
  return (
    /\bnever\b\s*$/i.test(before.slice(-NEVER_NEGATION_WINDOW)) ||
    /\bnever\b/i.test(betweenText.slice(-NEVER_NEGATION_WINDOW))
  );
}

// scanNoBaseBranchCommit(): walks every file under `skills/`, `agents/`, and `references/` (INV-0001's own `Paths:`)
// and reports the line of every commit-or-push-to-base-branch instruction it finds, not only the first —
// one gap per real instance, however many a file carries. Fenced examples are masked first. The window
// joins real newlines so a match's own line is recoverable by counting the newlines ahead of it, which is
// what lets a wrapped sentence still report the line it starts on rather than only the window's.
function scanNoBaseBranchCommit(root) {
  const gaps = [];
  const codeManagement = readDoc(root, CODE_MANAGEMENT_DOC);
  if (codeManagement === null) gaps.push(missingDoc(CODE_MANAGEMENT_DOC));
  const baseNameMatch = codeManagement && codeManagement.match(/\*\*Base branch:?\*\*:?\s*`([^`]+)`/i);
  const patterns = [BASE_BRANCH_PHRASE_PATTERN];
  if (baseNameMatch) patterns.push(baseNamePattern(baseNameMatch[1]));
  for (const dir of ['skills', 'agents', 'references']) {
    const dirPath = docPath(root, dir);
    let files;
    try {
      files = walkFiles(dirPath).filter((f) => f.endsWith('.md'));
    } catch {
      continue; // no such dir → nothing to scan
    }
    for (const rel of files) {
      const source = path.join(dir, rel).split(path.sep).join('/');
      const isShipMergeAdmitFile = source === SHIP_MERGE_ADMIT_FILE;
      const isSetupPushAdmitFile = source === SETUP_PUSH_ADMIT_FILE;
      const text = fs.readFileSync(path.join(dirPath, rel), 'utf8');
      const masked = maskFences(text);
      const lines = masked.split('\n');
      // Each line's absolute character offset in `masked`, so a match found by a window starting
      // partway through the file can still test negation against everything that came before it in
      // the real document — never only the window slice that happened to find it.
      const lineOffsets = [];
      let offset = 0;
      for (const l of lines) {
        lineOffsets.push(offset);
        offset += l.length + 1;
      }
      // Every sliding window re-finds the same physical match for as long as it stays in range.
      // Several verbs (`Commit and push … to the base branch`) can also reach one target.
      // So dedup on the target's absolute end offset, never on the first hit in this file.
      // That reports each instance once. A real violation later in the file is still reported,
      // and an earlier one, negated or not, masks none.
      const reportedAt = new Set();
      for (let i = 0; i < lines.length; i++) {
        const window = lines.slice(i, i + BASE_BRANCH_COMMIT_WINDOW).join('\n');
        // matchAll() iterates a fresh copy of the verb regex, and each sticky pattern's `lastIndex` is set
        // before its one exec, so no position carries over from another window or file.
        for (const { index: verbAt } of window.matchAll(BASE_BRANCH_VERB_POSITIONS)) {
          for (const pattern of patterns) {
            pattern.lastIndex = verbAt;
            const match = pattern.exec(window);
            if (!match) continue;
            const absIndex = lineOffsets[i] + match.index;
            const targetEnd = absIndex + match[0].length;
            if (reportedAt.has(targetEnd)) continue;
            if (negated(masked.slice(0, absIndex), match[1])) continue;
            // Tested against the whole document from the match's own absolute offset forward, never
            // against `window` alone: the admission wording can sit just past the window's edge.
            if (isShipMergeAdmitFile && SHIP_MERGE_ADMIT_PATTERN.test(masked.slice(absIndex, absIndex + 200))) continue;
            const matchLine = i + window.slice(0, match.index).split('\n').length - 1;
            if (isSetupPushAdmitFile && SETUP_PUSH_ADMIT_PATTERN.test(lines[matchLine])) continue;
            reportedAt.add(targetEnd);
            gaps.push({ source, line: matchLine + 1 });
          }
        }
      }
    }
  }
  return gaps;
}

// scanShipNoOpensPr(): walks skills/, agents/, and references/ (the plugin's shipped surfaces,
// not docs/adr/'s history) and reports every sentence where the open-a-pull-request phrase attaches to
// `/superdev:ship` — `/superdev:submit-pr` opens it, `/superdev:ship` only merges what is already open
// (ADR 0096). "Attaches" means `/superdev:ship` is immediately followed, within SHIP_OPENS_PR_WINDOW
// chars and with no other `/superdev:<name>` mention in between, by the open-PR phrase — not merely that
// both sit somewhere in the same sentence. Fenced examples are masked first, and wrapped lines are joined
// before splitting into sentences (`maskedSentences()`).
// simplicity: shape-based, and its ceiling is the "open(s) the/a pull request" phrase within 80 characters
// after `/superdev:ship`. A paraphrase ("ship creates the PR") walks past.
const SHIP_OPENS_PR_WINDOW = 80;
const SHIP_ATTACHED_OPEN_PATTERN = new RegExp(
  `\\/superdev:ship\\b([\\s\\S]{0,${SHIP_OPENS_PR_WINDOW}}?)open(?:s|ing)?\\s+(?:the|a)\\s+pull request\\b`,
  'i',
);
const SHIP_STEP_SURFACE_DIRS = ['skills', 'agents', 'references'];
function scanShipNoOpensPr(root) {
  const gaps = [];
  const files = [];
  for (const dir of SHIP_STEP_SURFACE_DIRS) {
    const dirPath = docPath(root, dir);
    let found;
    try {
      found = walkFiles(dirPath).filter((f) => f.endsWith('.md'));
    } catch {
      continue; // no such dir → nothing to scan
    }
    for (const rel of found) files.push(path.join(dir, rel).split(path.sep).join('/'));
  }
  for (const rel of files) {
    const text = readDoc(root, rel);
    for (const sentence of maskedSentences(text)) {
      const match = SHIP_ATTACHED_OPEN_PATTERN.exec(sentence);
      // The captured middle text carrying another `/superdev:<name>` means the open-PR phrase
      // attaches to that other command, not to `/superdev:ship`.
      if (!match || /\/superdev:(?!ship\b)[a-z-]+/i.test(match[1])) continue;
      gaps.push({
        source: rel,
        expectation:
          'never let the open-the-pull-request phrase attach to `/superdev:ship` — ' +
          `\`/superdev:submit-pr\` opens it, \`/superdev:ship\` only merges what is already open: "${normalizeWhitespace(sentence)}"`,
      });
    }
  }
  return gaps;
}

// scanPastPrSkills(): the skills a chain start reaches (ADR 0253), plus publish-kb. Three facts and
// forbidden forms, no wording (ADR 0153): each of MODEL_INVOCABLE_SKILLS carries no `disable-model-invocation: true`
// in its frontmatter, since the Skill tool cannot start such a skill (INV-0066); a verify-ship or wrap-up that names
// `--unattended` carries an **An `--unattended` argument.** paragraph whose opening line names `scope.js afk consent`
// (INV-0093, INV-0225); the removed `--from-ship` path stays out of ship, verify-ship, and response-shapes.md; and every line of
// review-scope-mode.md, document's skill and procedure, and every agent body that starts `/superdev:ship` or ends a step marker
// `step: next ship` also names `scope.js consent` (ADR 0268, ADR 0333), and
// every line of submit-pr-step's body that starts `/superdev:ship` or ends `step: next ship` with `--unattended` also names
// `scope.js afk consent` (INV-0225).
// MODEL_INVOCABLE_SKILLS: the chain-start targets plus publish-kb, which INV-0066 also keeps model-invocable.
const MODEL_INVOCABLE_SKILLS = ['review', 'document', 'submit-pr', 'ship', 'verify-ship', 'wrap-up', 'publish-kb'];
// AFK_GATED_SKILLS: the skills whose own `--unattended` start runs only under afk consent. UNATTENDED_PARAGRAPH
// matches the line opening the paragraph that gates it.
const AFK_GATED_SKILLS = ['verify-ship', 'wrap-up'];
const UNATTENDED_PARAGRAPH = /^\*\*An `--unattended` argument\.\*\*/;
const NO_FROM_SHIP_DOCS = [
  path.join('skills', 'ship', 'SKILL.md'),
  path.join('skills', 'verify-ship', 'SKILL.md'),
  path.join('references', 'response-shapes.md'),
];
// SHIP_STARTERS: the files whose repair-loop exits start ship. A line holding a ship start must name the consent verb.
// SHIP_START matches a start written with the backticked command, in any case, or a step marker naming ship as the next
// step, the forms those files use. Every `agents/*.md` body is a starter too (ADR 0333).
// simplicity: shape-based, and its ceiling is those forms. A start that names ship another way ("hand off to ship") walks
// past.
const SHIP_STARTERS = [path.join('references', 'review-scope-mode.md'), path.join('references', 'document-procedure.md'), path.join('skills', 'document', 'SKILL.md')];
const SHIP_START = /\bstart(?:s|ed)? `\/superdev:ship\b|`step: next ship\b/i;
const CONSENT_VERB = /scope\.js"? consent\b/;
// The afk start: submit-pr's chain start of an unattended ship names the afk consent verb on the same line, and
// that line answers to this rule alone, not to CONSENT_VERB.
const AFK_SHIP_STARTER = path.join('agents', 'submit-pr-step.md');
const AFK_CONSENT_VERB = /scope\.js"? afk consent\b/;

function scanPastPrSkills(root) {
  const gaps = [];
  const docs = new Map();
  const read = (source) => {
    if (!docs.has(source)) docs.set(source, readDoc(root, source));
    return docs.get(source);
  };
  const missing = new Set();
  const present = (source) => {
    if (read(source) !== null) return true;
    if (!missing.has(source)) gaps.push(missingDoc(source));
    missing.add(source);
    return false;
  };
  for (const name of MODEL_INVOCABLE_SKILLS) {
    const source = path.join('skills', name, 'SKILL.md');
    if (!present(source)) continue;
    // CRLF reads as LF, so a skill saved with Windows line endings is held to the rule too.
    const fm = read(source).replace(/\r\n/g, '\n').match(/^---\n([\s\S]*?)\n---(?:\n|$)/);
    if (fm !== null && /^disable-model-invocation:\s*true\s*$/m.test(fm[1])) {
      gaps.push({
        source,
        expectation: 'carry no `disable-model-invocation: true`, because it stays model-invocable (INV-0066, ADR 0253)',
      });
    }
  }
  for (const name of AFK_GATED_SKILLS) {
    const source = path.join('skills', name, 'SKILL.md');
    const text = present(source) && read(source);
    if (!text || !/--unattended/.test(text)) continue;
    const paragraph = text.split('\n').find((line) => UNATTENDED_PARAGRAPH.test(line));
    if (paragraph === undefined || !AFK_CONSENT_VERB.test(paragraph)) {
      gaps.push({
        source,
        expectation: 'gate its `--unattended` start in an `**An `--unattended` argument.**` paragraph that names `scope.js afk consent` (INV-0093, INV-0225)',
      });
    }
  }
  for (const source of NO_FROM_SHIP_DOCS) {
    if (present(source) && /--from-ship/.test(read(source))) {
      gaps.push({ source, expectation: 'name no `--from-ship` path: a started verify-ship runs exactly as a typed one (ADR 0157)' });
    }
  }
  let agentBodies = [];
  try {
    agentBodies = walkFiles(docPath(root, 'agents')).filter((f) => f.endsWith('.md')).map((f) => path.join('agents', f));
  } catch { /* no agents directory → nothing to scan */ }
  for (const source of [...SHIP_STARTERS, ...agentBodies]) {
    if (!present(source)) continue;
    read(source).split('\n').forEach((text, i) => {
      const afkStart = source === AFK_SHIP_STARTER && /--unattended\b/.test(text);
      if (SHIP_START.test(text) && !afkStart && !CONSENT_VERB.test(text)) {
        gaps.push({ source, line: i + 1, expectation: 'name `scope.js consent` on every line that starts `/superdev:ship`: a start needs carried consent (ADR 0268, INV-0093)' });
      }
    });
  }
  if (present(AFK_SHIP_STARTER)) {
    read(AFK_SHIP_STARTER).split('\n').forEach((text, i) => {
      if (SHIP_START.test(text) && /--unattended\b/.test(text) && !AFK_CONSENT_VERB.test(text)) {
        gaps.push({ source: AFK_SHIP_STARTER, line: i + 1, expectation: 'name `scope.js afk consent` on every line that starts `/superdev:ship --unattended`: an unattended start needs afk consent (INV-0225)' });
      }
    });
  }
  return gaps;
}

// scanNoOfferStart(): no shipped file names the desktop app's session tool or the removed offer's marker
// line (ADR 0253). A forbidden form (ADR 0153): it matches those two forms only, never the bare word "offer",
// so plan's intent and triage offers stay free. It walks every file of the shipped tree, AGENTS.md included.
const OFFER_START_FORMS = [/start_session/, /A superdev offer started this session\./];
function scanNoOfferStart(root) {
  const tree = path.join(root, 'plugin');
  const gaps = [];
  if (!fs.existsSync(tree)) return gaps; // no shipped tree → nothing to scan
  const files = fs
    .readdirSync(tree, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => path.relative(tree, path.join(entry.parentPath ?? entry.path, entry.name)).split(path.sep).join('/'))
    .sort();
  for (const rel of files) {
    const lines = fs.readFileSync(path.join(tree, rel), 'utf8').split('\n');
    lines.forEach((line, i) => {
      if (OFFER_START_FORMS.some((form) => form.test(line))) gaps.push({ source: rel, line: i + 1 });
    });
  }
  return gaps;
}

// scanNoCiWait(): no shipped prose names a wait or a poll on CI (ADR 0255, INV-0192). A forbidden form (ADR 0153): a
// `--watch` flag (`gh pr checks --watch`, `gh run watch --watch`), `gh run watch`, and a line pairing `sleep` with a check
// or a status, the shape of a sleep-and-reread loop. A shell loop written over several lines, from its `until` or
// `while … do` line through its `done`, is read as one line, so `until gh pr checks …; do` / `sleep 30` / `done` is caught
// as its one-line form is. It walks every Markdown file of the shipped tree; the code under it sleeps for its own lock,
// never on CI.
// simplicity: shape-based, and its ceiling is those forms: a wait phrased in prose ("check again in a minute") or a
// loop whose sleep and check sit past its `done`, or past CI_WAIT_LOOP_LINES, walks past.
const CI_WAIT_FORMS = [/--watch\b/, /\bgh run watch\b/, /\bsleep\b.*\b(?:checks?|status(?:es)?)\b/i, /\b(?:checks?|status(?:es)?)\b.*\bsleep\b/i];
const CI_WAIT_LOOP_OPENER = /\b(?:until|while)\b.*(?:;\s*do\b|\bdo\s*$)/;
const CI_WAIT_LOOP_LINES = 30;
function scanNoCiWait(root) {
  const tree = path.join(root, 'plugin');
  const gaps = [];
  if (!fs.existsSync(tree)) return gaps; // no shipped tree → nothing to scan
  const files = fs
    .readdirSync(tree, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith('.md'))
    .map((entry) => path.relative(tree, path.join(entry.parentPath ?? entry.path, entry.name)).split(path.sep).join('/'))
    .sort();
  for (const rel of files) {
    const lines = fs.readFileSync(path.join(tree, rel), 'utf8').split('\n');
    lines.forEach((line, i) => {
      const end = CI_WAIT_LOOP_OPENER.test(line) ? lines.slice(i, i + CI_WAIT_LOOP_LINES).findIndex((l) => /\bdone\b/.test(l)) : -1;
      const text = lines.slice(i, end === -1 ? i + 1 : i + end + 1).join(' ');
      if (CI_WAIT_FORMS.some((form) => form.test(text))) gaps.push({ source: rel, line: i + 1 });
    });
  }
  return gaps;
}

// scanDeriveNoDod(): plan's derive dispatch hands `final-reviewer` no Definition of Done, and derive mode
// reads none (INV-0158, ADR 0158). The plan side is bounded to the dispatch bullet and its indented
// continuation lines, because plan names the draft legitimately elsewhere; the agent side to the
// `## Derive mode` section. A missing bullet or section is a gap, so a rename cannot pass vacuously.
// simplicity: shape-based; a paraphrase that hands the draft without these words walks past.
const DERIVE_DISPATCH_START = /^- \*\*Dispatch `superdev:final-reviewer` in derive mode\*\*/;
const DERIVE_DISPATCH_DOD = /dod-draft|dod\.md|drafted Definition of Done|\bDoD path\b/i;
const DERIVE_MODE_DOD = /dod-draft|dod\.md|drafted Definition of Done|\bDoD path\b|\bopens? the (?:DoD|Definition of Done)\b/i;
function scanDeriveNoDod(root) {
  const gaps = [];
  const plan = path.join('skills', 'plan', 'SKILL.md').split(path.sep).join('/');
  const planText = readDoc(root, plan);
  if (planText === null) gaps.push(missingDoc(plan));
  else {
    const lines = planText.split('\n');
    const start = lines.findIndex((l) => DERIVE_DISPATCH_START.test(l));
    if (start === -1) {
      gaps.push({ source: plan, expectation: 'carry the `**Dispatch `superdev:final-reviewer` in derive mode**` bullet (INV-0158)' });
    } else {
      let end = start + 1;
      while (end < lines.length && /^ {2}\S/.test(lines[end])) end++;
      if (DERIVE_DISPATCH_DOD.test(lines.slice(start, end).join(' '))) {
        gaps.push({ source: plan, expectation: 'hand the derive dispatch no Definition of Done, by path or by text (INV-0158, ADR 0158)' });
      }
    }
  }
  const agent = path.join('agents', 'final-reviewer.md').split(path.sep).join('/');
  const agentText = readDoc(root, agent);
  if (agentText === null) gaps.push(missingDoc(agent));
  else {
    const m = /^## Derive mode\s*$([\s\S]*?)(?=^## |(?![\s\S]))/m.exec(agentText);
    if (!m) gaps.push({ source: agent, expectation: 'carry the `## Derive mode` section (INV-0158)' });
    else if (DERIVE_MODE_DOD.test(m[1].replace(/\s+/g, ' '))) {
      gaps.push({ source: agent, expectation: 'read no Definition of Done in derive mode, by any route (INV-0158, ADR 0158)' });
    }
  }
  return gaps;
}

module.exports = { scanNoBaseBranchCommit, scanShipNoOpensPr, scanPastPrSkills, scanNoOfferStart, scanNoCiWait, scanDeriveNoDod };
