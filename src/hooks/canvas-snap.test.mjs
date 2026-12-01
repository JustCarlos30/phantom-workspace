import test from 'node:test';
import assert from 'node:assert/strict';
import { GUIDE, HANDLES, REFERENCE_CHROME, SNAP, align, minSize, moveBy, resizeBy, snapValue } from './canvas-snap.mjs';

const box = (id, x, y, width, height, extra = {}) => ({ id, type: 'terminal', x, y, width, height, ...extra });

test('el imán cae en múltiplos de 8 px al mover y al redimensionar', () => {
  assert.equal(SNAP, 8);
  assert.equal(GUIDE, 6);
  assert.equal(snapValue(13), 16);
  assert.equal(snapValue(-13), -16);
  const lead = box('a', 0, 0, 400, 240);
  assert.deepEqual(moveBy({ items: [lead], dx: 13, dy: 21 }), { dx: 16, dy: 24, guides: [] });
  // Un panel fuera de la rejilla vuelve a ella al moverse.
  const loose = box('b', 5, 3, 400, 240);
  const moved = moveBy({ items: [loose], dx: 10, dy: 10 });
  assert.equal((loose.x + moved.dx) % SNAP, 0);
  assert.equal((loose.y + moved.dy) % SNAP, 0);
  const grown = resizeBy({ node: box('c', 100, 100, 600, 400), handle: 'se', dx: 13, dy: 5 });
  assert.deepEqual([grown.x, grown.y, grown.width, grown.height], [100, 100, 612, 404]);
});

test('Alt suelta el imán: movimiento y tamaño libres al píxel', () => {
  const lead = box('a', 0, 0, 400, 240), other = box('o', 405, 0, 200, 100);
  assert.deepEqual(moveBy({ items: [lead], others: [other], dx: 13.4, dy: 21, snapping: false }), { dx: 13, dy: 21, guides: [] });
  const grown = resizeBy({ node: box('c', 100, 100, 600, 400), handle: 'se', dx: 13, dy: 5, snapping: false, others: [box('o', 714, 0, 100, 100)] });
  assert.deepEqual([grown.width, grown.height, grown.guides], [613, 405, []]);
});

test('se pega a bordes y centros de otros paneles dentro de 6 px de pantalla a zoom 0,5, 1 y 1,5', () => {
  // Rejilla: el borde derecho del panel cae en 400; el otro panel está d px más allá.
  const inside = { .5: 12, 1: 6, 1.5: 4 }, outside = { .5: 14, 1: 7, 1.5: 6 };
  for (const zoom of [.5, 1, 1.5]) {
    const lead = box('a', 0, 496, 104, 100);
    for (const [d, sticks] of [[inside[zoom], true], [outside[zoom], false]]) {
      const edge = box('edge', 400 + d, 0, 200, 100);
      const found = moveBy({ items: [lead], others: [edge], dx: 297, dy: 0, zoom });
      assert.equal(found.dx, sticks ? 296 + d : 296, `borde a zoom ${zoom}, ${d} px`);
      assert.equal(found.guides.length, sticks ? 1 : 0);
      if (sticks) assert.deepEqual(found.guides[0], { axis: 'x', at: 400 + d, from: 0, to: 596 });
      // Centro con centro: el centro del panel cae en 1100 y el del otro en 1100 + d.
      const center = box('center', 1000 + d, 0, 200, 100);
      const centered = moveBy({ items: [lead], others: [center], dx: 1049, dy: 0, zoom });
      assert.equal(centered.dx, sticks ? 1048 + d : 1048, `centro a zoom ${zoom}, ${d} px`);
      if (sticks) assert.equal(centered.guides[0].at, 1100 + d);
    }
  }
  const vertical = moveBy({ items: [box('a', 0, 0, 100, 100)], others: [box('o', 600, 200, 100, 100)], dx: 0, dy: 99, zoom: 1 });
  assert.equal(vertical.dy, 100);
  assert.deepEqual(vertical.guides, [{ axis: 'y', at: 200, from: 0, to: 700 }]);
  assert.deepEqual(align(box('a', 0, 0, 100, 100), [], 1), { dx: 0, dy: 0, guides: [] });
});

