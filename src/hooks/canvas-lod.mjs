// Niveles de detalle de una sesión en el mapa (Sistema v3 · sesión, «Regla del zoom»).
// Cada nivel es una interfaz propia a tamaño de lectura: el hueco del panel sigue en el mundo
// escalado y su contenido se compone a (ancho / k) × (alto / k) y se reescala por k = 1 / zoom.
export const LOD_FULL = .7, LOD_MID = .45, LOD_FAR = .25;
// Los topes de la cámara (Canvas.jsx): k nunca pasa de 1 / LOD_MIN_ZOOM.
export const LOD_MIN_ZOOM = .15;
export const LODS = ['full', 'mid', 'far', 'dot'];

// completo ≥ 70 % · medio 45–70 % · lejos 25–45 % · muy lejos < 25 %.
export function lodOf(zoom) {
  const z = Number.isFinite(zoom) ? zoom : 1;
  return z >= LOD_FULL ? 'full' : z >= LOD_MID ? 'mid' : z >= LOD_FAR ? 'far' : 'dot';
}

// k: 1 en completo; por debajo, lo que devuelve el contenido a su tamaño de pantalla, entre 1 y 1 / LOD_MIN_ZOOM.
export function lodScale(zoom) {
  if (lodOf(zoom) === 'full') return 1;
  return Math.min(1 / LOD_MIN_ZOOM, Math.max(1, 1 / Math.max(zoom, LOD_MIN_ZOOM)));
}
