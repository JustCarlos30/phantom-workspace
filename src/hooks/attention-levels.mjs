export const LEVELS = Object.freeze({ NOISE: 0, ACTIVITY: 1, REVIEW: 2, BLOCKING: 3 });

const BLOCKING = new Set(['attention', 'pulse-attention', 'permission', 'blocked', 'error', 'pulse-error', 'failed']);
const REVIEW = new Set(['finished', 'pulse-success', 'pulse-turn', 'turn', 'done']);
const ACTIVITY = new Set(['working', 'pulse-working']);

export function attentionLevel(state) {
  if (typeof state !== 'string') return LEVELS.NOISE;
  if (BLOCKING.has(state)) return LEVELS.BLOCKING;
  if (REVIEW.has(state)) return LEVELS.REVIEW;
  if (ACTIVITY.has(state)) return LEVELS.ACTIVITY;
  return LEVELS.NOISE;
}

export function primaryState(states) {
  if (!Array.isArray(states) || states.length === 0) return 'rest';
  let best = states[0];
  let bestLevel = attentionLevel(best);
  for (let i = 1; i < states.length; i += 1) {
    const level = attentionLevel(states[i]);
    if (level > bestLevel) {
      best = states[i];
      bestLevel = level;
    }
  }
  return best ?? 'rest';
}

function positiveInt(n) {
  if (typeof n !== 'number' || !Number.isFinite(n)) return 0;
  const whole = Math.floor(n);
  return whole > 0 ? whole : 0;
}

export function formatCount(n, cap = 99) {
  const value = positiveInt(n);
  if (value === 0) return '';
  return value > cap ? `${cap}+` : String(value);
}

export function countTitle(n, singular, plural) {
  const value = positiveInt(n);
  if (value === 0) return '';
  return `${value} ${value === 1 ? singular : plural}`;
}

export function collapseRows(rows, { limit = 6, expanded = false } = {}) {
  const list = Array.isArray(rows) ? rows : [];
  if (expanded || list.length <= limit + 1) return { visible: list, hidden: 0 };
  return { visible: list.slice(0, limit), hidden: list.length - limit };
}

export function groupByReason(items, keyOf, labelOf) {
  if (!Array.isArray(items)) return [];
  const groups = new Map();
  for (const item of items) {
    const key = keyOf ? keyOf(item) : undefined;
    let group = groups.get(key);
    if (!group) {
      group = { key, label: labelOf ? labelOf(item, key) : String(key), items: [] };
      groups.set(key, group);
    }
    group.items.push(item);
  }
  return [...groups.values()]
    .map((group, index) => ({ group, index }))
    .sort((a, b) => b.group.items.length - a.group.items.length || a.index - b.index)
    .map(({ group }) => group);
}
