export interface Margins {
    l: number;
    r: number;
    t: number;
    b: number;
}
/** plotly `_fullLayout._size`. */
export interface PlotSize extends Margins {
    w: number;
    h: number;
}
/**
 * One component's margin requirement (plotly `autoMargin`'s `o`): `x`/`y` are the plot fractions
 * of its anchor, `xl`/`xr`/`yt`/`yb` (default `x`/`y`) per-edge fractions, and `l`/`r`/`t`/`b` the
 * pixels it needs past them.
 */
export interface MarginPush {
    x: number;
    y: number;
    xl?: number;
    xr?: number;
    yt?: number;
    yb?: number;
    l: number;
    r: number;
    t: number;
    b: number;
}
/** plotly: plots.ts#initMargins — the margins as requested, rounded. */
export declare function baseSize(margin: Margins, size: {
    width: number;
    height: number;
}): PlotSize;
/**
 * plotly: plots.ts#autoMargin (per push) + #doAutoMargin (all pushes). `autoexpand: false` isn't
 * handled here: callers pass no pushes (plotly records none).
 */
export declare function autoMargins(margin: Margins, size: {
    width: number;
    height: number;
}, pushList: readonly MarginPush[], reservedList?: readonly Partial<Margins>[], addedList?: readonly Partial<Margins>[]): PlotSize;
/** plotly: plots.ts#didMarginChange (1px tolerance, so rounding noise can't loop forever). */
export declare function didMarginChange(a: PlotSize, b: PlotSize): boolean;
