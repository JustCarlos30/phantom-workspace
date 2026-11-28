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

const walk = dir => readdirSync(dir, { withFileTypes: true }).flatMap(entry =>
  entry.isDirectory() ? walk(path.join(dir, entry.name)) : entry.name.endsWith('.jsx') ? [path.join(dir, entry.name)] : []);

test('every numeric icon size is on the 12/14/16/18/20 scale or at least 24', () => {
  const offenders = [];
  for (const file of walk(path.join(root, 'src'))) {
    const name = path.relative(root, file);
    const source = readFileSync(file, 'utf8');
    for (const match of source.matchAll(/<([A-Za-z][\w.]*)\b[^<>]*?\bsize=\{(\d+)\}/g)) {
      const value = Number(match[2]);
      if (value >= 24 || SCALE.has(value) || NOT_ICONS.has(`${name}:${match[1]}`)) continue;
      const line = source.slice(0, match.index).split('\n').length;
      offenders.push(`${name}:${line} <${match[1]} size={${value}}>`);
    }
  }
  assert.deepEqual(offenders, [], `Tamaños de icono fuera de escala:\n${offenders.join('\n')}`);
});