test('redimensionar pega el borde que se mueve a otro panel dentro de 6 px de pantalla', () => {
  const node = box('a', 0, 0, 400, 240), other = box('o', 500, 400, 200, 100);
  for (const zoom of [.5, 1, 1.5]) {
    const near = resizeBy({ node, handle: 'e', dx: 97, zoom, others: [other] });
    assert.equal(near.width, 500, `zoom ${zoom}`);
    assert.deepEqual(near.guides, [{ axis: 'x', at: 500, from: 0, to: 500 }]);
  }
  assert.equal(resizeBy({ node, handle: 'e', dx: 95, zoom: 1, others: [other] }).width, 500);
  assert.equal(resizeBy({ node, handle: 'e', dx: 95, zoom: 1.5, others: [other] }).width, 496);
});

test('cada una de las ocho asas respeta el mínimo del tipo y deja fijo el borde opuesto', () => {
  assert.deepEqual(HANDLES, ['n', 'e', 's', 'w', 'nw', 'ne', 'sw', 'se']);
  const mins = { terminal: [400, 240], note: [320, 240], reference: [180, 150], zone: [240, 160], browser: [320, 240] };
  for (const [type, [minWidth, minHeight]] of Object.entries(mins)) {
    assert.deepEqual(minSize(type), [minWidth, minHeight]);
    const node = box('a', 100, 100, 600, 400, { type });
    for (const handle of HANDLES) {
      const dx = handle.includes('e') ? -2000 : handle.includes('w') ? 2000 : 0;
      const dy = handle.includes('s') ? -2000 : handle.includes('n') ? 2000 : 0;
      for (const snapping of [true, false]) {
        const result = resizeBy({ node, handle, dx, dy, snapping });
        const horizontal = /[ew]/.test(handle), vertical = /[ns]/.test(handle);
        assert.equal(result.width, horizontal ? minWidth : 600, `${type} ${handle} ancho`);
        assert.equal(result.height, vertical ? minHeight : 400, `${type} ${handle} alto`);
        assert.equal(result.x, handle.includes('w') ? 700 - minWidth : 100, `${type} ${handle} x`);
        assert.equal(result.y, handle.includes('n') ? 500 - minHeight : 100, `${type} ${handle} y`);
      }
    }
  }
});

test('una referencia con imagen conserva su proporción; Mayús o un enlace la liberan', () => {
  const aspect = 16 / 9, node = box('r', 0, 0, 320, REFERENCE_CHROME + 180, { type: 'reference', data: { aspect } });
  const ratio = result => Math.abs((result.height - REFERENCE_CHROME) * aspect - result.width) <= 1;
  const wider = resizeBy({ node, handle: 'e', dx: 160 });
  assert.deepEqual([wider.x, wider.y, wider.width, wider.height], [0, 0, 480, 340]);
  const taller = resizeBy({ node, handle: 'n', dy: -90 });
  assert.ok(ratio(taller));
  assert.equal(taller.y + taller.height, 250, 'el borde inferior queda fijo');
  assert.equal(taller.x, 0);
  const smallest = resizeBy({ node, handle: 'w', dx: 1000 });
  assert.deepEqual([smallest.x, smallest.y, smallest.width, smallest.height], [140, 0, 180, 171]);
  for (const handle of HANDLES) assert.ok(ratio(resizeBy({ node, handle, dx: 37, dy: 53 })), handle);
  const free = resizeBy({ node, handle: 's', dy: 80, free: true });
  assert.deepEqual([free.width, free.height], [320, 328]);
  const link = resizeBy({ node: { ...node, data: { aspect, kind: 'link' } }, handle: 's', dy: 80 });
  assert.deepEqual([link.width, link.height], [320, 328]);
});

test('mover un grupo usa los paneles, no la zona, para las guías', () => {
  const zone = box('z', 0, 0, 1000, 800, { type: 'zone' }), inner = box('a', 96, 96, 400, 240);
  const other = box('o', 600, 99, 300, 200);
  const found = moveBy({ items: [zone, inner], lead: zone, others: [other], dx: 0, dy: 0, zoom: 1 });
  assert.equal(found.dy, 3);
  assert.equal(found.dx, 0);
});
