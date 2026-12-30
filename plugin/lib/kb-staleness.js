'use strict';

// kb-staleness.js: the staleness check of publish-kb.js (ADR 0302, INV-0219). It counts the base commits past a scope's
// Merge stamp and fails closed: every comparison it cannot make reads as a stop, never as "not stale". A staging
// directory with no stamp takes no check. Outside text it prints passes through
// `printable.js` (INV-0216): the ref and the hand command through `visible`, the remote through `shownRemote` too.

const path = require('path');
const { spawnSync } = require('child_process');
const { readStamp } = require('./kb-merge-stamp.js');
const { localRead } = require('./git-spawn.js');
const { shownRemote } = require('./remote.js');
const { printable, visible } = require('./printable.js');
const { remotesFor, baseHome } = require('./remote-ref.js');

const LISTED = 10;
const SCOPE_JS = path.join(__dirname, '..', 'scripts', 'scope.js');

// One `scope.js config <key>` read in `cwd`: `{ value }` (null where the document holds none) or `{ failure }`.
function configValue(key, cwd) {
  const r = spawnSync(process.execPath, [SCOPE_JS, 'config', key], { cwd, encoding: 'utf8', timeout: 60000, killSignal: 'SIGKILL' });
  if (r.status !== 0) {
    const why = (r.stderr || '').trim().split('\n')[0] || (r.signal ? `ended by signal ${r.signal}` : 'it could not run');
    return { failure: `\`scope.js config ${key}\` refused (${printable(why)})` };
  }
  const value = r.stdout.trim();
  return { value: value === 'absent' || value === '' ? null : value };
}

// `null` where the base has not moved past the stamp, or the directory holds none. Otherwise the stop's message, which
// names what was found or what could not be read.
function checkStaleness(mainCheckout, scopeDir) {
  const stamp = readStamp(scopeDir);
  if (stamp.kind === 'absent') return null;
  const cannot = (what, fetch) => `could not check whether the base moved past the staged pages: ${what}${fetch ? ` — fetch with ${fetch}` : ''}`;
  if (stamp.kind === 'unreadable') return cannot(`the merge stamp .merge-stamp cannot be read (${printable(stamp.reason)})`);
  if (stamp.kind === 'malformed') {
    return cannot(`the merge stamp .merge-stamp holds "${printable(stamp.text).slice(0, 80)}", which is not a full commit sha`);
  }
  const remote = configValue('remote', mainCheckout);
  if (remote.failure) return cannot(remote.failure);
  const base = configValue('base', mainCheckout);
  if (base.failure) return cannot(base.failure);
  let home;
  try {
    const named = base.value || 'main';
    home = baseHome(named, remote.value, remotesFor(mainCheckout, named, 'publish-kb'));
  } catch (e) {
    if (!e.noVerdict && !e.isRefusal) throw e;
    return cannot(printable(e.message));
  }
  const { name: branch, remote: owner } = home;
  // Read by its full ref, never the tag of the base branch's name, which git resolves first; `label` names it in the message.
  // What prints of them passes `shownRemote` and `visible`: `ref` itself stays as written for git.
  const shownOwner = owner ? visible(shownRemote(owner)) : null;
  const label = shownOwner ? `${shownOwner}/${visible(branch)}` : visible(branch);
  const ref = owner ? `refs/remotes/${owner}/${branch}` : `refs/heads/${branch}`;
  const fetch = shownOwner ? `git fetch ${shownOwner} refs/heads/${visible(branch)}` : null;

  // A read a signal ended carries no verdict (INV-0009): it reads as a failed check, never as an absence.
  const ended = (verb, r) => (r.status === null && r.signal != null ? cannot(`git ${verb} ended by signal ${r.signal}`) : null);
  const resolves = (rev) => localRead(['rev-parse', '--verify', '--quiet', `${rev}^{commit}`], mainCheckout);
  const stampRead = resolves(stamp.sha);
  if (ended('rev-parse', stampRead)) return ended('rev-parse', stampRead);
  if (stampRead.status !== 0) return cannot(`the merge stamp commit ${stamp.sha} is not in this checkout`, fetch);
  const refRead = resolves(ref);
  if (ended('rev-parse', refRead)) return ended('rev-parse', refRead);
  if (refRead.status !== 0) return cannot(`${label} is not in this checkout`, fetch);
  const list = localRead(['rev-list', `${stamp.sha}..${ref}`], mainCheckout);
  if (ended('rev-list', list)) return ended('rev-list', list);
  if (list.status !== 0) return cannot(`git rev-list ${stamp.sha.slice(0, 12)}..${label} failed`);
  const shas = list.stdout.split('\n').filter(Boolean);
  if (shas.length === 0) return null;
  const shown = localRead(['show', '-s', '--format=%h %s', ...shas.slice(0, LISTED)], mainCheckout);
  if (ended('show', shown)) return ended('show', shown);
  if (shown.status !== 0) return cannot(`git show of the commits past the stamp failed`);
  const lines = shown.stdout.split('\n').filter(Boolean).map((l) => `  ${printable(l)}`);
  const rest = shas.length - LISTED;
  if (rest > 0) lines.push(`  and ${rest} more`);
  const n = shas.length;
  return `${label} holds ${n} commit${n === 1 ? '' : 's'} past the merge stamp ${stamp.sha.slice(0, 12)}, so the staged pages may describe code the base has since changed:\n${lines.join('\n')}`;
}

module.exports = { checkStaleness };
