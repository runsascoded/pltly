import type { ColorScale } from './colorscale.js';
import type { MeasureText } from './legend.js';
import type { MarginPush, PlotSize } from './margins.js';
import type { ColorBar } from './schema.js';
import type { Segment, Stroke, TickLabel } from './scene.js';
/** A trace's colorbar, before layout. */
export interface ColorbarInput {
    trace: number;
    /** The trace's scale (reversed, with `reversescale`). */
    scale: ColorScale;
    /** Its color range (`zmin`, `zmax`). */
    zrange: [number, number];
    opts: ColorBar;
}
type Font = {
    family: string;
    size: number;
    color: string;
};
export interface ColorbarScene {
    trace: number;
    /** plotly `rect.cbbg`. */
    bg: {
        x: number;
        y: number;
        width: number;
        height: number;
        fill: string;
        stroke: string;
        strokeWidth: number;
    };
    /** plotly `rect.cbfill`: a gradient through the scale, from the bottom (`offset` 0) up. */
    fill: {
        x: number;
        y: number;
        width: number;
        height: number;
        stops: {
            offset: number;
            color: string;
            opacity: number;
        }[];
    };
    /** plotly `rect.cboutline`. */
    outline: {
        x: number;
        y: number;
        width: number;
        height: number;
        stroke: string;
        strokeWidth: number;
    };
    tickMarks: ({
        segments: Segment[];
    } & Stroke) | null;
    /** Tick labels (none with `showticklabels: false`, or hidden past the figure). */
    labels: TickLabel[];
    font: Font;
    title: {
        x: number;
        y: number;
        lines: string[];
        font: Font;
    } | null;
}
/**
 * plotly: colorbar/defaults.ts + draw.ts#drawColorBar (vertical, `xref` / `yref` `'paper'`; titles `'top'` or
 * `'bottom'`). `gs`: the plot area it's drawn against; `base`: the requested one (plotly sizes a `'fraction'`
 * thickness's default from it).
 */
export declare function layoutColorbar(cb: ColorbarInput, gs: PlotSize, { base, paper, font, measure }: {
    base: {
        w: number;
        h: number;
    };
    paper: {
        width: number;
        height: number;
    };
    font: Font;
    measure: MeasureText;
}): {
    scene: ColorbarScene;
    push: MarginPush;
};
export {};
