// Geometría de los gestos del lienzo, en coordenadas del mundo: imán a 8 px,
// guías con bordes y centros de otros paneles a menos de GUIDE px de pantalla,
// y redimensionado por cualquiera de las ocho asas con el mínimo de cada tipo.
export const SNAP = 8;
export const GUIDE = 6;
export const HANDLES = Object.freeze(['n', 'e', 's', 'w', 'nw', 'ne', 'sw', 'se']);
// Cabecera y pie que rodean la imagen de una referencia, que conserva su proporción.
export const REFERENCE_CHROME = 70;
const MIN = { terminal: [400, 240], note: [320, 240], reference: [180, 150], zone: [240, 160] };
export const minSize = type => MIN[type] || [320, 240];

const scaleOf = zoom => Number.isFinite(zoom) && zoom > 0 ? zoom : 1;
export const snapValue = (value, snapping = true, unit = SNAP) => snapping ? Math.round(value / unit) * unit : Math.round(value);

export function bounds(list) {
  const x = Math.min(...list.map(n => n.x)), y = Math.min(...list.map(n => n.y));
  return { x, y, width: Math.max(...list.map(n => n.x + n.width)) - x, height: Math.max(...list.map(n => n.y + n.height)) - y };
}

const SIZE = { x: 'width', y: 'height' }, CROSS = { x: 'y', y: 'x' };
const guide = (axis, at, box, other) => {
  const cross = CROSS[axis], size = SIZE[cross];
  return { axis, at, from: Math.min(box[cross], other[cross]), to: Math.max(box[cross] + box[size], other[cross] + other[size]) };
};

/** Bordes con bordes y centros con centros: el desplazamiento que pega `box` a otro panel por eje, con su guía. */
export function align(box, others, zoom) {
  const z = scaleOf(zoom), out = { dx: 0, dy: 0, guides: [] };
  for (const axis of ['x', 'y']) {
    const size = SIZE[axis];
    let best = null;
    for (const other of others) for (const a of [0, .5, 1]) for (const b of [0, .5, 1]) {
      if ((a === .5) !== (b === .5)) continue;
      const at = other[axis] + other[size] * b, diff = at - (box[axis] + box[size] * a);
      if (Math.abs(diff) * z <= GUIDE && (!best || Math.abs(diff) < Math.abs(best.diff))) best = { diff, at, other };
    }
    if (!best) continue;
    out[axis === 'x' ? 'dx' : 'dy'] = best.diff;
    const moved = { ...box, [axis]: box[axis] + best.diff };
    out.guides.push(guide(axis, best.at, moved, best.other));
  }
  return out;
}

/**
 * Desplazamiento final de un grupo que se mueve dx, dy (mundo). Con imán el panel
 * guía cae en la rejilla y el conjunto se pega a los demás; sin imán, al píxel.
 */
export function moveBy({ items, others = [], lead = items[0], dx, dy, zoom = 1, snapping = true }) {
  let mx = snapValue(lead.x + dx, snapping) - lead.x, my = snapValue(lead.y + dy, snapping) - lead.y, guides = [];
  if (snapping && others.length) {
    const panels = items.filter(n => n.type !== 'zone'), box = bounds(panels.length ? panels : items);
    const found = align({ ...box, x: box.x + mx, y: box.y + my }, others, zoom);
    mx += found.dx; my += found.dy; guides = found.guides;
  }
  return { dx: mx, dy: my, guides };
}

/**
 * Caja de `node` tras arrastrar el asa `handle` dx, dy (mundo). El borde que se
 * mueve cae en la rejilla o en un borde o centro cercano; el opuesto queda fijo.
 * Una referencia con imagen conserva su proporción salvo con `free` (Mayús).
 */
export function resizeBy({ node, handle = 'se', dx = 0, dy = 0, zoom = 1, snapping = true, others = [], free = false }) {
  const z = scaleOf(zoom), [minWidth, minHeight] = minSize(node.type), hits = {};
  let left = node.x, top = node.y, right = node.x + node.width, bottom = node.y + node.height;
  const pull = (value, axis) => {
    if (!snapping) return Math.round(value);
    let best = null;
    for (const other of others) for (const b of [0, .5, 1]) {
      const at = other[axis] + other[SIZE[axis]] * b, diff = at - value;
      if (Math.abs(diff) * z <= GUIDE && (!best || Math.abs(diff) < Math.abs(best.diff))) best = { diff, at, other };
    }
    if (best) { hits[axis] = best; return best.at; }
    return snapValue(value);
  };
  if (handle.includes('e')) right = Math.max(left + minWidth, pull(right + dx, 'x'));
  if (handle.includes('w')) left = Math.min(right - minWidth, pull(left + dx, 'x'));
  if (handle.includes('s')) bottom = Math.max(top + minHeight, pull(bottom + dy, 'y'));
  if (handle.includes('n')) top = Math.min(bottom - minHeight, pull(top + dy, 'y'));
  const aspect = node.data?.aspect;
  if (node.type === 'reference' && aspect > 0 && node.data.kind !== 'link' && !free) {
    const horizontal = /[ew]/.test(handle);
    const width = horizontal ? right - left : Math.max(minWidth, Math.round((bottom - top - REFERENCE_CHROME) * aspect));
    const height = Math.round(REFERENCE_CHROME + width / aspect);
    if (handle.includes('w')) left = right - width; else right = left + width;
    if (handle.includes('n')) top = bottom - height; else bottom = top + height;
  }
  const box = { x: left, y: top, width: right - left, height: bottom - top };
  const guides = [];
  if (hits.x && (hits.x.at === left || hits.x.at === right)) guides.push(guide('x', hits.x.at, box, hits.x.other));
  if (hits.y && (hits.y.at === top || hits.y.at === bottom)) guides.push(guide('y', hits.y.at, box, hits.y.other));
  return { ...box, guides };
}
