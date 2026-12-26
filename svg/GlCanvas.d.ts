import type { ScatterMark } from './scene.js';
/** A trace's canvas marks, and the rect its subplot clips them to. */
export interface GlTrace {
    mark: ScatterMark;
    clip: {
        x: number;
        y: number;
        width: number;
        height: number;
    };
}
/** `<GlCanvas>` redraws when `traces` changes (not when its `<SceneSvg>` re-renders for another reason). */
export declare function GlCanvas({ traces, width, height }: {
    traces: GlTrace[];
    width: number;
    height: number;
}): import("react/jsx-runtime").JSX.Element;
/** Draws `traces` (in order: each one's line, then its markers) on `ctx`, in CSS px; `dpr`: the sprites' scale. */
export declare function drawGl(ctx: CanvasRenderingContext2D, traces: GlTrace[], dpr: number): void;
