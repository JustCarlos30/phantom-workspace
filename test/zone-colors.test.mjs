import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const css = readFileSync(new URL('../src/canvas-ui.css', import.meta.url), 'utf8');
const colors = ['iris', 'mint', 'amber', 'rose', 'slate'];

function zoneValue(color) {
  const match = css.match(new RegExp(`\\.zone-${color}\\s*\\{[^}]*--zone:\\s*([^;}]+)`));
  return match ? match[1].trim() : null;
}

test('las cinco clases de zona existen y no usan var(--muted)', () => {
  for (const color of colors) {
    const value = zoneValue(color);
    assert.ok(value, `falta .zone-${color} con --zone`);
    assert.notEqual(value, 'var(--muted)', `.zone-${color} sigue en gris`);
  }
});

test('las cinco zonas resuelven a --zone distintos', () => {
  const values = colors.map(zoneValue);
  assert.equal(new Set(values).size, colors.length, values.join(', '));
});

test('canvas-zone usa por defecto el valor de iris', () => {
  const base = css.match(/\.canvas-zone\s*\{[^}]*?--zone:\s*([^;]+);/);
  assert.ok(base);
  assert.equal(base[1].trim(), zoneValue('iris'));
});
