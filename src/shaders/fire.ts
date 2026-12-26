import { clamp01, gradient, mix, paintPixels, type Pixel, type RGB, type Shader } from './common.js';

function hash(x: number, y: number): number {
  let n = Math.imul(x, 374761393) + Math.imul(y, 668265263);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function noise(x: number, y: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const top = hash(xi, yi) * (1 - u) + hash(xi + 1, yi) * u;
  const bottom = hash(xi, yi + 1) * (1 - u) + hash(xi + 1, yi + 1) * u;
  return top * (1 - v) + bottom * v;
}

/** Four octaves, normalized to 0..1. */
const fbm = (x: number, y: number): number =>
  (noise(x, y) * 8 +
    noise(x * 2.03, y * 2.03) * 4 +
    noise(x * 4.01, y * 4.01) * 2 +
    noise(x * 8.05, y * 8.05)) /
  15;

// Blackbody ramp: ember, red, orange, gold, white-hot.
const PALETTE: readonly RGB[] = [
  [70, 4, 0],
  [190, 22, 0],
  [255, 108, 0],
  [255, 200, 35],
  [255, 252, 225],
];

/** Sparks are a pure function of time, so no state is kept between frames. */
function sparks(width: number, rows: number, t: number, p: number): Map<number, RGB> {
  const lit = new Map<number, RGB>();
  const count = Math.round(width * (0.2 + 0.3 * p));

  for (let i = 0; i < count; i++) {
    const age = t * (0.45 + hash(i, 1) * 0.7) + hash(i, 2);
    const cycle = Math.floor(age);
    const life = age - cycle;
    const sway = Math.sin(life * 9 + i) * 1.8;
    const x = Math.round(width * (0.08 + 0.84 * hash(i, cycle)) + sway);
    const y = Math.round((rows - 1) * (0.8 - life * (0.55 + 0.45 * hash(cycle, i))));
    if (x < 0 || x >= width || y < 0) continue;

    const color = mix([255, 235, 150], [200, 45, 0], life);
    lit.set(y * width + x, color);
  }
  return lit;
}

/** Half-block fire with rising sparks. Flames grow with `progress`. */
export const fire: Shader = (width, height, time, progress) => {
  const t = time / 1000;
  const p = clamp01(progress);
  const rows = height * 2;
  const reach = 0.45 + 0.45 * p;
  const embers = sparks(width, rows, t, p);

  return paintPixels(width, height, (x, y): Pixel => {
    const rise = (rows - 1 - y) / rows;
    // Warping the sample point makes the tongues curl instead of just scroll.
    const warp = (fbm(x * 0.08, y * 0.08 + t * 1.4) - 0.5) * 5;
    const turbulence = fbm((x + warp) * 0.17, y * 0.11 + t * 2.8) - 0.5;
    const edge = Math.min(1, (Math.min(x, width - 1 - x) + 2) / (width * 0.18));
    const heat = clamp01((1 - rise / reach + turbulence * (1.5 + 2.2 * rise)) * edge);

    if (heat < 0.1) return embers.get(y * width + x) ?? null;
    return gradient(PALETTE, Math.pow((heat - 0.1) / 0.9, 1.5));
  });
};
