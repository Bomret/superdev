'use strict';

// consent-withdraw.js: `consent withdraw`, the verb that ends every merge consent standing on a run (ADR 0345, INV-0117, INV-0254, INV-0271). It asks
// for no proof, because it only takes a consent away. It holds the run lock a merge reads its consent and marks its start under, so a withdrawal
// lands before a merge, which then refuses, or after its mark, and then the verb says that the merge may have landed.

const path = require('path');
const { fail } = require('./refusal.js');
const { takeOption } = require('./options.js');
const { SESSION_ID_RE } = require('./session-transcript.js');
const { readLines, getHeader } = require('./ledger.js');
const { appendTrace, readRunTrace } = require('./trace-log.js');
const { withRunLock } = require('./run-digest.js');
const { conductorHolds, standingKinds, afkCovers } = require('./consent.js');
const { visible } = require('./printable.js');

// Whether a merge may have landed: the run is past its merge, or a merge script started and no `unmerged` mark follows that start. Every start
// counts, because the host also refuses a pull request an earlier unanswered call merged.
function mayHaveLanded(root, records) {
  if (['shipped', 'closed'].includes(getHeader(readLines(root), 'Stage'))) return true;
  const marks = records.filter((r) => r.kind === 'consent' && (r.op === 'merging' || r.op === 'unmerged'));
  return marks.some((r, i) => r.op === 'merging' && marks[i + 1]?.op !== 'unmerged');
}

// `consent withdraw --root <run-root> --session <uuid>`.
function verbConsentWithdraw(cwd, root, args) {
  const session = takeOption(args, '--session', 'consent withdraw: ');
  if (args.length) fail(`consent withdraw: unrecognized argument "${args[0]}"`);
  if (session === undefined || !SESSION_ID_RE.test(session)) fail('consent withdraw: --session needs the main session\'s id');
  const scope = path.basename(root);
  const { ended, landed } = withRunLock(root, () => {
    if (conductorHolds(root, false)) fail('consent withdraw: a conductor holds this run, and only the conductor stops it; nothing withdrawn');
    const records = readRunTrace(root);
    const before = { ended: standingKinds(records), landed: mayHaveLanded(root, records) };
    if (!appendTrace(root, { kind: 'consent', op: 'withdraw' })) {
      fail(`consent withdraw: the run trace cannot be written; nothing withdrawn, so a consent for scope ${scope} can still merge`);
    }
    return before;
  });
  console.log(ended.length ? `consent withdraw: ended ${ended.join(', ')} consent for scope ${visible(scope)}` : `consent withdraw: no consent stood for scope ${visible(scope)}`);
  if (landed) console.log('consent withdraw: the merge may have landed; read the pull request\'s merged state');
  if (afkCovers(cwd, session, scope)) console.log(`consent withdraw: afk consent still covers scope ${visible(scope)} for this session`);
}

module.exports = { verbConsentWithdraw };
