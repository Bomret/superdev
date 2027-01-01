'use strict';

// status.js: the `status` and `staging` verbs, the report of every run and staged knowledge-base page the repository holds.

const fs = require('fs');
const path = require('path');
const { readLines, getHeader, readBullets, tableRowIndexes, splitRow } = require('./ledger.js');
const { mainWorkTree, mainTreePath } = require('./main-work-tree.js');
const { fail } = require('./refusal.js');
const { scanRunRoots } = require('./run-roots.js');
const { classifyStagedEntry } = require('./kb-staged-page.js');
const { STAMP_NAME, isFullSha, writeStamp } = require('./kb-merge-stamp.js');
const { printable, visible } = require('./printable.js');

// Staged knowledge-base pages wait under .superdev/kb-pending/<scope>/ until /superdev:publish-kb sends
// them (ADR 0023). Nothing else in the chain reports them, and the safe failure this design chose — a
// missing page rather than a wrong one — is only safe while it stays visible. Keyed on scope, the same
// slug a run root uses. A scope with an empty directory is not pending: nothing waits there.
// A non-`.md` file under a scope's staging directory (a page written as `overview` or
// `overview.markdown` instead of `overview.md`) is invisible to `/superdev:publish-kb`'s file glob, so
// counting it as staged would be wrong and dropping it silently would be the exact loss this contract
// exists to prevent. `strays` carries it instead, so `verbStatus` can surface it. A `.md` entry that is no
// Staged page (INV-0217: no frontmatter, no title, an unknown action, a folder, or a file that cannot be read)
// counts as none and goes to `nonPageNames` for the same reason.
function stagedPageCounts(cwd) {
  // Through the main working tree, as the scope scan is (ADR 0080): a staged page lives there whichever
  // checkout staged it (ADR 0119), so a scan from a scopetree or slicetree sees the same pages.
  const dir = path.join(mainWorkTree(cwd) || cwd, '.superdev', 'kb-pending');
  const counts = new Map();
  const strays = new Map();
  const nonPageNames = new Map();
  const loose = [];
  let dirents;
  try {
    dirents = fs.readdirSync(dir, { withFileTypes: true });
  } catch (e) {
    if (e.code !== 'ENOENT') throw e;
    return { counts, strays, loose, nonPageNames };
  }
  // A file written straight into the staging root, not under a <scope>/ subdirectory, matches no
  // scope's page count and no publish-kb glob — the same silent loss `strays` closes one level down.
  for (const d of dirents) if (!d.isDirectory()) loose.push(d.name);
  const names = dirents.filter((d) => d.isDirectory()).map((d) => d.name);
  for (const scope of names.sort()) {
    let entries;
    try {
      entries = fs.readdirSync(path.join(dir, scope));
    } catch {
      continue; // unreadable → report nothing rather than guess
    }
    const mdNames = entries.filter((f) => f.endsWith('.md'));
    const kinds = mdNames.map((f) => classifyStagedEntry(path.join(dir, scope, f)).kind);
    const pages = kinds.filter((k) => k === 'page').length;
    const nonPages = mdNames.filter((f, i) => kinds[i] !== 'page');
    const other = entries.filter((f) => !f.endsWith('.md') && f !== STAMP_NAME);
    if (pages > 0) counts.set(scope, pages);
    if (other.length > 0) strays.set(scope, other);
    if (nonPages.length > 0) nonPageNames.set(scope, nonPages);
  }
  return { counts, strays, loose, nonPageNames };
}

