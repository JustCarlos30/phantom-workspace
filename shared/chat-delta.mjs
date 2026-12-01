// Streaming chat replies travel as deltas against the last message sent:
// scalar fields, the part count and, per changed part, the whole part or the
// text appended to it. `from`/`rev` let the receiver detect a missed update.

const same = (a, b) => a === b || JSON.stringify(a) === JSON.stringify(b);
const appended = (before, after) => {
  if (!before || !after || before.type !== after.type || typeof before.text !== 'string' || typeof after.text !== 'string' || !after.text.startsWith(before.text)) return null;
  const { text: _a, ...restBefore } = before, { text: _b, ...restAfter } = after;
  return same(restBefore, restAfter) ? after.text.slice(before.text.length) : null;
};

export function encodeDelta(previous, message, from, rev) {
  const { parts = [], ...fields } = message, before = previous?.parts ?? [], changed = [];
  for (let i = 0; i < parts.length; i++) {
    const part = parts[i], old = before[i], append = appended(old, part);
    if (append === '') continue;
    if (append !== null) changed.push({ i, append });
    else if (!same(old, part)) changed.push({ i, part });
  }
  return { id: message.id, from, rev, fields, length: parts.length, parts: changed };
}

// The rebuilt message, or null when the delta does not fit this base.
export function applyDelta(base, delta) {
  if (!base || !delta || base.id !== delta.id || !Array.isArray(delta.parts) || !Number.isInteger(delta.length) || delta.length < 0) return null;
  const parts = (base.parts ?? []).slice(0, delta.length);
  while (parts.length < delta.length) parts.push(undefined);
  for (const entry of delta.parts) {
    if (!Number.isInteger(entry?.i) || entry.i < 0 || entry.i >= delta.length) return null;
    if (typeof entry.append === 'string') {
      const old = parts[entry.i];
      if (typeof old?.text !== 'string') return null;
      parts[entry.i] = { ...old, text: old.text + entry.append };
    } else parts[entry.i] = entry.part;
  }
  if (parts.some(part => part === undefined)) return null;
  return { ...delta.fields, id: delta.id, parts };
}
