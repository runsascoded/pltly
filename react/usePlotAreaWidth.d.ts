import { type RefObject } from 'react';
/**
 * The px width of the plot area (between the axes) of the `<Plot>` inside `ref`'s element, updated when it
 * re-renders or resizes. For layouts that adapt to it, e.g. `fitTicks` and `legendBelow`: those change the
 * plot's height, not its width, so this settles in one pass. `initial`: the width to assume before the plot
 * first draws (default: the window's, less typical margins).
 */
export declare function usePlotAreaWidth(ref: RefObject<HTMLElement | null>, initial?: number | (() => number)): number;
