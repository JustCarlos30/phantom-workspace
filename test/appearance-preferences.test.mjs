import test from 'node:test';
import assert from 'node:assert/strict';
import { ACCENTS, defaults, normalizeAppearance, loadAppearance } from '../src/hooks/useAppearance.js';

test('appearance v4 retires purple defaults while preserving independent preferences', () => {
  for (const background of ['gengar', 'aurora', 'tide', 'ember', 'plain']) {
    const legacy = { v: 2, background, accent: 'iris', grid: false, intensity: 27, image: '', futurePreference: 'keep' };
    const value = normalizeAppearance(legacy);
    assert.equal(value.background, ['gengar', 'aurora'].includes(background) ? 'plain' : background);
    assert.equal(value.accent, 'blue');
    assert.equal(value.grid, false);
    assert.equal(value.intensity, 27);
    assert.equal(value.titiIntensity, 27);
    assert.equal(value.titi, false);
    assert.equal(value.pulse, false);
    assert.equal(value.concentration, false);
    assert.equal(value.futurePreference, 'keep');
    assert.deepEqual(normalizeAppearance(value), value, 'migration is idempotent');
  }
  assert.equal(normalizeAppearance({ v: 1, accent: 'iris' }).accent, 'blue');
  const image = 'data:image/png;base64,YQ==';
  assert.equal(normalizeAppearance({ image }).image, image);
  assert.equal(normalizeAppearance({ image }).titi, false);
  for (const v of [undefined, 1, 2, 3]) {
    for (const [accent, expected] of Object.entries({ lilac: 'blue', iris: 'blue', mint: 'green', amber: 'orange', rose: 'red', cyan: 'blue' })) {
      const value = normalizeAppearance({ v, background: 'gengar', accent, image, titi: true, titiIntensity: 31, pulse: true, concentration: true });
      assert.equal(value.v, 4);
      assert.equal(value.background, 'plain');
      assert.equal(value.accent, expected);
      assert.equal(value.image, image);
      assert.equal(value.titi, true, 'explicit artwork stays enabled');
      assert.equal(value.titiIntensity, 31);
      assert.equal(value.pulse, true);
      assert.equal(value.concentration, true);
      assert.deepEqual(normalizeAppearance(value), value);
    }
  }
  for (const [accent] of ACCENTS) assert.equal(normalizeAppearance({ v: 4, accent }).accent, accent);
  assert.equal(ACCENTS.find(([key]) => key === 'lima')?.[2], '#c6f135');
  assert.equal(normalizeAppearance({ v: 4, accent: 'lima' }).accent, 'lima');
  assert.equal(defaults.background, 'plain');
  assert.equal(defaults.accent, 'ivory');
  assert.equal(normalizeAppearance().titi, false);
});

test('appearance migrates the legacy character keys to titi and drops them', () => {
  const value = normalizeAppearance({ v: 3, gengar: true, gengarIntensity: 42 });
  assert.equal(value.titi, true);
  assert.equal(value.titiIntensity, 42);
  assert.equal('gengar' in value, false);
  assert.equal('gengarIntensity' in value, false);
  assert.deepEqual(normalizeAppearance(value), value, 'migration is idempotent');
});

test('appearance titi keys win over the legacy ones', () => {
  const value = normalizeAppearance({ v: 4, titi: false, titiIntensity: 80, gengar: true, gengarIntensity: 10 });
  assert.equal(value.titi, false);
  assert.equal(value.titiIntensity, 80);
  assert.equal('gengar' in value, false);
  assert.equal('gengarIntensity' in value, false);
});

test('appearance validates independent settings and defaults to a still environment', () => {
  const value = normalizeAppearance({ intensity: -3, titiIntensity: 140, pulse: 'yes', concentration: 1, grid: 'no', titi: false, background: 'missing', accent: 'missing', image: 'https://example.com/a.png' });
  assert.equal(value.intensity, 0);
  assert.equal(value.titiIntensity, 100);
  assert.equal(value.pulse, false);
  assert.equal(value.concentration, false);
  assert.equal(value.titi, false);
  assert.equal(value.grid, true);
  assert.equal(value.image, '');
  assert.equal(value.background, defaults.background);
  assert.equal(value.accent, defaults.accent);
  for (const bad of [null, [], 3, 'bad']) assert.equal(normalizeAppearance(bad).pulse, false);
  assert.equal(normalizeAppearance({ intensity: NaN, titiIntensity: Infinity }).titiIntensity, 55);
});

test('accent is global across projects and falls back to the project accent', () => {
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const values = new Map([
    ['phantom:studio:a', JSON.stringify({ v: 4, accent: 'green' })],
    ['phantom:studio:b', JSON.stringify({ v: 4, accent: 'red' })],
  ]);
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: key => values.get(key) ?? null, setItem: (k, v) => values.set(k, v) } });
  try {
    assert.equal(loadAppearance('a').accent, 'green');
    assert.equal(loadAppearance('b').accent, 'red');
    values.set('phantom:studio:global-accent', 'orange');
    assert.equal(loadAppearance('a').accent, 'orange');
    assert.equal(loadAppearance('b').accent, 'orange');
    values.set('phantom:studio:global-accent', 'bogus');
    assert.equal(loadAppearance('b').accent, 'red');
  } finally {
    if (previous) Object.defineProperty(globalThis, 'localStorage', previous);
    else delete globalThis.localStorage;
  }
});

test('appearance reads only the target project and recovers malformed storage without overwriting it', () => {
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const values = new Map([
    ['phantom:studio:a', JSON.stringify({ v: 3, intensity: 12, titi: false, pulse: true, concentration: true })],
    ['phantom:studio:b', JSON.stringify({ v: 2, intensity: 87, accent: 'mint' })],
    ['phantom:studio:broken', '{broken'],
  ]);
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: key => values.get(key) ?? null } });
  try {
    assert.equal(loadAppearance('a').pulse, true);
    assert.equal(loadAppearance('a').titi, false);
    assert.equal(loadAppearance('b').pulse, false);
    assert.equal(loadAppearance('b').intensity, 87);
    assert.equal(loadAppearance('b').accent, 'green');
    assert.equal(loadAppearance('broken').intensity, 55);
    assert.equal(values.get('phantom:studio:broken'), '{broken');
    assert.equal(loadAppearance().concentration, false);
  } finally {
    if (previous) Object.defineProperty(globalThis, 'localStorage', previous);
    else delete globalThis.localStorage;
  }
});
