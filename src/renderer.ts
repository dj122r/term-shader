import { ansi, clipLine } from './ansi.js';
import { registerCleanup } from './cleanup.js';

/** A cell count, or the live terminal size. 'auto' and 'full' are synonyms. */
export type Dimension = number | 'auto' | 'full';

export interface Size {
  width: number;
  height: number;
}

/** Returns one frame as lines. Lines may contain ANSI color codes. */
export type FrameFn = (elapsedMs: number, frame: number, size: Size) => readonly string[];

// Alternate screen, cursor home, erase screen.
const ALT_ENTER = '\x1b[?1049h';
const ALT_LEAVE = '\x1b[?1049l';
const HOME = '\x1b[H';
const CLEAR = '\x1b[2J';

export interface RendererOptions {
  /** Columns. Default: terminal width. */
  width?: Dimension;
  /** Rows. 'auto'/'full' renders full screen on the alternate buffer. Default: inline. */
  height?: Dimension;
  /** Rows left free at the bottom in full-screen mode. Default 1. */
  reservedRows?: number;
  /** Center horizontally. Default false. */
  center?: boolean;
  /** Frames per second. Default 60. */
  fps?: number;
  /** Output stream. Default process.stdout. */
  stream?: NodeJS.WriteStream;
  /** Printed once when the stream is not a TTY. Default "Loading...". */
  label?: string;
  /** Erase the animation on stop. Default true. */
  clearOnStop?: boolean;
}

export class Renderer {
  private readonly stream: NodeJS.WriteStream;
  private readonly interval: number;
  private readonly label: string;
  private readonly clearOnStop: boolean;
  private readonly width: Dimension;
  private readonly height: Dimension | undefined;
  private readonly reservedRows: number;
  private readonly center: boolean;
  private readonly fullScreen: boolean;

  private timer: NodeJS.Timeout | undefined;
  private unregister: (() => void) | undefined;
  private boxWidth = 0;
  private boxHeight = 0;
  private lastOutput = '';
  private blocked = false;
  private resized = false;

  constructor(options: RendererOptions = {}) {
    const fps = options.fps ?? 60;
    if (!Number.isFinite(fps) || fps <= 0) throw new RangeError('fps must be > 0');
    this.interval = 1000 / fps;
    this.stream = options.stream ?? process.stdout;
    this.label = options.label ?? 'Loading...';
    this.clearOnStop = options.clearOnStop ?? true;

    for (const d of [options.width, options.height]) {
      if (typeof d === 'number' && !(Number.isInteger(d) && d > 0)) {
        throw new RangeError('width and height must be positive integers');
      }
    }
    const reserved = options.reservedRows ?? 1;
    if (!Number.isInteger(reserved) || reserved < 0) {
      throw new RangeError('reservedRows must be a non-negative integer');
    }
    this.width = options.width ?? 'auto';
    this.height = options.height;
    this.reservedRows = reserved;
    this.center = options.center ?? false;
    this.fullScreen = this.height === 'auto' || this.height === 'full';
  }

  start(frameFn: FrameFn): void {
    if (this.unregister) return;

    if (!this.stream.isTTY || process.env['TERM'] === 'dumb') {
      this.stream.write(`${this.label}\n`);
      // Marks the renderer as started so the label is not repeated.
      this.unregister = () => {};
      return;
    }

    this.boxWidth = this.boxHeight = 0;
    this.lastOutput = '';
    this.blocked = this.resized = false;
    this.unregister = registerCleanup(this.stop);
    this.stream.on('resize', this.onResize);
    this.stream.write((this.fullScreen ? ALT_ENTER + CLEAR : '') + ansi.hideCursor);

    const startedAt = performance.now();
    let frame = 0;
    const tick = (): void => {
      // Skip the shader work too while the terminal is behind.
      if (this.blocked) return;
      this.draw(frameFn(performance.now() - startedAt, frame++, this.size()));
    };
    tick();
    // A frame callback may call stop() during the first tick.
    if (this.isRunning) this.timer = setInterval(tick, this.interval);
  }

  get isRunning(): boolean {
    return this.unregister !== undefined;
  }

  /** Safe to call more than once. */
  readonly stop = (): void => {
    if (!this.unregister) return;
    this.unregister();
    this.unregister = undefined;
    if (!this.stream.isTTY || process.env['TERM'] === 'dumb') return;

    clearInterval(this.timer);
    this.timer = undefined;
    this.stream.off('resize', this.onResize);

    let out: string = ansi.reset;
    if (this.fullScreen) {
      // Leaving restores the previous screen; reprint the last frame if it should stay.
      out += ALT_LEAVE;
      if (!this.clearOnStop && this.lastOutput) out += this.lastOutput + '\r\n';
    } else if (this.boxHeight > 0) {
      out += this.clearOnStop ? this.toOrigin() + ansi.clearDown : '\r\n';
    }
    this.stream.write(out + ansi.showCursor);
  };

  private readonly onResize = (): void => {
    this.resized = true;
  };

  /** Read on every frame, so resizes apply automatically. */
  private size(): Size {
    const columns = this.stream.columns || 80;
    const rows = this.stream.rows || 24;
    const maxRows = Math.max(1, rows - (this.fullScreen ? this.reservedRows : 1));
    return {
      width: typeof this.width === 'number' ? Math.min(this.width, columns) : columns,
      height: typeof this.height === 'number' ? Math.min(this.height, maxRows) : maxRows,
    };
  }

  /** Moves from the end of the last drawn line to the top-left of the box. */
  private toOrigin(): string {
    return '\r' + ansi.up(this.boxHeight - 1);
  }

  private draw(lines: readonly string[]): void {
    // Drop frames while the terminal is behind, or after stop().
    if (this.blocked || !this.unregister) return;

    let prefix = '';
    if (this.resized) {
      prefix = this.fullScreen ? CLEAR : this.toOrigin() + ansi.clearDown;
      this.boxWidth = this.boxHeight = 0;
      this.lastOutput = '';
      this.resized = false;
    }

    // Never wrap or exceed the screen: it would scroll or drift.
    const size = this.size();
    const clipped = lines.slice(0, size.height).map((l) => clipLine(l, size.width));

    const width = clipped.reduce((w, l) => Math.max(w, l.width), this.boxWidth);
    const height = Math.max(clipped.length, this.boxHeight);
    if (height === 0) return;

    const columns = this.stream.columns || 80;
    const margin = this.center ? ' '.repeat(Math.max(0, Math.floor((columns - width) / 2))) : '';

    // Pad to the largest size seen so shrinking frames leave no residue.
    const body = Array.from({ length: height }, (_, i) => {
      const line = clipped[i] ?? { text: '', width: 0 };
      return margin + line.text + ansi.reset + ' '.repeat(width - line.width);
    }).join('\r\n');

    if (!prefix && body === this.lastOutput) return;

    // One write per frame, with no clear-then-redraw, avoids flicker.
    let origin = '';
    if (this.fullScreen) origin = HOME;
    else if (!prefix && this.boxHeight > 0) origin = this.toOrigin();
    this.boxWidth = width;
    this.boxHeight = height;
    this.lastOutput = body;

    if (!this.stream.write(ansi.syncStart + prefix + origin + body + ansi.syncEnd)) {
      this.blocked = true;
      this.stream.once('drain', () => {
        this.blocked = false;
      });
    }
  }
}
