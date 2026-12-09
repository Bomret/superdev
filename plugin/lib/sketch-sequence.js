'use strict';

// sketch-sequence.js: a design sketch block's sequence diagram parsed from the subset the reference prescribes, or a
// refusal naming the block and the line (ADR 0319). A parsed sequence diagram is `{ participants, messages, bands }`:
// participants `{ id, label }` in order of first appearance, messages `{ from, to, text, kind }` in source order, the
// kind `call` (`->>`) or `reply` (`-->>`), and bands `{ rgb, first, last }`, each the colour of a `rect rgb(…)` and
// the indexes of the first and last message it wraps.

const { fail } = require('./refusal.js');
const { mermaidText, significant } = require('./sketch-source.js');

const ID = '[A-Za-z_][A-Za-z0-9_]*';
const MESSAGE = new RegExp(`^(${ID})\\s*(-->>|->>)\\s*(${ID})\\s*:(.*)$`);
const ANY_ARROW = new RegExp(`^(${ID})\\s*([-<>x)=.+*]+)`);
const PARTICIPANT = new RegExp(`^participant\\s+(${ID})(?:\\s+as\\s+(.*))?$`);
const RECT = /^rect\s+(.*)$/;
const RGB = /^rgb\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*\)$/;
const REFUSED = /^(Note|note|loop|alt|else|opt|par|and|critical|break|autonumber|activate|deactivate|actor|box|create|destroy|title|links?)\b/;

function parseSequence(lines, block) {
  const sig = significant(lines);
  const participants = new Map();
  const messages = [];
  const bands = [];
  let open = null;

  function meet(id, label, refuse) {
    const known = participants.get(id);
    if (!known) participants.set(id, { id, label, explicit: label !== undefined });
    else if (label !== undefined) {
      if (!known.explicit) Object.assign(known, { label, explicit: true });
      else if (known.label !== label) refuse(`participant ${id} is declared twice with different labels`);
    }
  }

  for (const { line, text } of sig.slice(1)) {
    const refuse = (msg) => fail(msg, { block, line });
    const s = text.trim();
    let m;
    if (REFUSED.test(s)) refuse(`"${REFUSED.exec(s)[1]}" is not supported`);
    if ((m = PARTICIPANT.exec(s))) {
      const label = m[2] === undefined ? undefined : mermaidText(m[2].trim());
      if (label === '') refuse(`participant ${m[1]}'s label contains nothing`);
      meet(m[1], label, refuse);
      continue;
    }
    if ((m = RECT.exec(s))) {
      if (open) refuse('a nested rect is not supported');
      const c = RGB.exec(m[1].trim());
      if (!c || c.slice(1).some((v) => Number(v) > 255)) refuse(`rect colour "${m[1].trim()}" is no rgb(<r>,<g>,<b>) of integers 0 to 255`);
      open = { rgb: c.slice(1).map(Number), first: messages.length, line };
      continue;
    }
    if (s === 'end') {
      if (!open) refuse('an end without a rect');
      if (messages.length > open.first) bands.push({ rgb: open.rgb, first: open.first, last: messages.length - 1 });
      open = null;
      continue;
    }
    if ((m = MESSAGE.exec(s))) {
      meet(m[1], undefined, refuse);
      meet(m[3], undefined, refuse);
      messages.push({ from: m[1], to: m[3], text: mermaidText(m[4].trim()), kind: m[2] === '->>' ? 'call' : 'reply' });
      continue;
    }
    if ((m = ANY_ARROW.exec(s))) refuse(`arrow "${m[2]}" is not supported; use ->> for a call or -->> for a reply`);
    refuse(`unexpected text "${s}"`);
  }
  if (open) fail('a rect without end', { block, line: open.line });
  if (messages.length === 0) fail('the sequence diagram has no message', { block, line: sig[0].line });
  for (const p of participants.values()) {
    if (p.label === undefined) p.label = p.id;
    delete p.explicit;
  }
  return { participants: [...participants.values()], messages, bands };
}

module.exports = { parseSequence };
