import { type RefObject } from 'react';
import type { Layout } from 'plotly.js';
/**
 * Keeps plotly's figure the size of its container. By itself, plotly measures that on the first draw and
 * on window resizes only: `Plotly.react` keeps the old size when the container changes otherwise (a new
 * `style.height`, a sidebar opening).
 *
 * Call `remeasure` right before `Plotly.react`. `resizes` changes when the container has been resized
 * without a render, which calls for another one.
 */
export declare function usePlotlyAutosize(ref: RefObject<HTMLElement | null>, layout: Partial<Layout>, mounted: boolean): {
    remeasure: () => void;
    resizes: number;
};
