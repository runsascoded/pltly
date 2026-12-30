/**
 * `<SvgPlot>`'s drags on the plot area (`dragAxes` names the axes they move): `dragmode: 'pan'` pans, previewing each
 * move; `'zoom'` (plotly's default) draws plotly's zoom box and zooms to it (`zoomBox`). `onRelayout` gets plotly's
 * update at the end. As with a truthy plotly `uirevision`, an axis's panned or zoomed range stays until its
 * `uirevision` (default `layout.uirevision`), `range` or `autorange` changes (`panKeys`). A double-click is plotly's
 * default `'reset+autosize'`: after a pan or zoom, back to the layout's ranges (`'xaxis.range': [a, b]`, or
 * `'xaxis.autorange': true` for an axis the layout doesn't give one); else autorange (`'xaxis.autorange': true`).
 * With a controlled x range (`x`), x isn't kept: the drag asks for its range (`x.onChange`) and the axis shows
 * `x.range`. A double-click asks for its home (`x.home`: the layout's own `xaxis.range`), as it goes back to an
 * uncontrolled axis's, or (`null`) autorange.
 */
import { type RefObject } from 'react';
import { type DoubleClick, type TouchClaim, type TouchMode, type ZoomBox } from './pan.js';
import { type Layout } from './schema.js';
import { type Scene } from './scene.js';
import { type XRange, type XRangeInput } from '../core/x-range.js';
export type RelayoutUpdate = Record<string, unknown>;
/** A controlled x range: the range `layout`'s x axis shows (`null`: autorange), what to call with the range a drag
 *  or double-click asks for, when it isn't `range`, and the range a double-click resets to (`homeXRange`: the
 *  layout's own, under `range`; `null`: none, so it autoranges). */
export interface XControl {
    range: XRangeInput | null;
    onChange?: (range: XRange | null) => void;
    home?: XRangeInput | null;
}
/** `usePan`'s options. */
export interface PanOptions {
    onRelayout?: (update: RelayoutUpdate) => void;
    /** plotly's `config.doubleClick` (default `'reset+autosize'`). */
    doubleClick?: DoubleClick;
    /** What touch does on the plot area (default `'scroll'`); see `TouchMode`. */
    touch?: TouchMode;
    /** plotly's `config.scrollZoom`: the wheel zooms the hovered panel's axes without `fixedrange`, about the pointer,
     *  whatever the `dragmode`. */
    scrollZoom?: boolean;
    /** A controlled x range. */
    x?: XControl;
    /** `touch: 'pan'`: which gesture a finger is, shared with the long press's scrub (`HoverLayer`) */
    claim?: {
        current: TouchClaim | null;
    };
    /** Where a mouse's drag isn't a pan or a zoom (px on the figure): a heatmap's columns, picked from a panel under it */
    skip?: (x: number, y: number) => boolean;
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
/** The layout to draw (`layout`, with any pan's, zoom's, wheel zoom's or pinch's ranges), whether a drag (or wheel
 *  zoom, or pinch) is under way, and a zoom drag's box. `sceneRef` holds the last scene drawn: drags start from its
 *  ranges and plot area. Touch follows `touch`: one finger pans or zooms only with `'drag'`; with `'scrub'`, two
 *  fingers pan and pinch x, and a double tap is a double-click; with `'pan'`, one finger dragged sideways pans x (unless a
 *  long press has made it a scrub: `claim`), two zoom it, and a double tap is a double-click. */
export declare function usePan(ref: RefObject<HTMLDivElement | null>, layout: Layout, sceneRef: RefObject<Scene | null>, { onRelayout, doubleClick, touch, scrollZoom, x, claim, skip }?: PanOptions): {
    layout: Layout;
    dragging: boolean;
    zoom: ZoomDrag | null;
};
