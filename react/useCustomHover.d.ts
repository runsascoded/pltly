import type { CustomHoverHandlers } from './plot-props.js';
/** What `useCustomHover` reads of a trace, by default: either backend's traces have these. */
export interface HoverTrace {
    name?: string;
    legendgroup?: string;
}
export interface HoverPoint<T extends object = HoverTrace> {
    /** Trace index in the data array */
    traceIndex: number;
    /** Point index within the trace */
    pointIndex: number;
    /** x value */
    x: string | number;
    /** y value */
    y: number | null;
    /** Trace name */
    name: string;
    /** customdata value at this point, if any */
    customdata: unknown;
    /** The full trace object from data[] */
    trace: T;
}
export interface HoverGroup<T extends object = HoverTrace> {
    /** The dedup key for this group */
    key: string;
    /** The representative point chosen for this group */
    point: HoverPoint<T>;
    /** All points in this group (for advanced rendering) */
    allPoints: HoverPoint<T>[];
}
export interface CustomHoverState<T extends object = HoverTrace> {
    /** Currently hovered groups (deduplicated), sorted by trace order */
    groups: HoverGroup<T>[];
    /** The x value being hovered */
    x: string | number | null;
    /** Pixel position for tooltip placement */
    position: {
        x: number;
        y: number;
    } | null;
    /** Whether hover is active */
    isActive: boolean;
}
export interface UseCustomHoverOptions<T extends object = HoverTrace> {
    /** The plot's `data` (to resolve trace metadata), either backend's */
    data: readonly T[];
    /** Function to extract the dedup key from a trace. Default: trace.legendgroup ?? trace.name */
    groupKey?: (trace: T, traceIndex: number) => string;
    /** Within a group, which point to pick as representative. Default: first non-null y */
    pickRepresentative?: (points: HoverPoint<T>[]) => HoverPoint<T>;
    /** Debounce ms for unhover. Default: 50 */
    unhoverDelay?: number;
    /** Touch interaction mode. Default: 'tap-toggle'.
     *  - 'tap-toggle': tap shows tooltip, tap same x dismisses, tap different x moves
     *  - false: no touch handling (hover-only, desktop behavior) */
    touch?: 'tap-toggle' | false;
    /** Normalize x values for toggle comparison (e.g. Math.round for jittered data).
     *  When set, tapping two points that round to the same value will toggle off. */
    normalizeX?: (x: string | number) => string | number;
}
export interface UseCustomHoverReturn<T extends object = HoverTrace> extends CustomHoverState<T>, CustomHoverHandlers {
}
/**
 * Custom hover hook that groups and deduplicates Plotly hover events.
 * On touch devices, switches to tap-to-toggle mode automatically.
 *
 * Returns hover state + event handlers. Wire the handlers to Plotly events
 * either manually or via `<Plot customHover={...}>`.
 */
export declare function useCustomHover<T extends object = HoverTrace>(options: UseCustomHoverOptions<T>): UseCustomHoverReturn<T>;
