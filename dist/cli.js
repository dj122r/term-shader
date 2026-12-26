#!/usr/bin/env node
import {
  Renderer,
  ansi
} from "./chunk-R3W5CGLW.js";

// src/cli.ts
import { spawn } from "child_process";
import { constants } from "os";
import { parseArgs } from "util";

// src/shaders/common.ts
var clamp01 = (v) => Math.min(1, Math.max(0, v));
var smoothstep = (v) => {
  const t = clamp01(v);
  return t * t * (3 - 2 * t);
};
var mix = (a, b, t) => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t
];
function gradient(stops, v) {
  const s = clamp01(v) * (stops.length - 1);
  const i = Math.min(stops.length - 2, Math.floor(s));
  return mix(stops[i], stops[i + 1], s - i);
}
var channels = ([r, g, b]) => `${r & 252};${g & 252};${b & 252}`;
var DEFAULT_BG = "\x1B[49m";
function paintPixels(width, height, pixel) {
  return Array.from({ length: height }, (_, row) => {
    let line = "";
    let lastFg = "";
    let lastBg = DEFAULT_BG;
    for (let x = 0; x < width; x++) {
      const top = pixel(x, row * 2);
      const bottom = pixel(x, row * 2 + 1);
      const front = top ?? bottom;
      const back = top ? bottom : null;
      const bg = back ? `\x1B[48;2;${channels(back)}m` : DEFAULT_BG;
      if (bg !== lastBg) line += lastBg = bg;
      if (!front) {
        line += " ";
        continue;
      }
      const fg = `\x1B[38;2;${channels(front)}m`;
      if (fg !== lastFg) line += lastFg = fg;
      line += top ? "\u2580" : "\u2584";
    }
    return line + ansi.reset;
  });
}

