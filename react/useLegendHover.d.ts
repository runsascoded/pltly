import type { LegendTarget } from '../interaction/legend-targets.js';
/** Where a legend item's pointer is: its swatch (left of its text), or its label. Plotly's toggle rect covers both,
 *  so it's by position. */
export declare function legendTargetAt(item: Element, clientX: number): LegendTarget;
/** A legend item's part's box (viewport px), as `legendTargetAt` splits it: the swatch's left of its text, the
 *  label's from there on */
export declare function legendPartBox(item: Element, target: LegendTarget): Pick<DOMRect, 'left' | 'right' | 'top' | 'bottom'>;
/** How `useLegendHover` hands an item's hover on: `enter` / `leave` it, by part (with `split`, else always
 *  `'label'`). Without one, hovering an item hovers its trace. */
export interface LegendHoverRoute {
    /** The items it takes (traces' and shapes'), by name; default the traces' */
    items?: string[];
    split: boolean;
    /** (`item`: its `.traces` element) */
    enter: (name: string, target: LegendTarget, item: Element) => void;
    leave: (name: string, target: LegendTarget) => void;
}
/**
 * Attach mouseover/mouseout to Plotly's `.legend .traces` DOM elements.
 * Extracts trace name from `.legendtext`. Hover state (incl. the 16ms
 * mouseout debounce) is the shared `useHoverTrace`. With a `route`, it decides
 * what an item's hover does (and, with `split`, follows the pointer from the
 * swatch to the label within an item).
 */
export declare function useLegendHover(plotRef: React.RefObject<HTMLDivElement>, traceNames: string[], route?: LegendHoverRoute): {
    hoverTrace: string | null;
    over: (name: string) => void;
    out: () => void;
    handlers: {
        onInitialized: () => void;
        onUpdate: () => void;
    };
};
