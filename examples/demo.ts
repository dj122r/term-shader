import { Renderer, type FrameFn } from '../src/index.js';
import { fire } from '../src/shaders/fire.js';
import { plasma } from '../src/shaders/plasma.js';

const SHADERS = [fire, plasma] as const;
/** One 0 -> 1 -> 0 progress cycle. The shader changes after each cycle. */
const CYCLE_MS = 8000;

function parseDuration(args: readonly string[]): number | undefined {
  const i = args.indexOf('--duration');
  if (i === -1) return undefined;
  const seconds = Number(args[i + 1]);
  if (!Number.isFinite(seconds) || seconds <= 0) {
    console.error('Usage: demo [--compact] [--duration <seconds>]');
    process.exit(1);
  }
  return seconds * 1000;
}

const args = process.argv.slice(2);
const compact = args.includes('--compact');
const durationMs = parseDuration(args);

const renderer = new Renderer(
  compact
    ? { width: 32, height: 4 }
    : { width: 'full', height: 'full', reservedRows: 0 },
);

const frame: FrameFn = (elapsed, _frame, { width, height }) => {
  let progress: number;
  let scene: number;

  if (durationMs === undefined) {
    // Cosine easing: no jump or sharp turn at either end.
    progress = (1 - Math.cos((elapsed / CYCLE_MS) * 2 * Math.PI)) / 2;
    scene = Math.floor(elapsed / CYCLE_MS) % SHADERS.length;
  } else {
    if (elapsed >= durationMs) {
      renderer.stop();
      return [];
    }
    // A single 0 -> 1 run, split evenly between the shaders.
    progress = elapsed / durationMs;
    scene = Math.floor(progress * SHADERS.length);
  }

  return SHADERS[scene]!(width, height, elapsed, progress);
};

renderer.start(frame);
