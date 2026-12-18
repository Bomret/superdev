'use strict';

// child-run.js: the `child` verb, which runs a command under a wall-clock deadline and ends its whole process tree once the deadline passes (ADR 0336, INV-0259).

const { signals } = require('os').constants;
const { fail } = require('./refusal.js');
const { superviseRuns } = require('./run-supervision.js');

// The longest deadline: 24 days, under the 2^31-1 ms above which Node's `setTimeout` fires at once.
const MAX_DEADLINE_S = 2073600;

// The deadline `value` names, in whole seconds, refused unless it is a whole number from 1 to MAX_DEADLINE_S. `verb` names the
// refusing verb.
function deadlineSeconds(value, verb) {
  if (typeof value !== 'string' || !/^[1-9]\d*$/.test(value) || Number(value) > MAX_DEADLINE_S) {
    fail(`${verb}: --deadline needs a whole number of seconds from 1 to ${MAX_DEADLINE_S}, not ${JSON.stringify(value === undefined ? '' : value)}`);
  }
  return Number(value);
}

// One word as `sh` reads it back, always single-quoted, so no word is joined raw.
const shWord = (w) => `'${w.replace(/'/g, "'\\''")}'`;

// `child --deadline <seconds> -- <program> <arg>…`: starts the command through the run-supervision watcher, in a process group of its
// own, from the current directory, with the verb's stdin, stdout, and stderr and the caller's environment. Every word after `--`
// belongs to the command. The deadline counts from the watcher's `started` report.
// - A command that ends first gives its own exit status, or 128 plus the signal number for a signal; the verb writes nothing to
//   stdout. A command that exits on its own while the deadline fires reports its own end.
// - Once the deadline passes, the watcher ends the command's tree (`stopTree` in run-supervision.js: its group, every descendant
//   `ps` finds by parent pid, SIGTERM, then SIGKILL after a grace for a bounded time, survivors named on stderr; `taskkill /t /f` on Windows). The verb then prints one line naming
//   the timeout and the deadline on stderr and exits 124.
// - A verb that dies, by an interrupt or by SIGKILL, closes the watcher's channel, and the watcher ends the tree the same way. An
//   interrupt exits 128 plus its signal number.
// - A missing or malformed deadline, or no command, is refused with exit 1 before anything starts.
// What the stop cannot reach: a process already re-parented to init when the stop begins.
function verbChild(cwd, args) {
  const sep = args.indexOf('--');
  const head = sep < 0 ? args : args.slice(0, sep);
  const words = sep < 0 ? [] : args.slice(sep + 1);
  const form = 'child --deadline <seconds> -- <program> <arg>…';
  const at = head.indexOf('--deadline');
  if (at < 0) fail(`child: needs --deadline <seconds> (${form})`);
  const seconds = deadlineSeconds(head[at + 1], 'child');
  const extra = head.filter((_, i) => i !== at && i !== at + 1);
  if (extra.length) fail(`child: unrecognized argument ${JSON.stringify(extra[0])} (${form})`);
  if (!words.length) fail(`child: needs a command after \`--\` (${form})`);
  let timer = null;
  const sup = superviseRuns(['inherit', 'inherit', 'inherit'], 'SIGTERM', {
    onStart: () => { timer = setTimeout(() => sup.deadline(), seconds * 1000); },
  });
  const stop = (sig) => () => {
    sup.detach();
    process.exit(128 + signals[sig]);
  };
  for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(sig, stop(sig));
  sup.run(words.map(shWord).join(' '), cwd, false, false, undefined, true).then(({ code, signal, error, timedOut }) => {
    clearTimeout(timer);
    sup.stop();
    if (timedOut) {
      process.stderr.write(`child: the command timed out after its deadline of ${seconds} s and was ended with every process it started\n`);
      process.exit(124);
    }
    if (error) {
      process.stderr.write(`child: cannot run sh: ${error}\n`);
      process.exit(127);
    }
    if (signal) process.exit(128 + signals[signal]);
    process.exit(code);
  });
}

module.exports = { MAX_DEADLINE_S, deadlineSeconds, verbChild };