// src/shaders/fire.ts
function hash(x, y) {
  let n = Math.imul(x, 374761393) + Math.imul(y, 668265263);
  n = Math.imul(n ^ n >>> 13, 1274126177);
  return ((n ^ n >>> 16) >>> 0) / 4294967296;
}
function noise(x, y) {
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
var fbm = (x, y) => (noise(x, y) * 8 + noise(x * 2.03, y * 2.03) * 4 + noise(x * 4.01, y * 4.01) * 2 + noise(x * 8.05, y * 8.05)) / 15;
var PALETTE = [
  [70, 4, 0],
  [190, 22, 0],
  [255, 108, 0],
  [255, 200, 35],
  [255, 252, 225]
];
function sparks(width, rows, t, p) {
  const lit = /* @__PURE__ */ new Map();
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
var fire = (width, height, time, progress) => {
  const t = time / 1e3;
  const p = clamp01(progress);
  const rows = height * 2;
  const reach = 0.45 + 0.45 * p;
  const embers = sparks(width, rows, t, p);
  return paintPixels(width, height, (x, y) => {
    const rise = (rows - 1 - y) / rows;
    const warp = (fbm(x * 0.08, y * 0.08 + t * 1.4) - 0.5) * 5;
    const turbulence = fbm((x + warp) * 0.17, y * 0.11 + t * 2.8) - 0.5;
    const edge = Math.min(1, (Math.min(x, width - 1 - x) + 2) / (width * 0.18));
    const heat = clamp01((1 - rise / reach + turbulence * (1.5 + 2.2 * rise)) * edge);
    if (heat < 0.1) return embers.get(y * width + x) ?? null;
    return gradient(PALETTE, Math.pow((heat - 0.1) / 0.9, 1.5));
  });
};

// src/shaders/plasma.ts
var PALETTES = [
  // Cyberpunk: indigo, electric blue, cyan, violet.
  [[18, 6, 60], [45, 60, 230], [0, 235, 255], [150, 60, 255], [18, 6, 60]],
  // Synthwave: plum, hot pink, sunset orange, magenta.
  [[45, 0, 60], [255, 30, 150], [255, 170, 60], [200, 20, 220], [45, 0, 60]],
  // Complete: deep teal, emerald, mint, aqua.
  [[0, 30, 45], [0, 175, 105], [170, 255, 190], [0, 190, 200], [0, 30, 45]]
];
var plasma = (width, height, time, progress) => {
  const t = time / 1e3;
  const s = clamp01(progress) * (PALETTES.length - 1);
  const i = Math.min(PALETTES.length - 2, Math.floor(s));
  const blend = smoothstep(s - i);
  const stops = PALETTES[i].map((c, k) => mix(c, PALETTES[i + 1][k], blend));
  return paintPixels(width, height, (px, py) => {
    const x = (px - width / 2) / 9;
    const y = (py - height) / 9;
    const ax = x + 0.9 * Math.sin(y * 1.3 + t * 0.9);
    const ay = y + 0.9 * Math.sin(x * 1.1 - t * 0.7);
    const bx = ax + 0.6 * Math.sin(ay * 1.9 - t * 1.1);
    const by = ay + 0.6 * Math.sin(ax * 1.7 + t * 0.8);
    const wave = (Math.sin(bx * 1.4 + t) + Math.sin(by * 1.6 - t * 1.3) + Math.sin((bx + by) * 0.9 + t * 0.6) + Math.sin(Math.hypot(bx, by) * 2.1 - t * 1.8)) / 4;
    const color = gradient(stops, 0.5 + wave * 0.6);
    const glow = Math.pow(1 - Math.min(1, Math.abs(wave) * 3), 3) * 0.45;
    return mix(color, [255, 245, 255], glow);
  });
};

// src/cli.ts
var USAGE = `Usage:
  term-shader demo [--effect fire|plasma]
  term-shader [--effect fire|plasma] -- <command...>`;
var EFFECTS = /* @__PURE__ */ new Map([["fire", fire], ["plasma", plasma]]);
var MAX_CAPTURE = 1024 * 1024;
function animate(renderer, shader, progress) {
  renderer.start((ms) => {
    const width = Math.min(60, Math.max(1, (process.stderr.columns || 80) - 1));
    return shader(width, 6, ms, progress(ms));
  });
}
function run(renderer, shader, [file, ...args]) {
  const child = spawn(file, args, {
    stdio: [process.stdin.isTTY ? "ignore" : "inherit", "pipe", "pipe"]
  });
  const chunks = [];
  let size = 0;
  const capture = (chunk) => {
    chunks.push(chunk);
    size += chunk.length;
    while (size > MAX_CAPTURE && chunks.length > 1) size -= chunks.shift().length;
  };
  child.stdout?.on("data", capture);
  child.stderr?.on("data", capture);
  let interrupts = 0;
  const onInt = () => {
    if (++interrupts > 1) child.kill("SIGKILL");
  };
  const onTerm = () => {
    child.kill("SIGTERM");
  };
  process.on("SIGINT", onInt);
  process.on("SIGTERM", onTerm);
  let failure;
  child.on("error", (error) => {
    failure = error;
  });
  child.on("close", (code, signal) => {
    renderer.stop();
    process.off("SIGINT", onInt);
    process.off("SIGTERM", onTerm);
    let exitCode = code ?? 1;
    if (failure) exitCode = failure.code === "ENOENT" ? 127 : 126;
    else if (signal) exitCode = 128 + (constants.signals[signal] ?? 0);
    process.exitCode = exitCode;
    const name = [file, ...args].join(" ");
    if (exitCode === 0) {
      process.stderr.write(`\u2714 ${name}
`);
      return;
    }
    const reason = failure?.message ?? (signal ? `killed by ${signal}` : `exit ${exitCode}`);
    process.stderr.write(`\u2716 ${name} (${reason})
`);
    process.stderr.write(Buffer.concat(chunks));
  });
  animate(renderer, shader, (ms) => 1 - Math.exp(-ms / 15e3));
}
function main() {
  const argv = process.argv.slice(2);
  const split = argv.indexOf("--");
  const command = split === -1 ? [] : argv.slice(split + 1);
  const { values, positionals } = parseArgs({
    args: split === -1 ? argv : argv.slice(0, split),
    allowPositionals: true,
    options: {
      effect: { type: "string", short: "e", default: "plasma" },
      help: { type: "boolean", short: "h" }
    }
  });
  if (values.help) {
    console.log(USAGE);
    return;
  }
  const shader = EFFECTS.get(values.effect);
  if (!shader) throw new Error(`Unknown effect "${values.effect}"`);
  const demo = positionals.length === 1 && positionals[0] === "demo" && split === -1;
  const [file, ...args] = command;
  if (!demo && (positionals.length > 0 || !file)) throw new Error('Expected "demo" or "-- <command>"');
  const renderer = new Renderer({ stream: process.stderr });
  if (demo) {
    animate(renderer, shader, (ms) => 1 - Math.abs(ms / 8e3 % 2 - 1));
  } else {
    run(renderer, shader, [file, ...args]);
  }
}
try {
  main();
} catch (error) {
  console.error(`term-shader: ${error.message}

${USAGE}`);
  process.exitCode = 2;
}
