import test from 'node:test';
import assert from 'node:assert/strict';
import { LOD_FAR, LOD_FULL, LOD_MID, LOD_MIN_ZOOM, lodOf, lodScale } from './canvas-lod.mjs';

test('los umbrales son exactamente 70, 45 y 25 %', () => {
  assert.deepEqual([LOD_FULL, LOD_MID, LOD_FAR], [.7, .45, .25]);
  assert.equal(lodOf(1.8), 'full');
  assert.equal(lodOf(1), 'full');
  assert.equal(lodOf(.7), 'full');
  assert.equal(lodOf(.6999), 'mid');
  assert.equal(lodOf(.45), 'mid');
  assert.equal(lodOf(.4499), 'far');
  assert.equal(lodOf(.25), 'far');
  assert.equal(lodOf(.2499), 'dot');
  assert.equal(lodOf(.15), 'dot');
});

test('un zoom no numérico cuenta como completo', () => {
  assert.equal(lodOf(undefined), 'full');
  assert.equal(lodOf(NaN), 'full');
  assert.equal(lodScale(NaN), 1);
});

test('k es 1 en completo y 1 / zoom por debajo de 70 %', () => {
  assert.equal(lodScale(1.8), 1);
  assert.equal(lodScale(.7), 1);
  assert.equal(lodScale(.5), 2);
  assert.equal(lodScale(.25), 4);
  assert.ok(Math.abs(lodScale(.6) - 1 / .6) < 1e-12);
});

test('k tiene topes: nunca menos de 1 ni más de 1 / zoom mínimo', () => {
  assert.equal(LOD_MIN_ZOOM, .15);
  assert.equal(lodScale(.15), 1 / .15);
  assert.equal(lodScale(.05), 1 / .15);
  assert.equal(lodScale(0), 1 / .15);
  assert.equal(lodScale(-1), 1 / .15);
  for (let z = .15; z < .7; z += .01) assert.ok(lodScale(z) >= 1 && lodScale(z) <= 1 / .15, String(z));
});
