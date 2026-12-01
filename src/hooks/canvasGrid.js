// Spacing of the dot grid in screen pixels: the world grid scaled by the zoom,
// doubled until dots sit at least `min` pixels apart. Closed form on purpose:
// a doubling loop never ends for a zoom that is zero or negative.
export function gridStep(grid, zoom, min = 14) {
  const base = grid * (Number.isFinite(zoom) && zoom > 0 ? zoom : 1);
  if (base >= min) return base;
  let step = base * 2 ** Math.ceil(Math.log2(min / base));
  if (step < min) step *= 2;
  return step;
}

// The grid steps back as the map zooms out: fine dots fade from 60 % to 30 %,
// the larger ones from 35 % to 15 %. Rounded so a zoom frame rarely rewrites them.
const ramp = (zoom, from, to) => Math.round(Math.min(1, Math.max(0, (zoom - to) / (from - to))) * 100) / 100;
export function gridFade(zoom) {
  const z = Number.isFinite(zoom) && zoom > 0 ? zoom : 1;
  return { minor: ramp(z, .6, .3), major: ramp(z, .35, .15) };
}
