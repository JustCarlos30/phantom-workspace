import { attentionLevel, LEVELS } from './attention-levels.mjs';
import { pulseState } from './terminalBorderState.mjs';

export const EDGES = Object.freeze(['top', 'right', 'bottom', 'left']);
const WHERE = { top: 'arriba', right: 'a la derecha', bottom: 'abajo', left: 'a la izquierda' };
const PULSE_STATE = { 'pulse-attention': 'attention', 'pulse-turn': 'attention', 'pulse-working': 'working', 'pulse-success': 'finished', 'pulse-error': 'error' };

// The panel's data-panel-state, derived exactly as CanvasNode does.
export function panelState(node, activity, chatPulse) {
  if (node?.data?.chat?.provider) return chatPulse?.state || 'rest';
  return PULSE_STATE[pulseState(node || {}, activity, chatPulse?.pulse)] || 'rest';
}

export const isBlocking = (node, activity, chatPulse) => !!node && node.type !== 'zone' && attentionLevel(panelState(node, activity, chatPulse)) === LEVELS.BLOCKING;

// With the nearest session's title: «Pagos te necesita a la izquierda», «Pagos y 2 más te necesitan arriba».
export function offscreenLabel(edge, count, title) {
  const n = Math.max(1, Math.floor(Number(count) || 0)), name = typeof title === 'string' ? title.trim() : '';
  if (name) return `${name}${n > 1 ? ` y ${n - 1} más te necesitan` : ' te necesita'} ${WHERE[edge] || ''}`.trim();
  return `${n} ${n === 1 ? 'sesión te necesita' : 'sesiones te necesitan'} ${WHERE[edge] || ''}`.trim();
}

// Nearest free point to `desired` inside [lo, hi] once the blocked intervals are carved out.
function place(desired, lo, hi, blocked) {
  if (hi < lo) return null;
  const merged = [];
  for (const [a, b] of blocked.filter(([a, b]) => b > lo && a < hi).sort((p, q) => p[0] - q[0])) {
    const last = merged[merged.length - 1];
    if (last && a <= last[1]) last[1] = Math.max(last[1], b); else merged.push([a, b]);
  }
  const free = [];
  let start = lo;
  for (const [a, b] of merged) { if (a > start) free.push([start, a]); start = Math.max(start, b); }
  if (start <= hi) free.push([start, hi]);
  let best = null;
  for (const [a, b] of free) {
    const p = Math.min(b, Math.max(a, desired));
    if (best === null || Math.abs(p - desired) < Math.abs(best - desired)) best = p;
  }
  return best;
}

// One mark per edge of the visible area for the nodes that lie fully outside it.
// viewport: { width, height, top, right, bottom, left (insets), avoid: [{ x, y, width, height }] }
// camera: { x, y, zoom }. Returns [{ edge, count, nearestId, position, x, y }].
export function offscreenTargets(nodes, viewport, camera, { size = 28, gap = 8 } = {}) {
  const v = viewport || {};
  const zoom = camera?.zoom > 0 ? camera.zoom : 1, ox = camera?.x || 0, oy = camera?.y || 0;
  const left = v.left || 0, top = v.top || 0, right = (v.width || 0) - (v.right || 0), bottom = (v.height || 0) - (v.bottom || 0);
  if (!(right > left && bottom > top) || !Array.isArray(nodes)) return [];
  const mx = (left + right) / 2, my = (top + bottom) / 2, hw = (right - left) / 2, hh = (bottom - top) / 2;
  const groups = new Map();
  for (const n of nodes) {
    if (!n || ![n.x, n.y, n.width, n.height].every(Number.isFinite)) continue;
    const x1 = n.x * zoom + ox, y1 = n.y * zoom + oy, x2 = x1 + n.width * zoom, y2 = y1 + n.height * zoom;
    const above = y2 <= top, below = y1 >= bottom, before = x2 <= left, after = x1 >= right;
    if (!above && !below && !before && !after) continue;
    const cx = (x1 + x2) / 2, cy = (y1 + y2) / 2, dx = cx - mx, dy = cy - my;
    const vertical = above || below, horizontal = before || after;
    const sideways = horizontal && (!vertical || Math.abs(dx) / hw >= Math.abs(dy) / hh);
    const edge = sideways ? (dx < 0 ? 'left' : 'right') : (dy < 0 ? 'top' : 'bottom');
    const distance = Math.hypot(dx, dy);
    const group = groups.get(edge);
    if (!group) groups.set(edge, { count: 1, nearestId: n.id, distance, desired: sideways ? cy : cx });
    else {
      group.count += 1;
      if (distance < group.distance) Object.assign(group, { nearestId: n.id, distance, desired: sideways ? cy : cx });
    }
  }
  const half = size / 2, reach = gap + half;
  const avoid = Array.isArray(v.avoid) ? v.avoid.filter(r => r && [r.x, r.y, r.width, r.height].every(Number.isFinite)) : [];
  const out = [];
  for (const edge of EDGES) {
    const group = groups.get(edge);
    if (!group) continue;
    const sideways = edge === 'left' || edge === 'right';
    const cross = edge === 'top' ? top + reach : edge === 'bottom' ? bottom - reach : edge === 'left' ? left + reach : right - reach;
    const blocked = avoid.filter(r => sideways ? r.x < cross + half && r.x + r.width > cross - half : r.y < cross + half && r.y + r.height > cross - half)
      .map(r => sideways ? [r.y - reach, r.y + r.height + reach] : [r.x - reach, r.x + r.width + reach]);
    const position = sideways ? place(group.desired, top + reach, bottom - reach, blocked) : place(group.desired, left + reach, right - reach, blocked);
    if (position === null) continue;
    out.push({ edge, count: group.count, nearestId: group.nearestId, position, x: sideways ? cross : position, y: sideways ? position : cross });
  }
  return out;
}
