/** What `stackTraceorder` reads of a trace (either backend's) */
export interface StackOrderTrace {
    type?: string;
    showlegend?: boolean;
    visible?: unknown;
    legendgroup?: string;
    fill?: string;
    stackgroup?: string;
}
/** What `stackTraceorder` reads of a layout */
export interface StackOrderLayout {
    barmode?: string;
    legend?: {
        traceorder?: string;
    };
}
/**
 * A stack's legend, and its unified hover box (which takes the legend's order), top-first, as it's drawn:
 * `'reversed'`, where plotly's default would be `'grouped+reversed'` but no legendgroup has more than one legend item
 * (e.g. a `legendgroup` per stacked series, so its parts fade or hide together). plotly reverses within each group,
 * not the groups' order, so one-item groups list a stack bottom-first. `undefined` (plotly's default stands) when the
 * layout sets `legend.traceorder`, nothing stacks (bars under `barmode: 'stack'`, a `stackgroup`, a `tonext*` fill),
 * no legend item has a group, or one group has several.
 */
export declare function stackTraceorder(data: readonly StackOrderTrace[], layout?: StackOrderLayout): 'reversed' | undefined;
/** A layout with `stackTraceorder`'s order, if any, as its `legend.traceorder` */
export declare function withStackTraceorder<L extends object>(layout: L, traceorder: 'reversed' | undefined): L;
