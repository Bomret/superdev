'use strict';

// gate.js: the `gate` verb of scope.js, the one place a marked gate's satisfaction is decided (INV-0222, ADR 0305), and the cycle check over the blocker edges the skills feed it.

const { fail } = require('./refusal.js');
const { VERSION_RE } = require('./conduct-record.js');
const { maskFencedLines, startsWithGateMarker } = require('./md-sections.js');
const { printable } = require('./printable.js');

const KINDS = ['base', 'release'];
const GATE_PREFIX = '**Gate:** ';
const CLEARED_PREFIX = '**Gate cleared:** ';
const linesOf = (text) => text.split('\n').map((l) => l.replace(/\r$/, ''));

// `**Gate:** base <key>` or `**Gate:** release <key> <target>`; the target is the rest of the line after the key, trimmed.
// Store or caller text in a message or an output line passes `printable` (INV-0216); every decision reads it as written.
function parseGate(line) {
  const m = /^(\S+)(?: (\S+)(?:\s+([\s\S]*\S))?)?\s*$/.exec(line.slice(GATE_PREFIX.length).trim());
  if (!m) fail(`gate: "${printable(line)}" is a malformed Gate line (<kind> <key>[ <target>], single spaces)`);
  const [, kind, key, target] = m;
  if (!KINDS.includes(kind)) fail(`gate: unknown gate kind in "${printable(line)}" (base or release)`);
  if (!key) fail(`gate: no producer slice key in "${printable(line)}"`);
  if (kind === 'release' && !target) fail(`gate: a release gate names the producer target after the key: "${printable(line)}"`);
  if (kind === 'base' && target) fail(`gate: a base gate takes no target: "${printable(line)}"`);
  return { kind, key, line };
}

// `**Gate cleared:** <kind> <producer component>[ <version>]`, single spaces, the version last and only for release.
// `components` holds the passed blocker components: a component name may hold spaces and digits, so they decide where a name ends.
function parseCleared(line, components) {
  const rest = line.slice(CLEARED_PREFIX.length);
  const bad = (why) => fail(`gate: "${printable(line)}" is no Gate-cleared line (${why})`);
  if (rest !== rest.trim() || rest.includes('  ')) bad('fields are separated by single spaces');
  const sp = rest.indexOf(' ');
  const kind = sp < 0 ? rest : rest.slice(0, sp);
  const tail = sp < 0 ? '' : rest.slice(sp + 1);
  if (!KINDS.includes(kind)) bad('unknown kind');
  if (!tail) bad('no producer component');
  const cut = tail.lastIndexOf(' ');
  if (kind === 'base') {
    // The whole tail naming a passed component is that component; a passed component plus a version-form token is a version a base line must not carry.
    if (!components.has(tail) && cut >= 0 && components.has(tail.slice(0, cut)) && VERSION_RE.test(tail.slice(cut + 1))) bad('a base line carries no version');
    return { kind, component: tail };
  }
  if (cut < 0 || components.has(tail)) bad('a release line carries a version');
  const version = tail.slice(cut + 1);
  if (!VERSION_RE.test(version)) bad('the version is outside the version form');
  return { kind, component: tail.slice(0, cut), version };
}

function check(args, stdin) {
  const blockers = new Map();
  const argv = args.slice();
  while (argv.length) {
    const flag = argv.shift();
    const value = argv.shift();
    if (flag !== '--blocker' || !value) fail('gate check takes only --blocker <key>=<component>');
    const eq = value.indexOf('=');
    if (eq < 1 || eq === value.length - 1) fail(`gate check: --blocker "${printable(value)}" is not <key>=<component>`);
    const key = value.slice(0, eq);
    if (blockers.has(key)) fail(`gate check: --blocker ${printable(key)} given twice`);
    blockers.set(key, value.slice(eq + 1));
  }
  if (!stdin.trim()) fail('gate check: the slice body on stdin is empty');
  const gates = [];
  const cleared = [];
  const components = new Set(blockers.values());
  // A line inside a fenced code block is a quoted example, never a marker.
  for (const line of maskFencedLines(linesOf(stdin), 'gate check: the slice body', 'read')) {
    if (line.startsWith(GATE_PREFIX)) gates.push(parseGate(line));
    else if (line.startsWith(CLEARED_PREFIX)) cleared.push(parseCleared(line, components));
    else if (startsWithGateMarker(line)) fail(`gate: "${printable(line)}" holds a Gate marker but does not start with "**Gate:** " or "**Gate cleared:** "`);
  }
  for (const g of gates) if (!blockers.has(g.key)) fail(`gate check: the Gate line for ${printable(g.key)} names no cross-repository blocker: "${printable(g.line)}"`);
  let satisfied = true;
  for (const g of gates) {
    const ok = cleared.some((c) => c.kind === g.kind && c.component === blockers.get(g.key));
    if (!ok) satisfied = false;
    console.log(`${ok ? 'cleared' : 'open'} ${g.kind} ${printable(g.key)}`);
  }
  console.log(satisfied ? 'satisfied' : 'unsatisfied');
}

// The first cycle found walking keys, and each key's blockers, in lexical order, rotated to start at its smallest key.
function cycle(stdin) {
  const out = new Map();
  for (const line of linesOf(stdin)) {
    if (!line.trim()) continue;
    const m = /^(\S+) (\S+)$/.exec(line);
    if (!m) fail(`gate cycle: "${printable(line)}" is not "<from> <to>"`);
    if (!out.has(m[1])) out.set(m[1], new Set());
    out.get(m[1]).add(m[2]);
  }
  const done = new Set();
  const stack = [];
  const visit = (k) => {
    const at = stack.indexOf(k);
    if (at >= 0) return stack.slice(at);
    if (done.has(k)) return null;
    stack.push(k);
    for (const next of [...(out.get(k) || [])].sort()) {
      const found = visit(next);
      if (found) return found;
    }
    stack.pop();
    done.add(k);
    return null;
  };
  for (const k of [...out.keys()].sort()) {
    const found = visit(k);
    if (found) {
      const low = found.indexOf([...found].sort()[0]);
      return console.log('cycle ' + found.slice(low).concat(found.slice(0, low)).map(printable).join(' '));
    }
  }
  console.log('none');
}

function verbGate(args, stdin) {
  const [sub, ...rest] = args;
  if (sub === 'check') return check(rest, stdin || '');
  if (sub === 'cycle') {
    if (rest.length) fail('gate cycle takes no argument; the edges are read on stdin');
    return cycle(stdin || '');
  }
  return fail('gate needs check or cycle');
}

module.exports = { verbGate };
