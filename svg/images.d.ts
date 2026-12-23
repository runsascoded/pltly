/**
 * `layout.images`: pictures (logos, icons) placed on the axes or in paper coordinates.
 *
 * Source (tripwire rule): plotly `src/components/images/` — `defaults.ts`, `draw.ts` (layer choice,
 * `applyAttributes`: size, anchor offsets, `preserveAspectRatio`, clip).
 *
 * Not covered (callers reject them): `* domain` refs, log axes. A non-`data:` `source` is linked as
 * is (plotly loads it and inlines it as a PNG data URL, for export).
 */
import type { PlotSize } from './margins.js';
import { type ClipAxes, type PositionRef, type ToCalc } from './shapes.js';
import type { AxisId, ImageLayout } from './schema.js';
export interface ResolvedImage {
    /** Index in `layout.images`. */
    i: number;
    source: string;
    layer: 'above' | 'below';
    /** `v`: in calc units (dates in ms, categories by index), or a plot-area fraction for `'paper'`. */
    x: {
        ref: PositionRef;
        v: number;
        size: number;
    };
    y: {
        ref: PositionRef;
        v: number;
        size: number;
    };
    xanchor: 'left' | 'center' | 'right';
    yanchor: 'top' | 'middle' | 'bottom';
    sizing: 'contain' | 'fill' | 'stretch';
    opacity: number;
}
export interface ImageScene {
    i: number;
    href: string;
    x: number;
    y: number;
    width: number;
    height: number;
    preserveAspectRatio: string;
    opacity: number;
    /** The axes it's clipped to: both, one, or `null`. */
    clip: ClipAxes | null;
}
/** Images by where they're drawn: `below` on paper (under the `below` shapes), `below` on both axes (over
 *  them, still under the gridlines), and `above` (over the traces and axes, under the `above` shapes). */
export interface ImageLayers {
    belowPaper: ImageScene[];
    belowAxes: ImageScene[];
    above: ImageScene[];
}
export declare function resolveImages(images: readonly ImageLayout[], toCalc: Record<AxisId, ToCalc>): ResolvedImage[];
/** Absolute pixel position on an axis (`Mapped.abs` in `scene.ts`). */
type ToPx = (v: number) => number;
export declare function layoutImages(images: readonly ResolvedImage[], abs: Record<AxisId, ToPx>, gs: PlotSize): ImageLayers;
export {};
