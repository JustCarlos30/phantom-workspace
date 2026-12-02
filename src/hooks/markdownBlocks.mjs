// Structural equality for parsed Markdown blocks (plain JSON-like data).
export function sameBlock(a, b) {
  if (a === b) return true;
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  const keys = Object.keys(a);
  if (keys.length !== Object.keys(b).length) return false;
  for (const key of keys) {
    if (!Object.hasOwn(b, key) || !sameBlock(a[key], b[key])) return false;
  }
  return true;
}

// Returns `next` where every block structurally equal to the one at the same
// index in `prev` is replaced by that previous object, so memoized views skip.
export function reuseBlocks(prev, next) {
  if (!Array.isArray(prev) || !prev.length) return next;
  return next.map((block, i) => (i < prev.length && sameBlock(prev[i], block) ? prev[i] : block));
}
