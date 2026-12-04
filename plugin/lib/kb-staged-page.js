'use strict';

// kb-staged-page.js: parses one staged page's frontmatter and body, and writes the
// `created-by-publish` marker and a rewritten `live-hash` into a staged file.
//
// A **Staged page** is one `.md` file under `.superdev/kb-pending/<scope>/`, carrying YAML
// frontmatter with a page `title` and an `action` of `upsert`, `patch`, or `delete`, the page body
// below (CONTEXT.md → *Staged page*).

const fs = require('fs');
const { splitFrontmatter } = require('./kb-frontmatter.js');
const { writeFileAtomic } = require('./atomic-write.js');

// A minimal YAML scalar reader: a double-quoted value is decoded through JSON (double-quoted YAML
// escapes — \", \\, \n — coincide with JSON's), so a title carrying a quote or a real newline
// survives the round trip; a single-quoted value unescapes YAML's `''`; anything else is taken
// verbatim, which already covers a bare `$` or a backtick (neither needs escaping in YAML flow
// scalars, and neither is ever handed to a shell of its own — see runVerb in kb-backend.js). A lone
// quote of either kind opens no quoted value, so it too is taken verbatim.
function parseScalar(raw) {
  const v = raw.trim();
  if (v.startsWith('"') && v.endsWith('"') && v.length >= 2) {
    try {
      return JSON.parse(v);
    } catch {
      return v.slice(1, -1);
    }
  }
  if (v.startsWith("'") && v.endsWith("'") && v.length >= 2) {
    return v.slice(1, -1).replace(/''/g, "'");
  }
  return v;
}

function parseStagedPage(text) {
  const t = text.replace(/\r\n/g, '\n');
  const split = splitFrontmatter(t);
  if (!split) return null;
  const body = t.slice(split.bodyAt);
  const data = {};
  for (const line of split.fm.split('\n')) {
    const m = line.match(/^([A-Za-z_][\w-]*):\s*(.*)$/);
    if (m) data[m[1]] = parseScalar(m[2]);
  }
  return {
    title: data.title || null,
    action: data.action || null,
    liveHash: data['live-hash'] || null,
    createdByPublish: data['created-by-publish'] || null,
    parent: data.parent || null,
    parentSection: data['parent-section'] || null,
    parentLink: data['parent-link'] || null,
    body,
  };
}

// The one **Staged page** predicate (CONTEXT.md → *Staged page*, INV-0217). `malformedReason` is `null` for a
// parsed page that carries a `title` and an `action` of `upsert`, `patch`, or `delete`, else the reason it is none.
function malformedReason(parsed) {
  if (!parsed) return 'no YAML frontmatter';
  if (!parsed.title) return 'no title';
  if (!['upsert', 'patch', 'delete'].includes(parsed.action)) return `unknown action "${parsed.action}"`;
  return null;
}

// Classifies one `.md` entry of a staging directory by its path: `{ kind: 'page', raw, parsed }` for a regular file the
// predicate accepts, `{ kind: 'not-page', reason }` for a folder, another non-regular entry, or a file that fails
// `malformedReason`, and `{ kind: 'unreadable', reason }` for an entry whose read fails. Never throws.
function classifyStagedEntry(filePath) {
  let raw;
  try {
    const st = fs.lstatSync(filePath);
    if (st.isDirectory()) return { kind: 'not-page', reason: 'a folder, not a page' };
    if (!st.isFile()) return { kind: 'not-page', reason: 'not a regular file' };
    raw = fs.readFileSync(filePath, 'utf8');
  } catch (e) {
    return { kind: 'unreadable', reason: `could not be read (${e.code || e.message})` };
  }
  const parsed = parseStagedPage(raw);
  const reason = malformedReason(parsed);
  return reason ? { kind: 'not-page', reason } : { kind: 'page', raw, parsed };
}

// A line this module adds to a staged file's frontmatter takes the line ending of the file's opening line.
function lineEnding(raw) {
  return raw.startsWith('---\r\n') ? '\r\n' : '\n';
}

// Writes the `created-by-publish` marker into a staged file's frontmatter, ahead of the `create`
// call it precedes. The marker line takes the file's own line ending. The staged file keeps every
// previous byte and also names the moment this run sent it as a create. A create killed before it returns leaves the marker on
// disk, so a later run's `find` seeing the page land reads it as this run's own retry (ADR 0130)
// rather than someone else's page (INV-0091), with no `read` call needed to tell the two apart.
//
// Written through `writeFileAtomic`, as `scope.js`'s `writeLines` writes its ledger, so a reader never
// observes a half-written marker and a failed write leaves no temporary file. Any fs error here (a read-only staging directory, say) is caught and reported rather than thrown:
// `publishUpsert` never sends the `create` it precedes when the marker itself could not be written.
function markStagedCreate(filePath) {
  let raw;
  try {
    raw = fs.readFileSync(filePath, 'utf8');
  } catch {
    return { ok: false, reason: 'could not write the retry marker' };
  }
  const split = splitFrontmatter(raw);
  if (!split) return { ok: true };
  // Already marked: a retry re-marks ahead of every `create` call it sends, so writing
  // unconditionally would append a fresh line on each one instead of leaving the first attempt's own
  // timestamp alone.
  if (/^created-by-publish:/m.test(split.fm)) return { ok: true };
  const marked = `${raw.slice(0, split.closeAt)}created-by-publish: ${new Date().toISOString()}${lineEnding(raw)}${raw.slice(split.closeAt)}`;
  try {
    writeFileAtomic(filePath, marked);
    return { ok: true };
  } catch {
    return { ok: false, reason: 'could not write the retry marker' };
  }
}

// A staged upsert's own state after it landed but its link did not (ADR 0168). A recorded `live-hash`
// named the page as it was before this run wrote it, so the next run's guard would refuse the page for
// this run's own write (INV-0091): the hash is rewritten to the body this run sent. A page with no
// recorded hash gets the line added, so the next run checks the live page instead of sending blind over
// an edit made in between (a recorded `live-hash` always wins over the `created-by-publish` marker).
function restageLiveHash(filePath, hash) {
  try {
    const raw = fs.readFileSync(filePath, 'utf8');
    const split = splitFrontmatter(raw);
    if (!split) return;
    const head = raw.slice(0, split.closeAt);
    const rewritten = /^live-hash:/m.test(split.fm)
      ? head.replace(/^live-hash:[^\r\n]*/m, `live-hash: ${hash}`)
      : `${head}live-hash: ${hash}${lineEnding(raw)}`;
    writeFileAtomic(filePath, rewritten + raw.slice(split.closeAt));
  } catch {
    // the file keeps its old hash, and no temporary file: the next run refuses with the live-hash reason, naming the page
  }
}

module.exports = { parseStagedPage, malformedReason, classifyStagedEntry, markStagedCreate, restageLiveHash };
