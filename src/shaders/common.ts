import { ansi } from '../ansi.js';

/** `time` is in milliseconds, `progress` is 0..1. Returns one string per row. */
export type Shader = (width: number, height: number, time: number, progress: number) => string[];

export type RGB = readonly [number, number, number];
/** `null` leaves the terminal's own background showing. */
export type Pixel = RGB | null;

export const clamp01 = (v: number): number => Math.min(1, Math.max(0, v));

export const smoothstep = (v: number): number => {
  const t = clamp01(v);
  return t * t * (3 - 2 * t);
};

export const mix = (a: RGB, b: RGB, t: number): RGB => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];

/** Samples evenly spaced color stops at `v` in 0..1. */
export function gradient(stops: readonly RGB[], v: number): RGB {
  const s = clamp01(v) * (stops.length - 1);
  const i = Math.min(stops.length - 2, Math.floor(s));
  return mix(stops[i]!, stops[i + 1]!, s - i);
}

// Dropping the low 2 bits lengthens color runs and shrinks output.
const channels = ([r, g, b]: RGB): string => `${r & 0xfc};${g & 0xfc};${b & 0xfc}`;

const DEFAULT_BG = '\x1b[49m';

/**
 * Renders two square-ish pixels per cell using half blocks.
 * `pixel` is sampled on a grid of `width` x `height * 2`.
 */
export function paintPixels(
  width: number,
  height: number,
  pixel: (x: number, y: number) => Pixel,
): string[] {
  return Array.from({ length: height }, (_, row) => {
    let line = '';
    let lastFg = '';
    let lastBg = DEFAULT_BG;

    for (let x = 0; x < width; x++) {
      const top = pixel(x, row * 2);
      const bottom = pixel(x, row * 2 + 1);
      // The foreground paints whichever half is lit when the other is empty.
      const front = top ?? bottom;
      const back = top ? bottom : null;

      const bg = back ? `\x1b[48;2;${channels(back)}m` : DEFAULT_BG;
      if (bg !== lastBg) line += lastBg = bg;

      if (!front) {
        line += ' ';
        continue;
      }
      const fg = `\x1b[38;2;${channels(front)}m`;
      if (fg !== lastFg) line += lastFg = fg;
      line += top ? '▀' : '▄';
    }
    return line + ansi.reset;
  });
}
