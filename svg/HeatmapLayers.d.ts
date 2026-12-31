/**
 * The `heatmap` module's drawing (`pltly/svg/modules`): a heatmap's cells (on a canvas, from a bitmap a pixel a cell;
 * or as rects), the loupe's cells, its colorbar,
 * and a colorbar highlight (`colorbar.highlight`: the bar's mark, the cells' fade). `<SvgPlot>` passes it to
 * `<SceneSvg heatmap>` when it's given the module, so apps without heatmaps don't bundle it.
 */
import { type SVGProps } from 'react';
import type { ColorbarScene } from './colorbar.js';
import type { HeatmapMark, Scene } from './scene.js';
import { type ColorbarActive, type ColorbarRenderOpts } from './useColorbarHighlight.js';
type Box = {
    x: number;
    y: number;
    width: number;
    height: number;
};
/** A colorbar highlight's fade on a heatmap: the matching range, and what the rest fade to */
type HeatmapFade = {
    range: [number, number];
    opacity: number;
};
/** A heatmap (plotly `g.hm`): on a canvas (`HeatmapCanvas`); as rects (`crispEdges`) where there's no canvas, and in
 *  a document of its own (`standalone`: `sceneToSvg`). Highlighted (`fade`), its unmatched cells faded. */
export declare const HeatmapNode: import("react").NamedExoticComponent<{
    mark: HeatmapMark;
    area: Box;
    clip?: string;
    standalone?: boolean;
    fade?: HeatmapFade;
}>;
/** The loupe's cells (`<HoverLayer loupe>`): each heatmap's around `at`, magnified `k` times, painted on a canvas of
 *  its own (`size` px across, centered on the loupe's), from the same bitmaps (a `<use>` of the marks draws the rest
 *  over them, but can't copy a canvas's pixels) */
export declare function HeatmapLoupe({ heatmaps, at, k, size }: {
    heatmaps: {
        mark: HeatmapMark;
        clip: Box;
    }[];
    at: {
        x: number;
        y: number;
    };
    k: {
        x: number;
        y: number;
    };
    size: number;
}): import("react/jsx-runtime").JSX.Element;
/** A colorbar's highlight, as drawn: its value, the range it picks, the marker's text, what the rest fade to, which
 *  side of the bar the plot is on */
type ColorbarMark = {
    z: number;
    range: [number, number];
    label: string;
    fadeOpacity: number;
    plotSide: 'left' | 'right' | 'top' | 'bottom';
    halo: string;
};
/** plotly: colorbar/draw.ts — background, the scale as a gradient (up the bar, or along a horizontal one), ticks and
 *  labels, title, outline. With a highlight (`colorbar.highlight`), the bar faded outside its range, a line across it
 *  at its value and its label on the plot's side; `props`: an interactive bar's handlers. */
export declare function ColorbarLayer({ cb, id, mark, focused, props }: {
    cb: ColorbarScene;
    id: string;
    mark?: ColorbarMark | null;
    focused?: boolean;
    props?: SVGProps<SVGGElement>;
}): import("react/jsx-runtime").JSX.Element;
/** A colorbar highlight as drawn: the heatmap's fade, and the bar's mark */
export interface ActiveHighlight {
    trace: number;
    fade: HeatmapFade;
    mark: ColorbarMark;
}
/** The highlight at `active` (a value on a trace's bar), as drawn; `null` when that bar has none */
export declare function activeHighlight(scene: Scene, active: ColorbarActive, colorbar?: Pick<ColorbarRenderOpts, 'fadeOpacity' | 'label'>): ActiveHighlight | null;
export {};
