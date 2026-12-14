// The `trace.jsonl` records scope.js writes for a run, each without its `ts`: `step set plan`, `step set implement`, a
// passing `path` run of slice 01, a failing `full` run of slice 02, and `step clear`. tests/scope-trace.test.js asserts
// scope.js writes exactly these step records and run records with exactly these keys; parse.test.ts asserts `eventLog`
// reads them. A layout change on either side fails one suite, so edit this list, not either test.
export const TRACE_RECORDS: Record<string, unknown>[] = /* trace:start */ [
  { "slice": "scope", "kind": "step", "op": "set", "name": "plan" },
  { "slice": "scope", "kind": "step", "op": "set", "name": "implement" },
  { "slice": "01", "kind": "run", "id": "r1", "run": "path", "outcome": "pass", "sha": "e4f5a6b", "state": "clean", "files": ["tests/a.test.js"], "ms": 120, "command": "node tests/a.test.js", "dir": ".", "hash": "0123456789abcdef0123456789abcdef01234567" },
  { "slice": "02", "kind": "run", "id": "r2", "run": "full", "outcome": "fail", "sha": "e4f5a6b", "state": "clean", "files": [], "ms": 4500, "command": "bun test", "dir": ".", "hash": "0123456789abcdef0123456789abcdef01234567" },
  { "slice": "scope", "kind": "step", "op": "clear" }
] /* trace:end */
