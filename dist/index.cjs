"use strict";
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// src/index.ts
var index_exports = {};
__export(index_exports, {
  Renderer: () => Renderer,
  ansi: () => ansi
});
module.exports = __toCommonJS(index_exports);

// src/ansi.ts
var ansi = {
  hideCursor: "\x1B[?25l",
  showCursor: "\x1B[?25h",
  reset: "\x1B[0m",
  clearDown: "\x1B[J",
  // Synchronized output: unsupported terminals ignore these.
  syncStart: "\x1B[?2026h",
  syncEnd: "\x1B[?2026l",
  // CSI 0 A still moves one row, so zero must emit nothing.
  up: (rows) => rows > 0 ? `\x1B[${rows}A` : "",
  rgb: (r, g, b) => `\x1B[38;2;${r};${g};${b}m`
};
var TOKEN = /\x1b\[[0-?]*[ -/]*[@-~]|[^]/gu;
function clipLine(line, max) {
  let text = "";
  let width = 0;
  for (const token of line.match(TOKEN) ?? []) {
    if (!token.startsWith("\x1B[")) {
      if (width >= max) break;
      width++;
    }
    text += token;
  }
  return { text, width };
}

// src/cleanup.ts
var SIGNALS = ["SIGINT", "SIGTERM"];
var active = /* @__PURE__ */ new Set();
function restoreAll() {
  for (const restore of [...active]) restore();
}
function onSignal(signal) {
  const hostHandlesIt = process.listenerCount(signal) > 1;
  restoreAll();
  if (!hostHandlesIt) process.kill(process.pid, signal);
}
function registerCleanup(restore) {
  if (active.size === 0) {
    process.on("exit", restoreAll);
    for (const s of SIGNALS) process.prependListener(s, onSignal);
  }
  active.add(restore);
  return () => {
    if (!active.delete(restore) || active.size > 0) return;
    process.off("exit", restoreAll);
    for (const s of SIGNALS) process.off(s, onSignal);
  };
}

// src/renderer.ts
var ALT_ENTER = "\x1B[?1049h";
var ALT_LEAVE = "\x1B[?1049l";
var HOME = "\x1B[H";
var CLEAR = "\x1B[2J";
var Renderer = class {
  stream;
  interval;
  label;
  clearOnStop;
  width;
  height;
  reservedRows;
  center;
  fullScreen;
  timer;
  unregister;
  boxWidth = 0;
  boxHeight = 0;
  lastOutput = "";
  blocked = false;
  resized = false;
  constructor(options = {}) {
    const fps = options.fps ?? 60;
    if (!Number.isFinite(fps) || fps <= 0) throw new RangeError("fps must be > 0");
    this.interval = 1e3 / fps;
    this.stream = options.stream ?? process.stdout;
    this.label = options.label ?? "Loading...";
    this.clearOnStop = options.clearOnStop ?? true;
    for (const d of [options.width, options.height]) {
      if (typeof d === "number" && !(Number.isInteger(d) && d > 0)) {
        throw new RangeError("width and height must be positive integers");
      }
    }
    const reserved = options.reservedRows ?? 1;
    if (!Number.isInteger(reserved) || reserved < 0) {
      throw new RangeError("reservedRows must be a non-negative integer");
    }
    this.width = options.width ?? "auto";
    this.height = options.height;
    this.reservedRows = reserved;
    this.center = options.center ?? false;
    this.fullScreen = this.height === "auto" || this.height === "full";
  }
  start(frameFn) {
    if (this.unregister) return;
    if (!this.stream.isTTY || process.env["TERM"] === "dumb") {
      this.stream.write(`${this.label}
`);
      this.unregister = () => {
      };
      return;
    }
    this.boxWidth = this.boxHeight = 0;
    this.lastOutput = "";
    this.blocked = this.resized = false;
    this.unregister = registerCleanup(this.stop);
    this.stream.on("resize", this.onResize);
    this.stream.write((this.fullScreen ? ALT_ENTER + CLEAR : "") + ansi.hideCursor);
    const startedAt = performance.now();
    let frame = 0;
    const tick = () => {
      if (this.blocked) return;
      this.draw(frameFn(performance.now() - startedAt, frame++, this.size()));
    };
    tick();
    if (this.isRunning) this.timer = setInterval(tick, this.interval);
  }
  get isRunning() {
    return this.unregister !== void 0;
  }
  /** Safe to call more than once. */
  stop = () => {
    if (!this.unregister) return;
    this.unregister();
    this.unregister = void 0;
    if (!this.stream.isTTY || process.env["TERM"] === "dumb") return;
    clearInterval(this.timer);
    this.timer = void 0;
    this.stream.off("resize", this.onResize);
    let out = ansi.reset;
    if (this.fullScreen) {
      out += ALT_LEAVE;
      if (!this.clearOnStop && this.lastOutput) out += this.lastOutput + "\r\n";
    } else if (this.boxHeight > 0) {
      out += this.clearOnStop ? this.toOrigin() + ansi.clearDown : "\r\n";
    }
    this.stream.write(out + ansi.showCursor);
  };
  onResize = () => {
    this.resized = true;
  };
  /** Read on every frame, so resizes apply automatically. */
  size() {
    const columns = this.stream.columns || 80;
    const rows = this.stream.rows || 24;
    const maxRows = Math.max(1, rows - (this.fullScreen ? this.reservedRows : 1));
    return {
      width: typeof this.width === "number" ? Math.min(this.width, columns) : columns,
      height: typeof this.height === "number" ? Math.min(this.height, maxRows) : maxRows
    };
  }
  /** Moves from the end of the last drawn line to the top-left of the box. */
  toOrigin() {
    return "\r" + ansi.up(this.boxHeight - 1);
  }
  draw(lines) {
    if (this.blocked || !this.unregister) return;
    let prefix = "";
    if (this.resized) {
      prefix = this.fullScreen ? CLEAR : this.toOrigin() + ansi.clearDown;
      this.boxWidth = this.boxHeight = 0;
      this.lastOutput = "";
      this.resized = false;
    }
    const size = this.size();
    const clipped = lines.slice(0, size.height).map((l) => clipLine(l, size.width));
    const width = clipped.reduce((w, l) => Math.max(w, l.width), this.boxWidth);
    const height = Math.max(clipped.length, this.boxHeight);
    if (height === 0) return;
    const columns = this.stream.columns || 80;
    const margin = this.center ? " ".repeat(Math.max(0, Math.floor((columns - width) / 2))) : "";
    const body = Array.from({ length: height }, (_, i) => {
      const line = clipped[i] ?? { text: "", width: 0 };
      return margin + line.text + ansi.reset + " ".repeat(width - line.width);
    }).join("\r\n");
    if (!prefix && body === this.lastOutput) return;
    let origin = "";
    if (this.fullScreen) origin = HOME;
    else if (!prefix && this.boxHeight > 0) origin = this.toOrigin();
    this.boxWidth = width;
    this.boxHeight = height;
    this.lastOutput = body;
    if (!this.stream.write(ansi.syncStart + prefix + origin + body + ansi.syncEnd)) {
      this.blocked = true;
      this.stream.once("drain", () => {
        this.blocked = false;
      });
    }
  }
};
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  Renderer,
  ansi
});
