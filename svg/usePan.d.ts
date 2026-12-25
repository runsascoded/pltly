/**
 * `<SvgPlot>`'s drags on the plot area (`dragAxes` names the axes they move): `dragmode: 'pan'` pans, previewing each
 * move; `'zoom'` (plotly's default) draws plotly's zoom box and zooms to it (`zoomBox`). `onRelayout` gets plotly's
 * update at the end. As with a truthy plotly `uirevision`, an axis's panned or zoomed range stays until its
 * `uirevision` (default `layout.uirevision`), `range` or `autorange` changes (`panKeys`). A double-click is plotly's
 * default `'reset+autosize'`: after a pan or zoom, back to the layout's ranges (`'xaxis.range': [a, b]`, or
 * `'xaxis.autorange': true` for an axis the layout doesn't give one); else autorange (`'xaxis.autorange': true`).
 * With a controlled x range (`x`), x isn't kept: the drag asks for its range (`x.onChange`) and the axis shows
 * `x.range`, which has no range of its own to reset to (a double-click asks for `null`).
 */
import { type RefObject } from 'react';
import { type DoubleClick, type ZoomBox } from './pan.js';
import type { Layout } from './schema.js';
import { type Scene } from './scene.js';
import { type XRange, type XRangeInput } from '../core/x-range.js';
export type RelayoutUpdate = Record<string, unknown>;
/** A controlled x range: the range `layout`'s x axis shows (`null`: autorange), and what to call with the range a
 *  drag or double-click asks for, when it isn't `range`. */
export interface XControl {
    range: XRangeInput | null;
    onChange?: (range: XRange | null) => void;
}
/** A zoom drag under way: its box, and where it began (px in `area`, the plot area it's in: stacked panels each have
 *  their own). */
export interface ZoomDrag {
    box: ZoomBox;
    start: [number, number];
    area: {
        x: number;
        y: number;
        width: number;
        height: number;
    };
}
/** The layout to draw (`layout`, with any pan's or zoom's ranges), whether a drag is under way, and a zoom drag's
 *  box. `sceneRef` holds the last scene drawn: drags start from its ranges and plot area. Touch drags pan or zoom
 *  only with `touchDrag`; otherwise a swipe over the plot scrolls the page. */
export declare function usePan(ref: RefObject<HTMLDivElement | null>, layout: Layout, sceneRef: RefObject<Scene | null>, onRelayout?: (update: RelayoutUpdate) => void, doubleClick?: DoubleClick, touchDrag?: boolean, x?: XControl): {
    layout: Layout;
    dragging: boolean;
    zoom: ZoomDrag | null;
};
