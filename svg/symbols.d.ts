/** plotly drawing/symbol_defs.ts: the marker symbols drawn here. */
export type MarkerSymbol = 'circle' | 'line-ns' | 'line-ew';
export declare const MARKER_SYMBOLS: readonly MarkerSymbol[];
/** The symbol's path around (0, 0) for radius `r` (plotly's, rounded as d3's `round(v, 2)`); `null` for a circle,
 *  drawn as a `<circle>`. The line symbols take only `marker.line`'s stroke (their fill covers nothing). */
export declare function symbolPath(symbol: MarkerSymbol, r: number): string | null;
