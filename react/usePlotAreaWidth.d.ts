import { type RefObject } from 'react';
/**
 * The px width of the plot area (between the axes) of the `<Plot>` inside `target` (a ref, or the element), updated
 * when it re-renders or resizes. For layouts that adapt to it, e.g. `fitTicks` and `legendBelow`: those change the
 * plot's height, not its width, so this settles in one pass. `initial`: the width to assume before the plot first
 * draws (default: the window's, less typical margins). A ref's element may mount after this hook does (a plot shown
 * once its data loads): it's looked up again after each render.
 */
export declare function usePlotAreaWidth(target: RefObject<HTMLElement | null> | HTMLElement | null, initial?: number | (() => number)): number;
