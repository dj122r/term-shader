export declare const ansi: {
    readonly hideCursor: "\u001B[?25l";
    readonly showCursor: "\u001B[?25h";
    readonly reset: "\u001B[0m";
    readonly clearDown: "\u001B[J";
    readonly syncStart: "\u001B[?2026h";
    readonly syncEnd: "\u001B[?2026l";
    readonly up: (rows: number) => string;
    readonly rgb: (r: number, g: number, b: number) => string;
};
/**
 * Clips a line to `max` columns, keeping escape sequences intact.
 * Assumes each code point is one column wide (no CJK, emoji or combining marks).
 */
export declare function clipLine(line: string, max: number): {
    text: string;
    width: number;
};
