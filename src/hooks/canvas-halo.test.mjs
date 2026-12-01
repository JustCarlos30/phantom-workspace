import test from 'node:test';
import assert from 'node:assert/strict';
import { HALO_REACH, SHOCK_REACH, haloBox, haloKind, haloLag, haloStep } from './canvas-halo.mjs';

test('el paso del halo es el de la rejilla en el mundo y solo cambia al doblar', () => {
  assert.equal(haloStep(24, 1), 24);
  assert.equal(haloStep(24, .8), 24);
  assert.equal(haloStep(24, .5), 48);
  assert.equal(haloStep(24, 2), 24);
  assert.equal(haloStep(24, 0), 24);
  assert.equal(haloStep(24, Number.NaN), 24);
});

test('la caja rodea el panel con el alcance y cae en la rejilla del mundo', () => {
  const rect = { x: 101, y: -37, width: 300, height: 205 };
  for (const step of [24, 48, 96]) {
    const box = haloBox(rect, step);
    for (const edge of [box.left, box.top, box.left + box.width, box.top + box.height]) assert.equal(Math.abs(edge % step), 0);
    assert.ok(box.left <= rect.x - step * HALO_REACH && box.top <= rect.y - step * HALO_REACH);
    assert.ok(box.left + box.width >= rect.x + rect.width + step * HALO_REACH);
    assert.ok(box.top + box.height >= rect.y + rect.height + step * HALO_REACH);
    assert.ok(box.left > rect.x - step * (HALO_REACH + 1) && box.left + box.width < rect.x + rect.width + step * (HALO_REACH + 1));
    assert.equal(box.reach, step * HALO_REACH);
  }
  assert.deepEqual(haloBox({ x: 0, y: 0, width: 240, height: 120 }, 24), { left: -96, top: -96, width: 432, height: 312, reach: 96 });
});

test('la onda de un aviso es más amplia que el halo', () => {
  const rect = { x: 0, y: 0, width: 240, height: 120 }, halo = haloBox(rect, 24), shock = haloBox(rect, 24, SHOCK_REACH);
  assert.ok(SHOCK_REACH > HALO_REACH);
  assert.ok(shock.left < halo.left && shock.width > halo.width && shock.height > halo.height);
});

test('qué dice el fondo por estado', () => {
  assert.equal(haloKind('working'), 'working');
  assert.equal(haloKind('attention'), 'attention');
  assert.equal(haloKind('finished'), 'done');
  assert.equal(haloKind('rest'), null);
  assert.equal(haloKind('error'), 'failed');
  assert.equal(haloKind('rest'), null);
  assert.equal(haloKind('rest', { selected: true }), 'selected');
  assert.equal(haloKind('working', { selected: true, dragging: true }), 'dragging');
});

test('cada panel tiene su propio retraso, estable y dentro de un compás', () => {
  assert.equal(haloLag('a'), haloLag('a'));
  const lags = new Set(['a', 'b', 'c', 'd', 'node-1', 'node-2'].map(id => haloLag(id)));
  assert.ok(lags.size > 1);
  for (const lag of lags) assert.ok(lag <= 0 && lag > -2400);
});
