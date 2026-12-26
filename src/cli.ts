#!/usr/bin/env node
import { spawn } from 'node:child_process';
import { constants } from 'node:os';
import { parseArgs } from 'node:util';
import { Renderer } from './renderer.js';
import { fire } from './shaders/fire.js';
import { plasma } from './shaders/plasma.js';
import type { Shader } from './shaders/common.js';

const USAGE = `Usage:
  term-shader demo [--effect fire|plasma]
  term-shader [--effect fire|plasma] -- <command...>`;

const EFFECTS = new Map<string, Shader>([['fire', fire], ['plasma', plasma]]);
const MAX_CAPTURE = 1024 * 1024; // Keep the last 1 MiB of child output.

function animate(renderer: Renderer, shader: Shader, progress: (ms: number) => number): void {
  renderer.start((ms) => {
    const width = Math.min(60, Math.max(1, (process.stderr.columns || 80) - 1));
    return shader(width, 6, ms, progress(ms));
  });
}

function run(renderer: Renderer, shader: Shader, [file, ...args]: [string, ...string[]]): void {
  // A prompt would be hidden by the capture, so a TTY stdin is closed
  // to the child. Piped input still passes through.
  const child = spawn(file, args, {
    stdio: [process.stdin.isTTY ? 'ignore' : 'inherit', 'pipe', 'pipe'],
  });

  const chunks: Buffer[] = [];
  let size = 0;
  const capture = (chunk: Buffer): void => {
    chunks.push(chunk);
    size += chunk.length;
    while (size > MAX_CAPTURE && chunks.length > 1) size -= chunks.shift()!.length;
  };
  child.stdout?.on('data', capture);
  child.stderr?.on('data', capture);

  // Ctrl+C already reaches the child through the process group.
  // A second one force-kills a child that ignores the first.
  let interrupts = 0;
  const onInt = (): void => {
    if (++interrupts > 1) child.kill('SIGKILL');
  };
  const onTerm = (): void => {
    child.kill('SIGTERM');
  };
  process.on('SIGINT', onInt);
  process.on('SIGTERM', onTerm);

  let failure: NodeJS.ErrnoException | undefined;
  child.on('error', (error) => {
    failure = error;
  });

  child.on('close', (code, signal) => {
    renderer.stop();
    process.off('SIGINT', onInt);
    process.off('SIGTERM', onTerm);

    let exitCode = code ?? 1;
    if (failure) exitCode = failure.code === 'ENOENT' ? 127 : 126;
    else if (signal) exitCode = 128 + (constants.signals[signal] ?? 0);
    process.exitCode = exitCode;

    const name = [file, ...args].join(' ');
    if (exitCode === 0) {
      process.stderr.write(`✔ ${name}\n`);
      return;
    }
    const reason = failure?.message ?? (signal ? `killed by ${signal}` : `exit ${exitCode}`);
    process.stderr.write(`✖ ${name} (${reason})\n`);
    process.stderr.write(Buffer.concat(chunks));
  });

  animate(renderer, shader, (ms) => 1 - Math.exp(-ms / 15000));
}

function main(): void {
  const argv = process.argv.slice(2);
  const split = argv.indexOf('--');
  const command = split === -1 ? [] : argv.slice(split + 1);

  const { values, positionals } = parseArgs({
    args: split === -1 ? argv : argv.slice(0, split),
    allowPositionals: true,
    options: {
      effect: { type: 'string', short: 'e', default: 'plasma' },
      help: { type: 'boolean', short: 'h' },
    },
  });

  if (values.help) {
    console.log(USAGE);
    return;
  }

  const shader = EFFECTS.get(values.effect);
  if (!shader) throw new Error(`Unknown effect "${values.effect}"`);

  const demo = positionals.length === 1 && positionals[0] === 'demo' && split === -1;
  const [file, ...args] = command;
  if (!demo && (positionals.length > 0 || !file)) throw new Error('Expected "demo" or "-- <command>"');

  // Drawn on stderr so redirected stdout stays clean.
  const renderer = new Renderer({ stream: process.stderr });
  if (demo) {
    // Progress sweeps 0 → 1 → 0 every 16 seconds.
    animate(renderer, shader, (ms) => 1 - Math.abs(((ms / 8000) % 2) - 1));
  } else {
    run(renderer, shader, [file!, ...args]);
  }
}

try {
  main();
} catch (error) {
  console.error(`term-shader: ${(error as Error).message}\n\n${USAGE}`);
  process.exitCode = 2;
}
