'use strict';

// kb-backend-config.js: reads `docs/agents/knowledge-base.md` into a backend classification and its
// command templates, resolving each verb by heading name.

const { fail } = require('./refusal.js');
const { timeoutMs } = require('./kb-backend.js');
const { operatorSection } = require('./operator-config.js');
const { fenceOpener, fenceCloses, maskFencedLines } = require('./md-sections.js');

const VERBS = ['find', 'read', 'create', 'update', 'delete'];
const KB_DOC = 'docs/agents/knowledge-base.md';

// A refusal caused by what the configuration document says: `configRefusal` is true on it, so a caller can tell it from
// a failure of a backend call (`publish-kb.js --read` reports the two apart).
const configFail = (msg) => fail(msg, { configRefusal: true });

// The document's lines with every fenced line blanked, index for index with `lines`. A fenced block left open anywhere
// refuses, naming the document.
function maskDocument(lines) {
  try {
    return maskFencedLines(lines, KB_DOC, 'published');
  } catch (e) {
    if (e.isRefusal) configFail(`${KB_DOC} has an unterminated fenced code block — nothing is published, every staged page kept`);
    throw e;
  }
}

// Extracts one `## <headingText>` section's body: everything up to the next `## ` heading (or
// EOF). Headings are found on `masked`, the body is read from `lines`. Used for `## Commands` itself.
function extractH2Section(lines, masked, headingText) {
  const start = masked.findIndex((l) => l.trim() === `## ${headingText}`);
  if (start === -1) return null;
  let end = lines.length;
  for (let i = start + 1; i < lines.length; i += 1) {
    if (/^##\s+/.test(masked[i])) {
      end = i;
      break;
    }
  }
  return lines.slice(start + 1, end).join('\n');
}

// Resolution is BY HEADING NAME, never by position: each verb's fenced block is found inside its
// own named `### <verb>` subsection, so a fenced block inserted or removed elsewhere never shifts
// which template a later verb reads (the exact hazard ADR 0069 names in reading fenced blocks by index).
function parseCommandsTemplates(sectionText) {
  const lines = sectionText.split('\n');
  const masked = maskDocument(lines);
  const templates = {};
  for (const verb of VERBS) {
    const start = masked.findIndex((l) => l.trim().toLowerCase() === `### ${verb}`);
    if (start === -1) continue;
    let end = lines.length;
    for (let i = start + 1; i < lines.length; i += 1) {
      if (/^###\s+/.test(masked[i])) {
        end = i;
        break;
      }
    }
    // Headings are found on fence-masked lines, so a `### x` line inside a template or an example never ends a subsection.
    // The template is the first closed fenced block of the raw lines, read through the shared fence rule (`md-sections.js`): tilde fences and longer openers too.
    let open = null;
    const body = [];
    for (const line of lines.slice(start + 1, end)) {
      if (open === null) {
        open = fenceOpener(line);
      } else if (fenceCloses(line, open)) {
        templates[verb] = body.join('\n');
        break;
      } else {
        body.push(line);
      }
    }
  }
  return templates;
}

// Reads one `- **<label>:**` configuration bullet from the fence-masked lines, the first such line winning. The value is the
// first word, case-folded, with surrounding backticks and trailing `.,;:` stripped until neither remains; an empty bullet
// reads as the empty value, never the next line's. `fallback` stands for an absent bullet. A value outside `accepted`
// refuses the run, naming the setting, the value read, and the accepted values.
function parseBullet(masked, label, fallback, accepted) {
  const re = new RegExp(`^- \\*\\*${label}:\\*\\*(.*)$`);
  const line = masked.map((l) => re.exec(l)).find(Boolean);
  if (!line) return fallback;
  const value = (line[1].trim().split(/\s+/)[0] ?? '').toLowerCase().replace(/^`+/, '').replace(/[`.,;:]+$/, '');
  if (!accepted.includes(value)) {
    configFail(
      `${KB_DOC}: the ${label} setting reads "${value}", which is not recognized (accepted: ${accepted.join(', ')}) — nothing is published, every staged page kept`,
    );
  }
  return value;
}

// `- **Body format:**`. Absent means `markdown` (ADR 0027's default: `kb-patch.js` merges markdown
// ATX headings), so only a backend storing something else (Confluence's `storage` XHTML) needs the
// bullet at all.
const parseBodyFormat = (masked) => parseBullet(masked, 'Body format', 'markdown', ['markdown', 'storage']);

// `- **Hierarchy:** links`. `links` means the backend's hierarchy is body links the published page is
// edited into (ADR 0168); absent means `nested`, today's `parentId` nesting on `create`.
const parseHierarchy = (masked) => parseBullet(masked, 'Hierarchy', 'nested', ['nested', 'links']);

// Classifies `docs/agents/knowledge-base.md`. `docText === null` means the file is absent, which
// reads the same as a configured `none` backend. `local`/`none` publish nothing (a local backend's
// pages are repository files, ADR 0023) and `unconfigured` is a repo whose knowledge base is a real
// remote backend that has not been migrated to the `## Commands` shape yet.
function classifyBackend(docText) {
  if (docText === null) {
    return { kind: 'none', reason: 'no knowledge-base configuration (docs/agents/knowledge-base.md is absent) — nothing to publish' };
  }
  const m = docText.match(/^- \*\*Backend:\*\*\s*(.+)$/m);
  const firstWord = m ? m[1].trim().split(/\s+/)[0].toLowerCase().replace(/[.,;:]+$/, '') : null;
  if (firstWord === 'local' || firstWord === 'none') {
    return { kind: firstWord, reason: `the knowledge-base backend is ${firstWord} — nothing to publish` };
  }
  const lines = docText.replace(/\r\n/g, '\n').split('\n');
  const masked = maskDocument(lines);
  const commands = extractH2Section(lines, masked, 'Commands');
  if (commands === null) return { kind: 'unconfigured' };
  // `bodyFormat` rides on the same `templates` object rather than a sibling field: every function
  // between here and `publishPatch` already threads `templates` alone, and a patch is the only
  // caller that reads it.
  return { kind: 'remote', templates: { ...parseCommandsTemplates(commands), bodyFormat: parseBodyFormat(masked), hierarchy: parseHierarchy(masked) } };
}

// A backend command that still names `SUPERDEV_KB_` reads the environment variables superdev no longer passes (ADR 0207).
// Publishing, `--read`, and the parent-link edit (which runs inside a publish) reach this through `liveTemplates` before any backend call, so a stale
// command publishes nothing, leaves every staged page where it is, and tells the operator what to run.
function assertCurrentContract(templates) {
  const stale = VERBS.filter((verb) => templates[verb] && templates[verb].includes('SUPERDEV_KB_'));
  if (stale.length === 0) return;
  fail(
    `the ${stale.join(', ')} command(s) in docs/agents/knowledge-base.md still name SUPERDEV_KB_ ` +
      'variables, which superdev no longer passes — nothing published, every staged page kept; run /superdev:setup to rewrite the commands from the seed',
  );
}

// The templates every backend call runs with: refused when stale, then carrying the time bound and the
// operator configuration's `knowledge-base` section, both read from the checkout `cwd` (ADR 0207).
function liveTemplates(templates, cwd) {
  assertCurrentContract(templates);
  return { ...templates, timeoutMs: timeoutMs(cwd), operator: operatorSection(cwd, 'knowledge-base') };
}

module.exports = { parseCommandsTemplates, classifyBackend, liveTemplates };
