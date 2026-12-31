'use strict';

// remote.js: the remote a superdev step reaches and the base branch as spelled, read from the `Remote:` and `Base branch:`
// bullets of `docs/agents/code-management.md` (INV-0203), for any step that fetches from or pushes to it.

const { readConfigDoc } = require('./config-doc.js');

// The trimmed value of a document's first `- **<label>:** <value>` bullet, in either the `**<label>:**` or the
// `**<label>**:` spelling, or null where the document holds no such bullet. `label` is a literal word or phrase.
function bulletValue(docText, label) {
  if (!docText) return null;
  const m = docText.match(new RegExp('^-\\s*\\*\\*' + label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ':?\\*\\*:?\\s*(.+)$', 'm'));
  return m ? m[1].trim() : null;
}

// `docs/agents/code-management.md`'s `- **Remote:** <value>` bullet, in either the `**Remote:**` or the `**Remote**:`
// spelling, with backticks and trailing punctuation stripped and no whitespace rejection: every shipped Remote bullet ("- **Remote**: `origin` (GitHub). Confirm with `git remote -v`.")
// carries a trailing sentence, so rejecting on whitespace would make the bullet unparseable on every
// repo that ships it. `readLedgerHeader`'s own `normalizeHeaderValue` (lib/ledger.js) already cuts a
// single-token header value to its first whitespace-delimited token before stripping markup this way;
// this mirrors that. Absent or unparseable -> null: a missing remote is not a refusal.
function parseRemote(docText) {
  const raw = bulletValue(docText, 'Remote');
  if (!raw) return null;
  const token = raw.split(/\s+/)[0];
  const value = token.replace(/^`+/, '').replace(/[`.,;:]+$/, '');
  return value || null;
}

// The `Base branch:` bullet's value as spelled: a leading backtick span, trimmed, or else the whole value where it is one bare
// token once trailing `.,;:` is stripped. Null where the bullet is absent, opens with prose, or holds an empty span. The seeds'
// unfilled value opens with prose, so it reads as absent. `baseHome` of `remote-ref.js` takes this spelling, because a stripped
// `origin/upstream/main` reads as the branch of a remote `upstream`.
function spelledBase(docText) {
  const raw = bulletValue(docText, 'Base branch') || '';
  const span = /^`([^`\n]*)`/.exec(raw);
  const value = span ? span[1].trim() : raw.replace(/[.,;:]+$/, '');
  return !value || (!span && /\s/.test(value)) ? null : value;
}

// The remote a containment refetch names (INV-0203): `given`, the caller's explicit `--remote`, where one is passed, and the
// document is then not read; otherwise the `Remote:` value of `docs/agents/code-management.md` at the repository's top level,
// so a call from a subdirectory reads the same document, and the current directory where git cannot name the top level. Null
// where neither names one, a missing document or bullet: the caller then reaches no remote. A document that exists but cannot
// be read refuses, its message opened by `verb`, the caller's own name (INV-0213).
function resolveRemote(cwd, given, verb) {
  if (given) return given;
  return parseRemote(readConfigDoc(cwd, 'code-management.md', null, verb));
}

// How a message names a remote: its name, or `<remote>` where it is a URL, which may carry a token.
const shownRemote = (remote) => (remote && !/:\/\/|@/.test(remote) ? remote : '<remote>');

module.exports = { bulletValue, parseRemote, spelledBase, resolveRemote, shownRemote };
