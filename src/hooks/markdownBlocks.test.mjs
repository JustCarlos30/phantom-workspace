import test from 'node:test';
import assert from 'node:assert/strict';
import { reuseBlocks } from './markdownBlocks.mjs';

const clone = value => JSON.parse(JSON.stringify(value));

test('conserva la identidad de los bloques iguales', () => {
  const prev = [{ type: 'p', text: 'uno' }, { type: 'list', ordered: false, items: ['a', 'b'] }, { type: 'p', text: 'dos' }];
  const next = reuseBlocks(prev, clone(prev).concat([{ type: 'p', text: 'tres' }]));
  assert.equal(next[0], prev[0]);
  assert.equal(next[1], prev[1]);
  assert.equal(next[2], prev[2]);
  assert.equal(next.length, 4);
});

test('el bloque en streaming cambia y los anteriores se conservan', () => {
  const prev = [{ type: 'h', level: 1, text: 'T' }, { type: 'p', text: 'hola' }];
  const next = reuseBlocks(prev, [{ type: 'h', level: 1, text: 'T' }, { type: 'p', text: 'hola mundo' }]);
  assert.equal(next[0], prev[0]);
  assert.notEqual(next[1], prev[1]);
  assert.equal(next[1].text, 'hola mundo');
});

test('tabla pendiente y código sin cerrar', () => {
  const pending = { type: 'table', head: ['a', 'b'], align: [], rows: [], pending: true };
  const open = { type: 'code', lang: 'js', text: 'let x' };
  const prev = [open, pending];
  const same = reuseBlocks(prev, clone(prev));
  assert.equal(same[0], open);
  assert.equal(same[1], pending);
  const grown = reuseBlocks(prev, [{ ...open, text: 'let x = 1' }, { type: 'table', head: ['a', 'b'], align: ['left', 'left'], rows: [['1', '2']] }]);
  assert.notEqual(grown[0], open);
  assert.notEqual(grown[1], pending);
});

test('sin previo devuelve el nuevo y no muta', () => {
  const next = [{ type: 'hr' }];
  assert.equal(reuseBlocks(null, next), next);
  assert.equal(reuseBlocks([], next), next);
});
