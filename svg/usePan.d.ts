/**
 * `<SvgPlot>`'s `dragmode: 'pan'`: dragging the plot area pans the axes `panAxes` names, previewing each move, and
 * `onRelayout` gets plotly's update at the end. As with a truthy plotly `uirevision`, an axis's panned range stays
 * until its `uirevision` (default `layout.uirevision`), `range` or `autorange` changes (`panKeys`). A double-click is plotly's default
 * `'reset+autosize'`: after a pan, back to the layout's ranges (`'xaxis.range': [a, b]`, or `'xaxis.autorange': true`
 * for an axis the layout doesn't give one); else autorange (`'xaxis.autorange': true`).
 */
import { type RefObject } from 'react';
import { type DoubleClick } from './pan.js';
import type { Layout } from './schema.js';
import { type Scene } from './scene.js';
export type RelayoutUpdate = Record<string, unknown>;
/** The layout to draw (`layout`, with any pan's ranges), and whether a drag is under way. `sceneRef` holds the
 *  last scene drawn: drags start from its ranges and plot area. */
export declare function usePan(ref: RefObject<HTMLDivElement | null>, layout: Layout, sceneRef: RefObject<Scene | null>, onRelayout?: (update: RelayoutUpdate) => void, doubleClick?: DoubleClick): {
    layout: Layout;
    dragging: boolean;
};
