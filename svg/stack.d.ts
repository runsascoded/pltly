/**
 * Stacked scatters (`stackgroup`), vertical only: plotly scatter/stack_defaults.ts (per-group options),
 * scatter/calc.ts (each trace's points: sorted by x, gaps), cross_trace_calc.ts (every trace in the group gets every
 * x, then the running sums, `groupnorm`).
 */
export type GroupNorm = '' | 'fraction' | 'percent';
export type StackGaps = 'infer zero' | 'interpolate';
export interface StackOpts {
    groupnorm: GroupNorm;
    stackgaps: StackGaps;
}
/** One trace's stacked points, in x order. */
export interface Stacked {
    x: number[];
    /** The stack's top at this trace (normalized with `groupnorm`). */
    y: number[];
    /** The trace's own value (plotly `di.sNorm || di.s`): hover's `y`. */
    s: number[];
    /** The point's index in the trace's data; `null` for a point added at another trace's x. */
    i: (number | null)[];
    /** Not a point of this trace's (a missing `y`, or another trace's x): no marker or label (plotly `gapFilter`). */
    gap: boolean[];
}
/** plotly stack_defaults.ts: each option from the first trace that sets it, else the first trace's default. */
export declare function stackOpts(traces: readonly {
    groupnorm?: GroupNorm;
    stackgaps?: StackGaps;
}[]): StackOpts;
/** The stacked points of a group's traces (those shown, in data order), each given as its calc x / y. */
export declare function stackTraces(traces: readonly {
    x: readonly (number | undefined)[];
    y: readonly (number | undefined)[];
}[], { groupnorm, stackgaps }: StackOpts): Stacked[];
