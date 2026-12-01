import { gridStep } from './canvasGrid.js';

// Fondo vivo (Sistema v3 · lienzo, «Halo»): los puntos del fondo alrededor de un panel.
// Todo en coordenadas del mundo. El paso de la rejilla en el mundo solo cambia cuando
// la rejilla dobla su espaciado, así que un halo no se recalcula al mover la cámara.
export const HALO_REACH = 4;  // pasos de rejilla alrededor del panel
export const SHOCK_REACH = 12; // la onda de llegada de un aviso: más amplia que el halo

export function haloStep(grid, zoom) {
  const z = Number.isFinite(zoom) && zoom > 0 ? zoom : 1;
  // gridStep dobla el paso en pantalla: en el mundo es grid × 2^n (redondeado para no arrastrar decimales).
  return grid * Math.round(gridStep(grid, z) / (grid * z));
}

// Caja alrededor del panel, alineada con la rejilla del mundo: sus bordes caen
// en múltiplos del paso, así sus puntos coinciden con los del fondo.
export function haloBox(rect, step, reach = HALO_REACH) {
  const pad = step * reach;
  const left = Math.floor((rect.x - pad) / step) * step, top = Math.floor((rect.y - pad) / step) * step;
  const right = Math.ceil((rect.x + rect.width + pad) / step) * step, bottom = Math.ceil((rect.y + rect.height + pad) / step) * step;
  return { left, top, width: right - left, height: bottom - top, reach: pad };
}

// Qué dice el fondo: seleccionado y arrastrando mandan sobre el estado; en reposo, nada.
const STATES = { working: 'working', attention: 'attention', finished: 'done', error: 'failed' };
export function haloKind(state, { selected = false, dragging = false } = {}) {
  if (dragging) return 'dragging';
  if (selected) return 'selected';
  return STATES[state] || null;
}

// Retraso propio de un panel (ms, negativo) para que dos sesiones no latan al unísono.
export function haloLag(id, span = 2400) {
  let hash = 0;
  for (const ch of String(id)) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  return -((hash % 24) * span) / 24;
}
