'use strict';

// push.js: the `push` verb, which puts a run's scope branch on the remote in the push mode the remote tip decides (ADR 0167, INV-0169).
// A remote tip is overwritten only where the run's record says this machine pushed or built on it and base holds its content, or where the remote's
// base has it in its history (`judgeReplace`, which `handover.js` judges by too).
// A push that landed is noted in the run's record of pushed tips (`push-record.js`). A branch the record says the remote held,
// and that it holds no more, is not put back.

const { gitSpawn, localRead, resolveCommit } = require('./git-spawn.js');
const { answered, gitOwnText, boundedNetwork, readRemoteTip, configuredRemotes, branchName, sameBranch, baseRef, baseHome } = require('./remote-ref.js');
const { fail } = require('./refusal.js');
const { takeOption, takeRootOption } = require('./options.js');
const { readLines, getHeader } = require('./ledger.js');
const { judgeContainment, unreadMark } = require('./containment.js');
const { operatorBoundMs } = require('./operator-config.js');
const { printable } = require('./printable.js');
const { stillAt, recordScopePush, confirmedTips, knownTips, expectedTip } = require('./push-record.js');

// A pushed outcome exits 0. Every outcome that pushed nothing exits with this status, apart from the 1 a usage
// refusal (`fail`) exits with, so a caller tells "the push did not happen" from "the call was wrong".
const NOT_PUSHED_EXIT = 3;

// Every network call carries this bound and a kill signal (INV-0009), the read of the remote's base included. A healthy fetch or push of a scope branch takes seconds. The operator configuration's `code-host.pushTimeoutMs`
// sets it (ADR 0207); `cwd` is any checkout of the repository.
const DEFAULT_TIMEOUT_MS = 60000;
const pushTimeoutMs = (cwd) => operatorBoundMs(cwd, 'code-host', 'pushTimeoutMs', DEFAULT_TIMEOUT_MS);
// How a network call its bound ended reads: the bound in milliseconds and the key that sets it, so the operator knows where to raise it.
const boundEnded = (cwd, signal) => `ended by its own bound of ${pushTimeoutMs(cwd)} ms (code-host.pushTimeoutMs in .superdev/info.json; signal ${signal})`;

