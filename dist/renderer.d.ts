/** A cell count, or the live terminal size. 'auto' and 'full' are synonyms. */
export type Dimension = number | 'auto' | 'full';
export interface Size {
    width: number;
    height: number;
}
/** Returns one frame as lines. Lines may contain ANSI color codes. */
export type FrameFn = (elapsedMs: number, frame: number, size: Size) => readonly string[];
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
export declare class Renderer {
    private readonly stream;
    private readonly interval;
    private readonly label;
    private readonly clearOnStop;
    private readonly width;
    private readonly height;
    private readonly reservedRows;
    private readonly center;
    private readonly fullScreen;
    private timer;
    private unregister;
    private boxWidth;
    private boxHeight;
    private lastOutput;
    private blocked;
    private resized;
    constructor(options?: RendererOptions);
    start(frameFn: FrameFn): void;
    get isRunning(): boolean;
    /** Safe to call more than once. */
    readonly stop: () => void;
    private readonly onResize;
    /** Read on every frame, so resizes apply automatically. */
    private size;
    /** Moves from the end of the last drawn line to the top-left of the box. */
    private toOrigin;
    private draw;
}
