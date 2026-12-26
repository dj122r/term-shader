/** `time` is in milliseconds, `progress` is 0..1. Returns one string per row. */
export type Shader = (width: number, height: number, time: number, progress: number) => string[];
export type RGB = readonly [number, number, number];
/** `null` leaves the terminal's own background showing. */
export type Pixel = RGB | null;
export declare const clamp01: (v: number) => number;
export declare const smoothstep: (v: number) => number;
export declare const mix: (a: RGB, b: RGB, t: number) => RGB;
/** Samples evenly spaced color stops at `v` in 0..1. */
export declare function gradient(stops: readonly RGB[], v: number): RGB;
/**
 * Renders two square-ish pixels per cell using half blocks.
 * `pixel` is sampled on a grid of `width` x `height * 2`.
 */
export declare function paintPixels(width: number, height: number, pixel: (x: number, y: number) => Pixel): string[];
