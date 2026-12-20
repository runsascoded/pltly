/**
 * Bar positioning: grouping, stacking, widths/offsets, and the extremes bars contribute to autorange.
 *
 * Source (tripwire rule): plotly `src/traces/bar/cross_trace_calc.ts` (`setGroupPositions`,
 * `initBase`, `setGroupPositionsIn{Overlay,Group,StackOrRelative}Mode`, `setOffsetAndWidth`,
 * `applyAttributes`, `setBarCenterAndWidth`, `updatePositionAxis`, `setBaseAndTop`, `stackBars`,
 * `unhideBarsWithinTrace`, `collectExtents`' p0/p1/s0/s1), `src/traces/bar/sieve.ts` (near-verbatim),
 * `src/lib/search.ts#distinctVals`, `src/plots/cartesian/axes.ts#minDtick`. Semantics follow the
 * `runsascoded/plotly.js` fork (3.3.1), which differs from stock 2.35.3 in one place noted inline.
 *
 * Not covered (callers reject these attributes): `base`, `offsetgroup`/`alignmentgroup`,
 * category position axes, histogram/funnel/waterfall/barpolar, `cornerradius`.
 */
import { type AxisKind, type Extremes } from './autorange.js';
export type BarMode = 'group' | 'stack' | 'overlay' | 'relative';
export interface BarInput {
    orientation: 'v' | 'h';
    /** Position-axis values (linear space; ms for dates); `undefined` = missing. */
    pos: (number | undefined)[];
    /** Size-axis values; `undefined` = missing. */
    size: (number | undefined)[];
    /** Data-unit bar width (plotly `trace.width`). */
    width?: number | number[];
    /** Data-unit offset of the bar's start from its position (plotly `trace.offset`). */
    offset?: number | number[];
}
export interface BarLayoutOpts {
    mode: BarMode;
    gap: number;
    groupgap: number;
    /** `barnorm`: the bars at each position add up to this. */
    total?: 1 | 100;
}
/** One bar after cross-trace calc (plotly calcdata item after `collectExtents`). */
export interface BarDatum {
    /** Index into the trace's data arrays. */
    i: number;
    /** Position (plotly `p`); `undefined` if missing. */
    p: number | undefined;
    /** Size (plotly `s`); `undefined` if missing. */
    s: number | undefined;
    /** Position-axis span `[p0, p1]` and size-axis span `[s0, s1]`, data units. */
    p0: number;
    p1: number;
    s0: number;
    s1: number;
    /** Bar width (plotly `w`) and base (`b`), data units. */
    w: number;
    b: number;
    /** Bar center along the position axis (plotly `di[posLetter]` after `setBarCenterAndWidth`). */
    center: number;
    /** Nothing is stacked beyond this bar (plotly `_outmost`; always, unless stacking). */
    outmost: boolean;
}
export interface BarTraceResult {
    bars: BarDatum[];
    posExtremes: Extremes;
    sizeExtremes: Extremes;
    /** plotly `t.bardelta` (min distinct position spacing) and `t.bargroupwidth`, used by hover. */
    bardelta: number;
    bargroupwidth: number;
}
/**
 * Per-axis forced-min-dtick state (plotly `ax._minDtick` / `ax._forceTick0`): `undefined` = nothing
 * yet, `0` = cancelled (e.g. by any scatter trace on the axis, `scatter/calc.ts#calcAxisExpansion`).
 */
export interface TickForcing {
    minDtick?: number;
    forceTick0?: number;
}
/** plotly: axes.ts#minDtick (verbatim logic). */
export declare function minDtick(ax: TickForcing, newDiff: number, newFirst: number, allow: boolean): void;
/**
 * Cross-trace bar calc for the (visible) bar traces of one orientation on one pair of axes.
 * plotly: cross_trace_calc.ts#setGroupPositions (no `base`, so `initBase` sets `b = 0` everywhere).
 *
 * `posForcing` is the position axis's forced-min-dtick state, updated in place.
 */
export declare function barCrossTraceCalc(inputs: BarInput[], opts: BarLayoutOpts, posKind: AxisKind, sizeKind: AxisKind, posForcing: TickForcing): BarTraceResult[];
