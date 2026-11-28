import test from 'node:test';
import assert from 'node:assert/strict';
import {
  LEVELS,
  attentionLevel,
  primaryState,
  formatCount,
  countTitle,
  collapseRows,
  groupByReason,
} from './attention-levels.mjs';

test('LEVELS ordena ruido < actividad < revisión < bloqueante', () => {
  assert.deepEqual({ ...LEVELS }, { NOISE: 0, ACTIVITY: 1, REVIEW: 2, BLOCKING: 3 });
});

test('attentionLevel: bloqueantes', () => {
  for (const s of ['attention', 'pulse-attention', 'permission', 'blocked', 'error', 'pulse-error', 'failed']) {
    assert.equal(attentionLevel(s), 3, s);
  }
});

test('attentionLevel: revisión y actividad', () => {
  for (const s of ['finished', 'pulse-success', 'pulse-turn', 'turn', 'done']) assert.equal(attentionLevel(s), 2, s);
  for (const s of ['working', 'pulse-working']) assert.equal(attentionLevel(s), 1, s);
});

test('attentionLevel: desconocidos, vacíos y nulos son ruido', () => {
  for (const s of ['rest', '', 'xyz', null, undefined, 5, {}]) assert.equal(attentionLevel(s), 0);
});

test('primaryState: mayor nivel, empate el primero, vacío rest', () => {
  assert.equal(primaryState(['working', 'finished', 'permission', 'error']), 'permission');
  assert.equal(primaryState(['error', 'permission']), 'error');
  assert.equal(primaryState(['rest', 'working']), 'working');
  assert.equal(primaryState([]), 'rest');
  assert.equal(primaryState(null), 'rest');
  assert.equal(primaryState(undefined), 'rest');
});

test('formatCount: vacío, límites y tope', () => {
  for (const v of [0, -3, NaN, null, undefined, 'a', Infinity]) assert.equal(formatCount(v), '');
  assert.equal(formatCount(1), '1');
  assert.equal(formatCount(99), '99');
  assert.equal(formatCount(100), '99+');
  assert.equal(formatCount(128), '99+');
  assert.equal(formatCount(10, 9), '9+');
  assert.equal(formatCount(9, 9), '9');
});

test('countTitle: exacto sin tope', () => {
  assert.equal(countTitle(128, 'pendiente', 'pendientes'), '128 pendientes');
  assert.equal(countTitle(1, 'pendiente', 'pendientes'), '1 pendiente');
  assert.equal(countTitle(0, 'pendiente', 'pendientes'), '');
  assert.equal(countTitle(-2, 'pendiente', 'pendientes'), '');
  assert.equal(countTitle(null, 'pendiente', 'pendientes'), '');
});

test('collapseRows: nunca oculta solo una fila', () => {
  const rows = (n) => Array.from({ length: n }, (_, i) => i);
  assert.deepEqual(collapseRows(rows(6)), { visible: rows(6), hidden: 0 });
  assert.deepEqual(collapseRows(rows(7)), { visible: rows(7), hidden: 0 });
  const r8 = collapseRows(rows(8));
  assert.equal(r8.visible.length, 6);
  assert.equal(r8.hidden, 2);
  assert.equal(collapseRows(rows(25)).hidden, 19);
});

test('collapseRows: expandido, límite propio y entradas nulas', () => {
  const rows = Array.from({ length: 30 }, (_, i) => i);
  assert.deepEqual(collapseRows(rows, { expanded: true }), { visible: rows, hidden: 0 });
  assert.equal(collapseRows(rows, { limit: 3 }).hidden, 27);
  assert.deepEqual(collapseRows(null), { visible: [], hidden: 0 });
  assert.deepEqual(collapseRows([]), { visible: [], hidden: 0 });
});

test('groupByReason: orden por tamaño, estable en empates', () => {
  const items = [
    { id: 1, r: 'a' }, { id: 2, r: 'b' }, { id: 3, r: 'c' },
    { id: 4, r: 'b' }, { id: 5, r: 'c' }, { id: 6, r: 'b' },
  ];
  const groups = groupByReason(items, (i) => i.r, (i) => `Motivo ${i.r}`);
  assert.deepEqual(groups.map((g) => g.key), ['b', 'c', 'a']);
  assert.equal(groups[0].label, 'Motivo b');
  assert.deepEqual(groups[0].items.map((i) => i.id), [2, 4, 6]);
  const ties = groupByReason(['x', 'y', 'z'], (v) => v, (v) => v);
  assert.deepEqual(ties.map((g) => g.key), ['x', 'y', 'z']);
});

test('groupByReason: entradas nulas o vacías', () => {
  assert.deepEqual(groupByReason(null, () => 'a', () => 'A'), []);
  assert.deepEqual(groupByReason([], () => 'a', () => 'A'), []);
});
