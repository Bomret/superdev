'use strict';

// remote-ref.js: reading a remote's branch by its own name, never through FETCH_HEAD or a spelling a tag can answer (ADR 0354,
// INV-0009).

const { gitSpawn, localRead, refResolves, refuseKilled } = require('./git-spawn.js');
const { fail } = require('./refusal.js');
const { operatorBoundMs } = require('./operator-config.js');

// A local read whose answer an outcome stands on. One a signal ended refuses as no verdict (INV-0009).
function answered(verb, args, cwd) {
  const result = localRead(args, cwd);
  refuseKilled(verb, result);
  return result;
}

// The stderr lines git wrote itself: raw stderr cut at `\n` and `\r`, without each line git opens with `remote: `, so
// a pattern naming a credential or an unreachable remote never matches the remote's own text (INV-0216).
const gitOwnText = (stderr) => (stderr || '').split(/[\r\n]/).filter((line) => !line.startsWith('remote:')).join('\n');

// A fetch that failed because the remote has no ref of the name it asked for: the remote answered. Returns that name, or null.
function missingRef(fetched) {
  if (!fetched || fetched.signal != null) return null;
  const match = /^fatal: couldn't find remote ref (\S+)/m.exec(gitOwnText(fetched.stderr));
  return match && match[1];
}

// The bound of a network git call, which also carries a kill signal (INV-0009). A healthy fetch or push of a scope branch takes
// seconds. The operator configuration's `code-host.pushTimeoutMs` sets it (ADR 0207); `cwd` is any checkout of the repository.
const DEFAULT_TIMEOUT_MS = 60000;
const pushTimeoutMs = (cwd) => operatorBoundMs(cwd, 'code-host', 'pushTimeoutMs', DEFAULT_TIMEOUT_MS);

// One time bound of `ms` that network calls share, as the function that runs such a git call under what remains of it, or
// answers null where nothing remains and the call did not start. Only the time spent in those calls is taken off it, so a local
// read keeps its own bound. A call the bound ended spends all of it, whatever the clock then reads. No call prompts for a
// credential, and each runs under the C locale, so the stderr an outcome is read from is git's own English text.
function boundedNetwork(cwd, ms) {
  let remaining = ms;
  return (args) => {
    if (!remaining) return null;
    const start = Date.now();
    const env = { ...process.env, GIT_TERMINAL_PROMPT: '0', LC_ALL: 'C' };
    const result = gitSpawn(args, cwd, { env, stdio: ['ignore', 'pipe', 'pipe'], timeout: remaining, killSignal: 'SIGKILL' });
    remaining = result.signal != null ? 0 : Math.max(0, remaining - (Date.now() - start));
    return result;
  };
}

// The commit the remote's ref `ref` names, brought to this machine: `{ tip }`, null where the remote has no such ref,
// `{ failed }`, the result of a call that did not succeed or null where it never started, or `{ moved: true }` where the ref
// moved between the calls. `network` runs one git call under its caller's bound.
function readRemoteTip(cwd, network, remote, ref) {
  // The tip comes from the call's own stdout, which no parallel fetch can replace, as it can FETCH_HEAD.
  const listed = network(['ls-remote', '--end-of-options', remote, ref]);
  if (listed === null || listed.status !== 0) return { failed: listed };
  // ls-remote matches a pattern against the tail of each ref name, so only the exact name counts.
  const line = listed.stdout.split('\n').find((l) => l.split('\t')[1] === ref);
  if (!line) return { tip: null };
  const tip = line.split('\t')[0];
  const held = () => answered('cat-file', ['cat-file', '-e', `${tip}^{commit}`], cwd).status === 0;
  if (held()) return { tip };
  // `--refmap=` writes no remote-tracking ref: the fetch brings the commits alone.
  const fetched = network(['fetch', '--no-tags', '--refmap=', '--end-of-options', remote, ref]);
  if (missingRef(fetched)) return { moved: true };
  if (fetched === null || fetched.status !== 0) return { failed: fetched };
  return held() ? { tip } : { moved: true };
}

// The remotes `git remote` lists. A read a signal ended refuses as no verdict, never as an unnamed remote (ADR 0290).
function configuredRemotes(cwd, verb) {
  const listed = answered('remote', ['remote'], cwd);
  if (listed.status !== 0) fail(`${verb}: git cannot list the remotes (exit ${listed.status})`);
  return listed.stdout.split('\n').filter(Boolean);
}

// A branch or ref spelling as the branch name alone: without `refs/heads/`, `heads/`, or a remote's prefix.
function branchName(spelling, remotes) {
  const prefixes = ['refs/heads/', 'heads/', ...remotes.flatMap((r) => [`refs/remotes/${r}/`, `remotes/${r}/`, `${r}/`])];
  const prefix = prefixes.find((p) => spelling.startsWith(p));
  return prefix ? spelling.slice(prefix.length) : spelling;
}

// Whether two spellings name one branch. Compared in lower case, because a case-insensitive file system resolves `Main` to `main`.
const sameBranch = (a, b, remotes) => branchName(a, remotes).toLowerCase() === branchName(b, remotes).toLowerCase();

// The full ref a `--base` spelling names here: a remote's prefix names its remote-tracking ref, and a bare name the local
// branch, never the tag of that name git would resolve first.
function baseRef(base, remotes) {
  if (base.startsWith('refs/')) return base;
  if (/^(heads|remotes)\//.test(base)) return `refs/${base}`;
  return `refs/${remotes.some((r) => base.startsWith(`${r}/`)) ? 'remotes' : 'heads'}/${base}`;
}

// The configured remotes, read only where `base` could carry one's prefix: any other spelling names the same ref without
// them, so a bare name meets no failing `git remote` read.
const remotesFor = (cwd, base, verb) => (base.includes('/') && !/^(refs|heads|remotes)\//.test(base) ? configuredRemotes(cwd, verb) : []);

// What a verb judges for a `--base` that may also be a commit: the branch `baseRef` names where there is one, and the
// spelling as typed where neither that branch nor a tag answers for it, as a commit id or `HEAD` does. Where only a tag
// does, the branch's full ref, which does not resolve. A configured remote's prefix names its tracking ref, resolved or
// not: git reads the spelling as typed as a local branch of that name.
function typedBase(cwd, base, verb) {
  const full = baseRef(base, remotesFor(cwd, base, verb));
  if (full === `refs/remotes/${base}`) return full;
  return refResolves(full, cwd) || refResolves(`refs/tags/${base}`, cwd) ? full : base;
}

// The remote to refetch `from` from, which `typedBase` answered for `base`, or null for none: a commit, such as an id or
// `HEAD`, names no branch a remote could be asked for, and another remote's tracking ref is no branch of `remote`.
function refetchRemote(cwd, base, from, remote) {
  if (from === `refs/remotes/${base}` && !base.startsWith(`${remote}/`)) return null;
  return !from.startsWith('refs/') && refResolves(from, cwd) ? null : remote;
}

// Where `base` lives for a verb that asks `remote` for it: `{ remote, name }`. Another of `remotes`' prefix names that
// remote's branch, so a branch of the literal spelling on `remote` is no base.
function baseHome(base, remote, remotes) {
  const own = remote ? [remote] : [];
  const other = remotes.find((r) => r !== remote && base.startsWith(`${r}/`));
  return other ? { remote: other, name: base.slice(other.length + 1) } : { remote, name: branchName(base, own) };
}

module.exports = { answered, gitOwnText, missingRef, pushTimeoutMs, boundedNetwork, readRemoteTip, configuredRemotes, branchName, sameBranch, baseRef, remotesFor, typedBase, refetchRemote, baseHome };