// The report is markdown. Text read off disk or out of a ledger row is escaped, so a `|` keeps its table
// row whole and a `_` or `*` prints as itself; a file name prints as code. `esc` and `cell` filter their text through
// `printable` (INV-0216), before any escaping, which would otherwise split an escape sequence the filter strips. A scope name, a
// slice id, a file name, and the deploy record's target names pass `visible` first, so none loses a character.
function esc(text) {
  return printable(text).replace(/[\\`*_[\]<>|]/g, '\\$&');
}

// A note's detail keeps its markdown, so only a `|` is escaped, to keep the row whole.
function cell(text) {
  return printable(text).replace(/\|/g, '\\|');
}

function code(names) {
  return names.map((n) => `\`${visible(n)}\``).join(', ');
}

function pendingLine(scope, pages) {
  return `${pages} staged page${pages === 1 ? '' : 's'} — \`/superdev:publish-kb ${visible(scope)}\``;
}

function strayLine(files) {
  return `${files.length} non-\`.md\` file${files.length === 1 ? '' : 's'} staged, ignored: ${code(files)} — rename to \`.md\` so \`/superdev:publish-kb\` finds it`;
}

function nonPageLine(files) {
  return `${files.length} \`.md\` entr${files.length === 1 ? 'y' : 'ies'} counted as no staged page: ${code(files)} — a staged page is a readable file whose frontmatter carries a \`title\` and an \`action\` of \`upsert\`, \`patch\`, or \`delete\``;
}

function looseLine(files) {
  return `${files.length} file${files.length === 1 ? '' : 's'} staged directly under \`.superdev/kb-pending\`, not in a scope directory: ${code(files)} — move each under a \`<scope>/\` subdirectory, named \`<title-slug>.md\` (or \`<title-slug>--<section-slug>.md\` for a patch), so \`/superdev:publish-kb\` finds it`;
}

function verbStatus(cwd) {
  const { counts: pending, strays, loose, nonPageNames } = stagedPageCounts(cwd);
  const pendingShown = new Set();
  const straysShown = new Set();
  const { scopesDir, names: entries } = scanRunRoots(cwd);
  if (entries.length === 0 && pending.size === 0 && strays.size === 0 && nonPageNames.size === 0 && loose.length === 0) {
    console.log('No superdev runs found in this repo.');
    return;
  }
  // Oldest run root first.
  entries.sort((a, b) => {
    const sa = fs.statSync(path.join(scopesDir, a));
    const sb = fs.statSync(path.join(scopesDir, b));
    return (sa.birthtimeMs || sa.mtimeMs) - (sb.birthtimeMs || sb.mtimeMs);
  });

  // The report is markdown, printed as-is by /superdev:status: one table row per scope, then one row per
  // note a scope carries, in a second table. A scope's ledger and its staged pages are independent: a malformed or unreadable
  // ledger still leaves any staged pages waiting. Shared by every `ledger unreadable` exit below, so that
  // scope is marked shown and the fallback loop past this one never reports it a second time under
  // `no ledger` — which would be wrong anyway, since the ledger file exists; only its contents are unreadable.
  const rows = [];
  const notes = [];
  const row = (scope, stage, tally) => rows.push(`| ${[visible(scope), stage, ...(tally || ['', '', '', '', '', ''])].map(esc).join(' | ')} |`);
  const note = (scope, kind, detail) => notes.push(`| ${esc(visible(scope))} | ${kind} | ${cell(detail)} |`);
  function pushPendingAndStrays(scope) {
    const pages = pending.get(scope);
    if (pages) {
      note(scope, 'pending publish', pendingLine(scope, pages));
      pendingShown.add(scope);
    }
    const strayFiles = strays.get(scope);
    if (strayFiles) {
      note(scope, 'stray files', strayLine(strayFiles));
      straysShown.add(scope);
    }
    const nonPages = nonPageNames.get(scope);
    if (nonPages) {
      note(scope, 'non-page files', nonPageLine(nonPages));
      straysShown.add(scope);
    }
  }
  function pushRecords(scope, lines, stage) {
    const revision = getHeader(lines, 'Revision');
    if (revision) note(scope, 'plan revision', `begun ${visible(revision)}, not finished: /superdev:plan, Revise`);
    for (const [label, header] of [['degraded', 'Degraded'], ['unresolved', 'Unresolved'], ['deferred', 'Deferred'], ['related', 'Related'], ['minors', 'Minors'], ['docs owed', 'Docs owed']]) {
      if (stage === 'closed' && header === 'Degraded') continue;
      const bullets = readBullets(lines, header);
      if (bullets.length) note(scope, label, bullets.join(', '));
    }
    const deploy = getHeader(lines, 'Deploy');
    if (deploy) note(scope, 'deploy', visible(deploy));
  }
  for (const scope of entries) {
    let lines;
    try {
      lines = readLines(path.join(scopesDir, scope));
    } catch {
      row(scope, 'ledger unreadable');
      pushPendingAndStrays(scope);
      continue;
    }
    try {
      const stage = getHeader(lines, 'Stage');
      const step = getHeader(lines, 'Step');
      const stageCell = `${stage || ''}${step ? `, step: ${step}` : ''}`;
      const slices = tableRowIndexes(lines).map((i) => splitRow(lines[i]));
      if (slices.some((c) => c.length !== 7)) {
        row(scope, 'ledger unreadable');
        pushPendingAndStrays(scope);
        continue;
      }
      // A shipped or closed scope is finished with. `closed` is where `hooks/scope-prune.js` reaps its
      // run root once the TTL elapses (ADR 0106); a `shipped` one waits for
      // `/superdev:wrap-up` to close it. Neither is work in flight: a shipped scope's row carries no tally
      // and no blocked list, and a closed scope gets no row at all. Every record `pushRecords` prints is a
      // deliberate exception, and so are the staged-page notes. A closed scope prints no degraded note: it asks
      // for no act once wrap-up has run, and `get degraded` reads it until the reap. A shipped scope's degraded pass, or an unresolved defect, is
      // otherwise recorded only in the pull-request body (scope-findings `## Degraded passes`, `## Unresolved
      // defects`). So is a deferred finding, the one record naming work nobody has planned yet (ADR 0035). A page
      // nobody publishes is invisible everywhere else (ADR 0023). A finished scope is where any of them waits.
      if (stage === 'shipped' || stage === 'closed') {
        if (stage === 'shipped') row(scope, stageCell);
        pushRecords(scope, lines, stage);
        pushPendingAndStrays(scope);
        continue;
      }
      const counts = { todo: 0, 'in-progress': 0, 'in-review': 0, blocked: 0, merged: 0 };
      const blocked = [];
      for (const c of slices) {
        if (counts[c[5]] !== undefined) counts[c[5]]++;
        if (c[5] === 'blocked') blocked.push(`${esc(visible(c[0]))} ${esc(c[2])}`);
      }
      row(scope, stageCell, [slices.length, counts.todo, counts['in-progress'], counts['in-review'], counts.blocked, counts.merged]);
      if (blocked.length) note(scope, 'blocked', blocked.join(', '));
      pushRecords(scope, lines, stage);
      pushPendingAndStrays(scope);
    } catch {
      row(scope, 'ledger unreadable');
      pushPendingAndStrays(scope);
    }
  }
  // A pending scope with no readable ledger still has pages (or stray files) waiting: `_adhoc` never has
  // a run root, and a pruned or unreadable run leaves one behind too. Reporting only the scopes above
  // would hide exactly the pages, and the stray files, least likely to be remembered.
  const unreported = new Set([...pending.keys(), ...strays.keys(), ...nonPageNames.keys()].filter((s) => !pendingShown.has(s) && !straysShown.has(s)));
  for (const scope of [...unreported].sort()) {
    row(scope, 'no ledger');
    const pages = pending.get(scope);
    if (pages) note(scope, 'pending publish', pendingLine(scope, pages));
    const strayFiles = strays.get(scope);
    if (strayFiles) note(scope, 'stray files', strayLine(strayFiles));
    const nonPages = nonPageNames.get(scope);
    if (nonPages) note(scope, 'non-page files', nonPageLine(nonPages));
  }
  if (loose.length > 0) notes.push(`|  | loose files | ${looseLine(loose)} |`);
  const out = [];
  if (rows.length) out.push('| Run | Stage | Slices | todo | in-progress | in-review | blocked | merged |', '|---|---|---|---|---|---|---|---|', ...rows);
  if (rows.length && notes.length) out.push('');
  if (notes.length) out.push('| Run | Note | Detail |', '|---|---|---|', ...notes);
  // Every run root is closed and has no note to print: nothing is left to show.
  if (out.length === 0) out.push('No open superdev runs in this repo.');
  console.log(out.join('\n'));
}

// A scope's staging directory, where its staged knowledge-base pages wait for /superdev:publish-kb
// (ADR 0023, ADR 0119). `--count` prints the number of Staged pages there instead (`classifyStagedEntry`), 0 for a missing
// directory; an unreadable `.md` entry refuses it, as a directory read failure does. `--line` prints
// the close steps' staged-pages line: nothing for no page, one could-not-read line (no count) for a read
// that fails for any reason (INV-0121, INV-0123). The scope is the one positional argument; an unknown
// flag, a second positional, and `--line` with `--count` are refused. `--stamp <sha>` writes the Merge stamp
// (`.merge-stamp`, atomically) beside a staged page and prints whether it wrote; it prints that it wrote none, and exits 0,
// for an absent directory or one with no page. It is refused for a sha that is not 40 or 64 hex characters, for any
// other flag beside it, for an unreadable `.md` entry (named), and for a failed directory read or write.
function verbStaging(cwd, args) {
  // The scope comes first; a leading flag is no scope.
  const positional = args.slice(0, 1).filter((a) => !a.startsWith('-'));
  let flags = args.slice(positional.length);
  const stampAt = flags.indexOf('--stamp');
  let sha = null;
  if (stampAt >= 0) {
    sha = flags[stampAt + 1];
    if (!isFullSha(sha)) fail(`staging: --stamp needs a full commit sha (40 or 64 hex characters), got ${sha === undefined ? 'nothing' : sha}`);
    if (flags.length !== 2) fail('staging: --stamp takes no other flag');
    flags = [];
  }
  const unknown = flags.find((f) => f !== '--count' && f !== '--line');
  if (unknown) fail(`staging: unknown argument ${unknown}; expected <scope> [--count|--line|--stamp <sha>]`);
  const count = flags.includes('--count');
  const line = flags.includes('--line');
  if (count && line) fail('staging: --count and --line are exclusive');
  const dir = mainTreePath(cwd, 'staging', 'kb-pending', positional[0]);
  if (sha) {
    let wrote;
    try {
      wrote = writeStamp(dir, sha);
    } catch (e) {
      fail(`staging: cannot write the merge stamp in ${dir}: ${e.code || e.message}`);
    }
    console.log(wrote ? `wrote ${visible(path.join(dir, STAMP_NAME))}` : 'no staged page; merge stamp not written');
    return;
  }
  if (!count && !line) {
    console.log(dir);
    return;
  }
  let pages = 0;
  let kinds = [];
  try {
    kinds = fs.readdirSync(dir).filter((n) => n.endsWith('.md')).map((n) => [n, classifyStagedEntry(path.join(dir, n))]);
  } catch (e) {
    if (e.code !== 'ENOENT') {
      if (!line) fail(`staging: cannot read ${dir}: ${e.code || e.message}`);
      console.log('The staged knowledge-base page count could not be read.');
      return;
    }
  }
  // An unreadable `.md` entry may be a page, so no count is printed that could be short.
  const unreadable = kinds.find(([, c]) => c.kind === 'unreadable');
  if (unreadable) {
    if (!line) fail(`staging: cannot read ${path.join(dir, unreadable[0])}: ${unreadable[1].reason}`);
    console.log('The staged knowledge-base page count could not be read.');
    return;
  }
  pages = kinds.filter(([, c]) => c.kind === 'page').length;
  if (!line) console.log(String(pages));
  else if (pages > 0) console.log(`${pages} staged knowledge-base page(s) wait in ${visible(dir)}. /superdev:wrap-up keeps them.`);
}

module.exports = { verbStatus, verbStaging };
