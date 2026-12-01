import test from 'node:test';
import assert from 'node:assert/strict';
import { gridFade, gridStep } from './canvasGrid.js';

const loop = zoom => { let step = 24 * zoom; while (step < 14) step *= 2; return step; };

test('grid spacing matches the doubling rule across the zoom range', () => {
  for (let zoom = .01; zoom <= 3; zoom += .0137) assert.equal(gridStep(24, zoom), loop(zoom), `zoom ${zoom}`);
});

test('grid spacing is finite for a camera that is not a valid zoom', () => {
  for (const zoom of [0, -1, -.35, -Infinity, Infinity, NaN, undefined, 1e-300]) {
    const step = gridStep(24, zoom);
    assert.ok(Number.isFinite(step) && step >= 14, `zoom ${zoom} gave ${step}`);
  }
});

test('the grid steps back when zooming out: fine dots below 60 %, larger ones below 35 %', () => {
  for (const zoom of [.6, 1, 1.8]) assert.deepEqual(gridFade(zoom), { minor: 1, major: 1 }, `zoom ${zoom}`);
  assert.deepEqual(gridFade(.45), { minor: .5, major: 1 });
  assert.deepEqual(gridFade(.35), { minor: .17, major: 1 });
  assert.deepEqual(gridFade(.25), { minor: 0, major: .5 });
  assert.deepEqual(gridFade(.15), { minor: 0, major: 0 });
  for (let zoom = .15; zoom <= 1.8; zoom += .0137) {
    const { minor, major } = gridFade(zoom);
    assert.ok(minor >= 0 && minor <= 1 && major >= 0 && major <= 1 && minor <= major, `zoom ${zoom}`);
  }
  for (const zoom of [0, -1, NaN, undefined, Infinity]) assert.deepEqual(gridFade(zoom), { minor: 1, major: 1 }, `zoom ${zoom}`);
});
