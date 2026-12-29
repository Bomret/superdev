'use strict';

// refusal.js: the refusal error, an Error that the CLIs (`scope.js`, `publish-kb.js`, `kb-patch.js`, `sketch-render.js`) print on stderr before they exit nonzero,
// `exitWith`, which ends the process with such a message,
// and `readPresent`, the read that keeps an absent file apart from one that is present but unreadable.

const fs = require('fs');

// `fields`, where given, are copied onto the error: a no-verdict refusal (`git-spawn.js`'s `refuseKilled`) carries `noVerdict`.
function fail(msg, fields) {
  const err = new Error(msg);
  err.isRefusal = true;
  Object.assign(err, fields);
  throw err;
}

// The file's contents (a string for an encoding, else a Buffer), or null when it is absent (ENOENT). A file that exists but cannot be read
// (a directory, EACCES) refuses with one line naming the file and the error code.
function readPresent(file, encoding) {
  try {
    return fs.readFileSync(file, encoding);
  } catch (e) {
    if (e.code === 'ENOENT') return null;
    return fail(`${file} cannot be read (${e.code || e.message})`);
  }
}

// Ends the process with `code` once `text` is written to stderr. `process.stderr.write` is asynchronous on a pipe on macOS, so
// `process.exit` right after it cuts a text that exceeds the pipe's buffer. A reader that went away changes no exit status.
function exitWith(text, code) {
  const bytes = Buffer.from(text);
  for (let at = 0; at < bytes.length; ) {
    try {
      at += fs.writeSync(2, bytes, at);
    } catch (e) {
      if (e.code !== 'EAGAIN') break;
      // A non-blocking pipe takes no more until its reader drains it.
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 5);
    }
  }
  process.exit(code);
}

module.exports = { exitWith, fail, readPresent };
