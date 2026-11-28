import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// Icon scale (DESIGN.md): 12/14/16/18/20, or 24+ for empty-state/identity illustrations.
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SCALE = new Set([12, 14, 16, 18, 20]);

// Explicit exclusions: `file:Tag` for numeric `size={n}` props that are not icons.
// Keep empty unless a component with a non-icon size prop appears; never use a broad pattern.
const NOT_ICONS = new Set([]);

// Fixed marks smaller than the scale, key `file:Tag:value`.
// MergePath: Check/X live inside `.mp-dot` (fixed 14 px disc, src/incorporaciones.css) with stroke 3;
// at 12 px they touch the border. They are fixed marks, not control icons.
const FIXED_MARKS = new Set([
  'src/components/MergePath.jsx:Check:9',
  'src/components/MergePath.jsx:X:9',
]);

const SIZE_RE = /<([A-Za-z][\w.]*)\b[^<>]*?\bsize=\{(\d+)\}/g;

const walk = dir => readdirSync(dir, { withFileTypes: true }).flatMap(entry =>
  entry.isDirectory() ? walk(path.join(dir, entry.name)) : entry.name.endsWith('.jsx') ? [path.join(dir, entry.name)] : []);

test('every numeric icon size is on the 12/14/16/18/20 scale or at least 24', () => {
  const offenders = [];
  for (const file of walk(path.join(root, 'src'))) {
    const name = path.relative(root, file);
    const source = readFileSync(file, 'utf8');
    for (const match of source.matchAll(SIZE_RE)) {
      const value = Number(match[2]);
      if (value >= 24 || SCALE.has(value) || NOT_ICONS.has(`${name}:${match[1]}`)
        || FIXED_MARKS.has(`${name}:${match[1]}:${value}`)) continue;
      const line = source.slice(0, match.index).split('\n').length;
      offenders.push(`${name}:${line} <${match[1]} size={${value}}>`);
    }
  }
  assert.deepEqual(offenders, [], `Tamaños de icono fuera de escala:\n${offenders.join('\n')}`);
});

test('every declared exception still exists in the code', () => {
  const found = new Set();
  for (const file of walk(path.join(root, 'src'))) {
    const name = path.relative(root, file);
    for (const match of readFileSync(file, 'utf8').matchAll(SIZE_RE)) {
      found.add(`${name}:${match[1]}:${Number(match[2])}`);
      found.add(`${name}:${match[1]}`);
    }
  }
  const stale = [...FIXED_MARKS, ...NOT_ICONS].filter(key => !found.has(key));
  assert.deepEqual(stale, [], `Excepciones obsoletas:\n${stale.join('\n')}`);
});
