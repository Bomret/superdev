'use strict';

// Shared helper, no suite: `declineWithReason(origin, reason)` installs a `proc-receive` hook on the bare repository
// `origin` that declines every pushed ref under `refs/heads` with `reason`. Git prints that reason itself in its
// `! [remote rejected] <ref> (<reason>)` line, so the remote chooses text on a line git writes. A pre-receive hook
// cannot serve: git writes its reason as `pre-receive hook declined`. The hook speaks git's pkt-line protocol and
// runs under the Node running the suite.

const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

function declineWithReason(origin, reason) {
  execFileSync('git', ['config', 'receive.procReceiveRefs', 'refs/heads'], { cwd: origin, stdio: 'ignore' });
  const body = `#!${process.execPath}
const fs = require('node:fs');
const reason = ${JSON.stringify(reason)};
const out = (s) => { const b = Buffer.from(s); const h = (b.length + 4).toString(16).padStart(4, '0'); fs.writeSync(1, Buffer.concat([Buffer.from(h), b])); };
const flush = () => fs.writeSync(1, '0000');
let buf = Buffer.alloc(0);
const chunk = Buffer.alloc(65536);
// Read one pkt-line section, up to its flush packet, from stdin.
function section() {
  const lines = [];
  for (;;) {
    while (buf.length < 4) { const n = fs.readSync(0, chunk); if (!n) return lines; buf = Buffer.concat([buf, chunk.subarray(0, n)]); }
    const len = parseInt(buf.subarray(0, 4).toString(), 16);
    if (len === 0) { buf = buf.subarray(4); return lines; }
    while (buf.length < len) { const n = fs.readSync(0, chunk); buf = Buffer.concat([buf, chunk.subarray(0, n)]); }
    lines.push(buf.subarray(4, len).toString().replace(/\\n$/, ''));
    buf = buf.subarray(len);
  }
}
section();
out('version=1\\0');
flush();
for (const cmd of section()) out('ng ' + cmd.split(' ')[2] + ' ' + reason);
flush();
`;
  fs.writeFileSync(path.join(origin, 'hooks', 'proc-receive'), body, { mode: 0o755 });
}

module.exports = { declineWithReason };