// Git's own wording when the host rejects or never receives a credential: HTTP authentication, a prompt the
// disabled terminal could not show, an HTTP 401 or 403, and an SSH key the host refused. Every other failed fetch
// reads as an unreachable remote.
const CREDENTIAL_RE = /Authentication failed|could not read (Username|Password)|terminal prompts disabled|returned error: 40[13]|Permission denied \(|Access denied/i;

// Git's own words for a remote it could not talk to.
const UNREACHABLE_RE = /^fatal: (unable to access|Could not read from remote repository)|does not appear to be a git repository/m;

// Git's own status line for a one-ref push or delete: the first line of raw stderr, cut at `\n` and `\r`, whose first
// non-blank character is `!`, or null where git printed none. Git prints it before any line a remote's rejection reason
// adds, and opens the remote's other text with `remote: `, so every verdict reads this line alone (INV-0216).
const statusLine = (stderr) => (stderr || '').split(/[\r\n]/).find((line) => /^[ \t]*!/.test(line)) ?? null;

// Git's own lease rejection: a status line that opens with `! [rejected]` and names `stale info` or `fetch first`. A
// caller tests a call its bound ended before this, because such a call carries no verdict (INV-0009).
const leaseRejected = (stderr) => /^[ \t]*! \[rejected\].*\((stale info|fetch first)\)/.test(statusLine(stderr) || '');

// The remote declined the push: git's status line opens with `! [remote rejected]`. It settles the outcome as declined
// before any pattern over the rest of stderr, which the remote's reason may have written, names another.
const remoteDeclined = (stderr) => /^[ \t]*! \[remote rejected\]/.test(statusLine(stderr) || '');

// The remote's own refusal: git's status line where it opens with `! [remote rejected] <ref> (<reason>)`, filtered as
// `quotedLines` filters a line and with every URL in it replaced as `lastLine` replaces it, or null otherwise.
function remoteRejection(result, remote) {
  if (!remoteDeclined(result.stderr)) return null;
  return printable(statusLine(result.stderr)).trim().replace(URL_RE, shownRemote(remote));
}

// Every git call: no credential prompt, and the C locale, so the stderr the outcome is read from is git's own
// English text. `timeoutMs` replaces the bound of a network call, for `handover.js`, whose calls share one bound.
function gitCall(args, cwd, network, timeoutMs) {
  const opts = { env: { ...process.env, GIT_TERMINAL_PROMPT: '0', LC_ALL: 'C' }, stdio: ['ignore', 'pipe', 'pipe'] };
  if (network) Object.assign(opts, { timeout: timeoutMs ?? pushTimeoutMs(cwd), killSignal: 'SIGKILL' });
  return gitSpawn(args, cwd, opts);
}

// The `--root`, `--remote`, and `--base` flags of `verb`, each named in `required` given. `handover.js` parses with it too.
function parseArgs(args, verb, required) {
  const opts = {};
  const flags = { '--root': 'root', '--remote': 'remote', '--base': 'base' };
  const ownFlag = (v) => Object.hasOwn(flags, v);
  const rest = [...args];
  while (rest.length) {
    const flag = rest[0];
    if (!ownFlag(flag)) fail(`${verb}: unrecognized argument "${flag}"`);
    // A remote or base is free text that may start with `--` and reaches git as an operand; `--root` is a path, so any option-shaped word refuses.
    opts[flags[flag]] = flag === '--root' ? takeRootOption(rest, `${verb}: `) : takeOption(rest, flag, `${verb}: `, ownFlag);
  }
  for (const flag of required) if (opts[flags[flag]] === undefined) fail(`${verb} needs ${flag} <value>`);
  return opts;
}

function report(word, lines) {
  console.log([word, ...lines].join('\n'));
  if (word !== 'pushed' && word !== 'overwritten') process.exitCode = NOT_PUSHED_EXIT;
}

function verbPush(cwd, args) {
  const { root, remote, base } = parseArgs(args, 'push', ['--root', '--remote', '--base']);
  const branch = getHeader(readLines(root), 'Branch');
  if (!branch) fail(`push: the ledger under ${root} carries no **Branch:** line`);
  const ref = `refs/heads/${branch}`;
  // The verb pushes only the scope branch, never base, whichever way --base spells it and whichever remote it names.
  const remotes = [remote, ...configuredRemotes(cwd, 'push')];
  if (sameBranch(branch, base, remotes)) fail(`push: the **Branch:** line names the base branch ${base}; push never pushes base`);
  const local = resolveCommit(ref, cwd);
  if (!local) fail(`push: the branch ${branch} does not resolve to a commit`);
  // Run by hand on any outcome that pushed nothing. A plain push never overwrites: the remote rejects a push that
  // is no fast-forward.
  const shown = shownRemote(remote);
  const byHand = `run by hand: git push -u ${shown} ${shellWord(branch)}`;
  const send = (flags, word) => {
    if (push(cwd, remote, ref, flags, word, byHand) && stillAt(cwd, branch, local)) recordScopePush(root, branch, local);
  };

  try {
    judgeAndSend({ cwd, root, remote, remotes, base, branch, ref, local, send, byHand });
  } catch (e) {
    if (!e.noVerdict) throw e;
    // A local read a signal ended leaves no verdict on the remote tip (INV-0009), so nothing is pushed.
    report('refused', [`the remote ${shown} ${branch} was not judged, and nothing was pushed`, unreadMark({ unread: e.noVerdict }), byHand]);
  }
}

// Reads the remote tip of the scope branch and takes the push mode it decides.
function judgeAndSend({ cwd, root, remote, remotes, base, branch, ref, local, send, byHand }) {
  const shown = shownRemote(remote);
  // A call its bound ended carries no verdict (INV-0009), whatever stderr it left.
  const failed = (result, name) => (result === null || result.signal != null
    ? report('timed-out', [`the fetch of ${shown} ${name} was ${boundEnded(cwd, result ? result.signal : 'SIGKILL')}`, byHand])
    : report(failedFetchWord(result), [lastLine(result, remote), byHand]));
  const read = readRemoteTip(cwd, boundedNetwork(cwd, pushTimeoutMs(cwd)), remote, ref);
  if (read.moved) return report('push-failed', ['the remote branch moved since it was read', byHand]);
  if ('failed' in read) return failed(read.failed, branch);
  const { tip } = read;
  // A branch the remote held and holds no more is not put back.
  const expected = !tip && expectedTip(root, branch);
  if (expected) return report('remote-gone', [`the remote no longer has ${branch}, which it held at ${expected}; another machine may have landed or deleted it, so nothing was pushed`, byHand]);
  if (!tip || answered('merge-base', ['merge-base', '--is-ancestor', '--end-of-options', tip, local], cwd).status === 0) {
    return send([], 'pushed');
  }
  // The read of base carries a bound of its own.
  const judged = judgeReplace(cwd, boundedNetwork(cwd, pushTimeoutMs(cwd)), remote, root, branch, base, remotes, tip);
  // The lease names the exact tip judged: a remote that moved since rejects the push (INV-0169).
  if (judged.replace) return send([`--force-with-lease=${ref}:${tip}`], 'overwritten');
  if ('failed' in judged) return failed(judged.failed, base);
  if (judged.moved) return report('push-failed', ['the remote base branch moved since it was read', byHand]);
  if (!judged.against) return report('push-failed', [`the remote has no branch ${printable(branchName(base, [remote]))} to judge its tip against`, byHand]);
  const [head, ...rest] = refusalLines(cwd, `the remote ${shown} ${branch}`, tip, base, judged);
  return report('refused', [head, ...rest.map((l) => `  ${l}`), byHand]);
}

// Whether a push may replace `tip`, which the remote holds of the scope or integration branch `branch` and which is no ancestor
// of the local tip (INV-0169): `{ replace: true }`, or `{ against, own }`, the remote base's tip it was refused against and
// whether `tip` is on this machine's record of pushed tips, or what `readRemoteTip` answers where the remote gave no base to judge by.
// `remotes` are the remotes `base` may carry the prefix of. A tip on record needs base to hold its content
// (`## Containment`), and the base this machine holds judges first, at no network cost. Any other tip has to be in the
// history of the remote's own base: content does not tell that a tip takes work back. A base with another remote's prefix
// is no branch of `remote`, which then has no base to judge by. A read a signal ended refuses as no verdict (INV-0009).
function judgeReplace(cwd, network, remote, root, branch, base, remotes, tip) {
  const own = confirmedTips(root).get(branch) === tip || knownTips(root, branch).includes(tip);
  const held = (against) => {
    if (!own) return answered('merge-base', ['merge-base', '--is-ancestor', '--end-of-options', tip, against], cwd).status === 0;
    const { verdict, unread } = judgeContainment(cwd, against, tip, null);
    if (unread) fail(`git ${unread.verb} was ended by signal ${unread.signal}`, { noVerdict: unread });
    return verdict === 'contained';
  };
  if (own && held(baseRef(base, remotes))) return { replace: true };
  const home = baseHome(base, remote, remotes);
  const fresh = home.remote === remote ? readRemoteTip(cwd, network, remote, `refs/heads/${home.name}`) : { tip: null };
  if (!fresh.tip) return fresh;
  return held(fresh.tip) ? { replace: true } : { against: fresh.tip, own };
}

// What a person does about a refused remote branch, printed above the hand command, which the remote rejects until then.
const RESOLVE = 'look at these commits; once none of them is needed, delete or rename the remote branch and run the command below';

// The lines of a refusal `judgeReplace` answered: why, the commits of `tip` the remote's base does not have, and `RESOLVE`.
const refusalLines = (cwd, subject, tip, base, { against, own }) => [
  own ? `${subject} at ${tip} carries commits base ${base} does not hold:` : `${subject} at ${tip} is not on this machine's record of pushed tips, and is not in the history of base ${base}, as after a squash merge or a push from elsewhere:`,
  ...commitLines(cwd, `${against}..${tip}`, `${base}..${tip}`),
  RESOLVE,
];

// The commits `range` holds, one printable line each, or a line saying `shown` could not be listed.
function commitLines(cwd, range, shown) {
  const listed = localRead(['log', '--oneline', '--no-decorate', '--end-of-options', range], cwd);
  return listed.status === 0 ? listed.stdout.split('\n').filter(Boolean).map(printable) : [`(could not list ${shown})`];
}

// Pushes `ref` and reports the outcome. Returns whether the push landed.
function push(cwd, remote, ref, flags, word, byHand) {
  const pushed = gitCall(['push', '-u', ...flags, '--end-of-options', remote, `${ref}:${ref}`], cwd, true);
  if (pushed.signal != null) report('timed-out', [`the push was ${boundEnded(cwd, pushed.signal)}`, byHand]);
  else if (pushed.status === 0) report(word, [`${shownRemote(remote)} ${ref.slice('refs/heads/'.length)}`]);
  else report('push-failed', [remoteRejection(pushed, remote) || lastLine(pushed, remote), byHand]);
  return pushed.status === 0;
}

// The outcome of a fetch that failed with a status of its own, of the branch or of base: a rejected
// credential when git's stderr says so, an unreachable remote otherwise.
function failedFetchWord(result) {
  return CREDENTIAL_RE.test(result.stderr || '') ? 'credential-rejected' : 'unreachable';
}

// How a remote prints in any output line: its name, or `<remote>` where it is a URL, so no output shows a remote URL
// or a credential: a remote may be given as a URL, and a URL may carry a token.
const shownRemote = (remote) => (remote && !/:\/\/|@/.test(remote) ? remote : '<remote>');

// One word of a hand command: git allows shell syntax such as `;` or `$` in a branch name, so any word with such a character is quoted.
const shellWord = (word) => (/^[\w./:=-]+$/.test(word) ? word : `'${word.replace(/'/g, `'\\''`)}'`);

// The filter (`lib/printable.js`, INV-0216) runs before any URL is replaced, so a control character spliced into a
// credential URL cannot hide it from `URL_RE`.
const quotedLines = (result) => (result.stderr || '').split(/[\r\n]/).map((l) => printable(l).trim()).filter(Boolean);

// Git's last stderr line among `quotedLines` names why a call failed, with every URL in it replaced by the remote as
// it prints: git prints the URL it could not reach.
const URL_RE = /[a-zA-Z][a-zA-Z0-9+.-]*:\/\/[^\s'"]+|[^\s'"@/]+@[^\s'":/]+:[^\s'"]+/g;
function lastLine(result, remote) {
  const lines = quotedLines(result);
  if (!lines.length) return `git exited ${result.status}`;
  return lines[lines.length - 1].replace(URL_RE, shownRemote(remote));
}

module.exports = { verbPush, judgeReplace, refusalLines, commitLines, RESOLVE, parseArgs, gitCall, lastLine, shownRemote, shellWord, boundEnded, pushTimeoutMs, CREDENTIAL_RE, UNREACHABLE_RE, leaseRejected, remoteRejection, statusLine, remoteDeclined, gitOwnText };
