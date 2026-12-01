import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const css = readFileSync(path.join(root, 'src/motion.css'), 'utf8');
const token = name => css.match(new RegExp(`${name}:\\s*([^;]+);`))?.[1].trim();
const ms = value => (value.endsWith('ms') ? parseFloat(value) : parseFloat(value) * 1000);

// Texto fuera del bloque @media (con llaves balanceadas).
function split() {
  const start = css.indexOf('@media (prefers-reduced-motion: no-preference)');
  assert.ok(start >= 0, 'falta el bloque no-preference');
  let depth = 0, end = -1;
  for (let i = css.indexOf('{', start); i < css.length; i++) {
    if (css[i] === '{') depth++;
    if (css[i] === '}' && --depth === 0) { end = i; break; }
  }
  return { inside: css.slice(start, end + 1), outside: css.slice(0, start) + css.slice(end + 1) };
}

test('tokens de movimiento existen', () => {
  for (const name of ['--ease-spring', '--ease-exit', '--dur-pop', '--stagger']) assert.ok(token(name), name);
  assert.match(token('--ease-spring'), /^cubic-bezier\(|^linear\(/);
});

test('todo keyframes y animation está protegido por reduced-motion', () => {
  const { inside, outside } = split();
  assert.doesNotMatch(outside, /@keyframes|animation\s*:/);
  assert.match(inside, /@keyframes pop-in/);
  assert.match(inside, /animation\s*:/);
});

test('duraciones dentro de rango', () => {
  assert.equal(ms(token('--dur-pop')), 180);
  const stagger = ms(token('--stagger'));
  assert.ok(stagger >= 20 && stagger <= 60);
});

test('pulso lento dura al menos 2s y Concentración lo detiene', () => {
  assert.ok(ms(token('--dur-pulse-slow')) >= 2000);
  assert.match(css, /animation: pulse-slow var\(--dur-pulse-slow\)/);
  assert.match(css, /\.studio-concentration :is\([^)]*\.motion-pulse-slow[^)]*\)\s*\{\s*animation: none/);
});

test('solo el pulso lento es infinito', () => {
  const infinite = css.match(/animation\s*:[^;]*\binfinite\b/g) ?? [];
  assert.equal(infinite.length, 1);
  assert.match(infinite[0], /pulse-slow/);
});

// Sistema v3 · vida (DESIGN.md «vida y fondo vivo»): deroga «sin animación continua en la card».
// En el panel y en el fondo solo «trabajando» y «te necesita» tienen bucle; «lista» y los avisos van una vez.
const read = file => readFileSync(path.join(root, file), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const life = read('src/canvas-motion.css'), trace = read('src/activity-trace.css'), studio = read('src/studio.css');
const rules = sheet => [...sheet.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(([, selector, body]) => ({ selector: selector.trim(), body }));

test('vida: solo «trabajando» y «te necesita» tienen bucle', () => {
  const loops = [life, trace].flatMap(rules).filter(rule => /animation\s*:[^;]*\binfinite\b/.test(rule.body));
  assert.ok(loops.length >= 6, 'luz, brillo, aro, anillo, latido del halo y onda');
  for (const { selector } of loops) assert.match(selector, /working|attention/, selector);
  const once = [life, trace].flatMap(rules).filter(rule => /done|finished|success|burst|shock|data-pulse/.test(rule.selector) && !/working|attention/.test(rule.selector) && /animation/.test(rule.body));
  assert.ok(once.length >= 5, 'destello, salto del punto, dos ondas, aro, onda de llegada y latido del minimapa');
  for (const { selector, body } of once) assert.doesNotMatch(body, /\binfinite\b/, selector);
  assert.match(life, /\.canvas-halo\[data-kind="done"\]::after \{ animation-delay: 0ms; animation-iteration-count: 2; \}/);
});

test('vida: movimiento reducido y Concentración lo dejan todo quieto', () => {
  const reduced = life.slice(life.lastIndexOf('@media (prefers-reduced-motion: reduce)'));
  assert.match(reduced, /\.canvas-halo, \.canvas-halo::after \{ animation: none; \}/, 'halo fijo, sin ondas');
  assert.match(reduced, /:is\(\.canvas-burst, \.canvas-shock\) \{ display: none; \}/, 'sin aro ni onda de llegada');
  assert.match(reduced, /\.minimap-node:is\(\.pulse, \[data-pulse\]\) \{ animation: none; \}/);
  assert.match(reduced, /\.panel-state-word, \.panel-state > \.panel-state-mark, \.panel-now\), \.canvas-node\[data-panel-state\]::before \{ animation: none !important; \}/);
  assert.match(reduced, /\.panel-state-mark::after \{ content: none; \}/);
  assert.match(trace, /@media \(prefers-reduced-motion: reduce\) \{\s*\.canvas-node > \.activity-trace \{ display: none; animation: none; \}/, 'sin luz');
  // Concentración: studio.css detiene toda animación; la luz, el aro y la onda de llegada ni se pintan.
  assert.match(studio, /\.studio-concentration \*, \.studio-concentration \*::before, \.studio-concentration \*::after \{ animation: none !important; \}/);
  assert.match(trace, /\.studio-concentration \.canvas-node > \.activity-trace \{ display: none; \}/);
  assert.match(life, /\.studio-concentration :is\(\.canvas-burst, \.canvas-shock\) \{ display: none; \}/);
  assert.doesNotMatch(trace + life, /animation:[^;]*infinite[^;]*!important/, 'ningún bucle resiste a Concentración');
  // Fuera de pantalla no se pinta: la luz se retira y el halo queda oculto y en pausa.
  assert.match(trace, /\.activity-trace:is\(\[data-hidden="true"\], \[data-visible="false"\]\)/);
  assert.match(life, /\.canvas-halo\[data-visible="false"\] \{ visibility: hidden; animation-play-state: paused; \}/);
});
