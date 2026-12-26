export const ansi = {
  hideCursor: '\x1b[?25l',
  showCursor: '\x1b[?25h',
  reset: '\x1b[0m',
  clearDown: '\x1b[J',
  // Synchronized output: unsupported terminals ignore these.
  syncStart: '\x1b[?2026h',
  syncEnd: '\x1b[?2026l',
  // CSI 0 A still moves one row, so zero must emit nothing.
  up: (rows: number): string => (rows > 0 ? `\x1b[${rows}A` : ''),
  rgb: (r: number, g: number, b: number): string => `\x1b[38;2;${r};${g};${b}m`,
} as const;

const TOKEN = /\x1b\[[0-?]*[ -/]*[@-~]|[^]/gu;

/**
 * Clips a line to `max` columns, keeping escape sequences intact.
 * Assumes each code point is one column wide (no CJK, emoji or combining marks).
 */
export function clipLine(line: string, max: number): { text: string; width: number } {
  let text = '';
  let width = 0;
  for (const token of line.match(TOKEN) ?? []) {
    if (!token.startsWith('\x1b[')) {
      if (width >= max) break;
      width++;
    }
    text += token;
  }
  return { text, width };
}
