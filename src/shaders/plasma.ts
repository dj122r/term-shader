import { clamp01, gradient, mix, paintPixels, smoothstep, type RGB, type Shader } from './common.js';

// Each palette starts and ends on its dark tone.
const PALETTES: readonly (readonly RGB[])[] = [
  // Cyberpunk: indigo, electric blue, cyan, violet.
  [[18, 6, 60], [45, 60, 230], [0, 235, 255], [150, 60, 255], [18, 6, 60]],
  // Synthwave: plum, hot pink, sunset orange, magenta.
  [[45, 0, 60], [255, 30, 150], [255, 170, 60], [200, 20, 220], [45, 0, 60]],
  // Complete: deep teal, emerald, mint, aqua.
  [[0, 30, 45], [0, 175, 105], [170, 255, 190], [0, 190, 200], [0, 30, 45]],
];

/** Domain-warped plasma shifting from cyberpunk blue to emerald with `progress`. */
export const plasma: Shader = (width, height, time, progress) => {
  const t = time / 1000;
  const s = clamp01(progress) * (PALETTES.length - 1);
  const i = Math.min(PALETTES.length - 2, Math.floor(s));
  const blend = smoothstep(s - i);
  const stops = PALETTES[i]!.map((c, k) => mix(c, PALETTES[i + 1]![k]!, blend));

  return paintPixels(width, height, (px, py) => {
    const x = (px - width / 2) / 9;
    const y = (py - height) / 9;

    // Two rounds of warping give the liquid, folded look.
    const ax = x + 0.9 * Math.sin(y * 1.3 + t * 0.9);
    const ay = y + 0.9 * Math.sin(x * 1.1 - t * 0.7);
    const bx = ax + 0.6 * Math.sin(ay * 1.9 - t * 1.1);
    const by = ay + 0.6 * Math.sin(ax * 1.7 + t * 0.8);

    const wave =
      (Math.sin(bx * 1.4 + t) +
        Math.sin(by * 1.6 - t * 1.3) +
        Math.sin((bx + by) * 0.9 + t * 0.6) +
        Math.sin(Math.hypot(bx, by) * 2.1 - t * 1.8)) /
      4;

    const color = gradient(stops, 0.5 + wave * 0.6);
    // Thin bright filaments where the interference crosses zero.
    const glow = Math.pow(1 - Math.min(1, Math.abs(wave) * 3), 3) * 0.45;
    return mix(color, [255, 245, 255], glow);
  });
};
