import test from 'node:test';
import assert from 'node:assert/strict';
import { EDGES, isBlocking, offscreenLabel, offscreenTargets, panelState } from './offscreen-attention.mjs';
import { formatCount } from './attention-levels.mjs';

const view = { width: 1000, height: 800 };
const still = { x: 0, y: 0, zoom: 1 };
const node = (id, x, y, width = 200, height = 100) => ({ id, type: 'terminal', x, y, width, height });

test('nodes inside the viewport produce no marks', () => {
  assert.deepEqual(offscreenTargets([node('a', 100, 100), node('b', 900, 700, 300, 300)], view, still), []);
});

test('a node to the left gets one mark on the left edge at its height', () => {
  assert.deepEqual(offscreenTargets([node('a', -500, 300)], view, still), [{ edge: 'left', count: 1, nearestId: 'a', position: 350, x: 22, y: 350 }]);
});

test('several nodes on one edge collapse into one mark that targets the nearest', () => {
  const marks = offscreenTargets([node('far', 3000, 300), node('near', 1200, 500), node('mid', 2000, 100)], view, still);
  assert.equal(marks.length, 1);
  assert.equal(marks[0].edge, 'right');
  assert.equal(marks[0].count, 3);
  assert.equal(marks[0].nearestId, 'near');
  assert.equal(marks[0].position, 550);
});

test('position is clamped to the visible span of its edge', () => {
  const [mark] = offscreenTargets([node('a', 900, -300, 400, 100)], view, still);
  assert.equal(mark.edge, 'top');
  assert.equal(mark.position, 1000 - 22);
  assert.equal(mark.y, 22);
});

test('at most four marks, one per edge, in a stable order', () => {
  const nodes = [node('t', 400, -400), node('t2', 300, -900), node('r', 1500, 400), node('b', 400, 1200), node('l', -900, 400), node('corner', 5000, 5000)];
  const marks = offscreenTargets(nodes, view, still);
  assert.equal(marks.length, 4);
  assert.deepEqual(marks.map(mark => mark.edge), EDGES);
  assert.equal(marks.find(mark => mark.edge === 'top').count, 2);
});

test('the camera maps world geometry to screen before deciding', () => {
  const panel = node('a', 1200, 300);
  assert.equal(offscreenTargets([panel], view, still).length, 1);
  assert.deepEqual(offscreenTargets([panel], view, { x: 0, y: 0, zoom: .5 }), []);
  assert.equal(offscreenTargets([panel], view, { x: -2000, y: 0, zoom: 1 })[0].edge, 'left');
});

test('insets shrink the visible area: a node under the header counts as off-screen', () => {
  const [mark] = offscreenTargets([node('a', 400, -40, 200, 90)], { ...view, top: 72 }, still);
  assert.equal(mark.edge, 'top');
  assert.equal(mark.y, 72 + 22);
});

test('marks slide out of chrome they would cover', () => {
  const minimap = { x: 800, y: 600, width: 188, height: 200 };
  const [mark] = offscreenTargets([node('a', 1300, 650)], { ...view, avoid: [minimap] }, still);
  assert.equal(mark.edge, 'right');
  assert.equal(mark.position, 600 - 22);
  const rail = { x: 0, y: 0, width: 40, height: 800 };
  assert.deepEqual(offscreenTargets([node('b', -900, 300)], { ...view, avoid: [rail] }, still), []);
});

test('invalid input yields no marks', () => {
  assert.deepEqual(offscreenTargets(null, view, still), []);
  assert.deepEqual(offscreenTargets([node('a', -500, 0)], { width: 0, height: 0 }, still), []);
  assert.deepEqual(offscreenTargets([{ id: 'x', x: 'a' }], view, still), []);
});

test('blocking follows the panel state the canvas already paints', () => {
  const terminal = { id: 't', type: 'terminal', data: {} };
  assert.equal(panelState(terminal, { screen: 'awaiting_approval' }), 'attention');
  assert.equal(isBlocking(terminal, { screen: 'awaiting_approval' }), true);
  assert.equal(isBlocking(terminal, { status: 'lost' }), true);
  assert.equal(isBlocking(terminal, { screen: 'working' }), false);
  assert.equal(isBlocking(terminal, undefined), false);
  const chat = { id: 'c', type: 'terminal', data: { chat: { provider: 'claude' } } };
  assert.equal(isBlocking(chat, undefined, { pulse: 'pulse-attention', state: 'attention' }), true);
  assert.equal(isBlocking(chat, undefined, { pulse: 'pulse-working', state: 'working' }), false);
  assert.equal(isBlocking({ id: 'z', type: 'zone' }, { status: 'lost' }), false);
});

test('labels name the count and the direction; the badge caps at 99+', () => {
  assert.equal(offscreenLabel('left', 1), '1 sesión te necesita a la izquierda');
  assert.equal(offscreenLabel('top', 3), '3 sesiones te necesitan arriba');
  assert.equal(offscreenLabel('right', 2), '2 sesiones te necesitan a la derecha');
  assert.equal(offscreenLabel('bottom', 5), '5 sesiones te necesitan abajo');
  // With the nearest session's title, as the mark shows it.
  assert.equal(offscreenLabel('left', 1, 'Pagos'), 'Pagos te necesita a la izquierda');
  assert.equal(offscreenLabel('top', 3, 'Pagos'), 'Pagos y 2 más te necesitan arriba');
  assert.equal(offscreenLabel('right', 2, '  '), '2 sesiones te necesitan a la derecha');
  const many = Array.from({ length: 120 }, (_, i) => node(`n${i}`, -400 - i * 10, 300));
  const [mark] = offscreenTargets(many, view, still);
  assert.equal(mark.count, 120);
  assert.equal(formatCount(mark.count), '99+');
});
