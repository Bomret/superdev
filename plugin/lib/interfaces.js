'use strict';

// interfaces.js: the `interfaces` verb, which rebuilds `<run-root>/interfaces.md` from the interface blocks of the
// scope's slice merge commits (ADR 0353; the block's form is `references/commit-messages.md`'s `## A slice merge's body`).

const path = require('path');
const { fail } = require('./refusal.js');
const { localRead, refuseKilled } = require('./git-spawn.js');
const { readLines, getHeader } = require('./ledger.js');
const { writeFileAtomic } = require('./atomic-write.js');

const OPEN = 'Interfaces decided:';
const CLOSE = 'End of interfaces.';

// The body line of a work-in-progress commit (`references/commit-messages.md`'s `## A work-in-progress commit`). A message
// that holds it tells of no landed slice.
const WIP_LINE = 'Work in progress: this commit finishes no slice.';
const isWorkInProgress = (message) => message.split('\n').some((l) => l.trimEnd() === WIP_LINE);

// A git read that must answer: any other end refuses, so a failed read never reads as "nothing there" (INV-0009).
function read(args, cwd) {
  const result = localRead(args, cwd, { maxBuffer: 1 << 28 });
  refuseKilled(args[0], result);
  if (result.status !== 0) fail(`interfaces: git ${args[0]} failed — interfaces.md is left as it was`);
  return result.stdout;
}

// The slice id a merge message names above its block, or undefined, the block's lines, and whether the block lacks its
// closing line. A block without it is no block. `unfinished` is true where the text above the block marks work in progress.
function parseMessage(message, scope) {
  const lines = message.split('\n').map((l) => l.trimEnd());
  const open = lines.indexOf(OPEN);
  const prefix = `Merged slice: slice/${scope}/`;
  const above = lines.slice(0, open < 0 ? lines.length : open);
  const named = above.find((l) => l.startsWith(prefix));
  const close = open < 0 ? -1 : lines.indexOf(CLOSE, open + 1);
  return {
    unfinished: isWorkInProgress(above.join('\n')),
    id: named ? named.slice(prefix.length) : undefined,
    block: close < 0 ? [] : lines.slice(open + 1, close).filter((l) => l !== ''),
    unclosed: open >= 0 && close < 0,
  };
}

// The slice id of each local slice branch of the scope, by its tip.
function sliceTips(cwd, scope) {
  const prefix = `refs/heads/slice/${scope}/`;
  const listed = read(['for-each-ref', '--format=%(objectname) %(refname)', prefix], cwd);
  return new Map(listed.split('\n').filter(Boolean).map((line) => {
    const [tip, ref] = line.split(' ');
    return [tip, ref.slice(prefix.length)];
  }));
}

function verbInterfaces(cwd, root, base) {
  const scope = path.basename(root);
  const branch = getHeader(readLines(root), 'Branch');
  if (!branch) fail('interfaces: the ledger records no branch');
  // `for-each-ref` exits 0 on an absent ref, so a failed read stays apart from a branch that is not there.
  const integration = `refs/heads/integration/${scope}`;
  const tipRefs = [`refs/heads/${branch}`];
  if (read(['for-each-ref', '--format=%(refname)', integration], cwd).split('\n').includes(integration)) tipRefs.push(integration);
  const log = read(['log', '-z', '--topo-order', '--reverse', '--merges', '--no-show-signature', '--encoding=UTF-8', '--format=%P%x00%B', ...tipRefs, `^${base}`, '--'], cwd);
  const tips = sliceTips(cwd, scope);
  // Each merged slice's block, empty where it decided none, in the order of its first merge.
  const merged = new Map();
  const fields = log.split('\0');
  for (let i = 0; i + 1 < fields.length; i += 2) {
    const { unfinished, id: named, block, unclosed } = parseMessage(fields[i + 1], scope);
    if (unfinished) continue;
    const id = named ?? tips.get(fields[i].split(' ')[1]);
    if (id !== undefined && unclosed) console.error(`interfaces: slice ${id}'s merge message has no "${CLOSE}" line — its interfaces are not recorded`);
    if (id !== undefined && (block.length || !merged.has(id))) merged.set(id, block);
  }
  const text = [`# Interfaces — ${scope}`, ...[...merged].filter(([, block]) => block.length).map(([id, block]) => `\n## ${id}\n${block.join('\n')}`)].join('\n') + '\n';
  writeFileAtomic(path.join(root, 'interfaces.md'), text);
  for (const id of merged.keys()) console.log(`merged ${id}`);
}

module.exports = { verbInterfaces, WIP_LINE, isWorkInProgress };
