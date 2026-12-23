export const MARKER_SYMBOLS = ['circle', 'line-ns', 'line-ew'];
/** The symbol's path around (0, 0) for radius `r` (plotly's, rounded as d3's `round(v, 2)`); `null` for a circle,
 *  drawn as a `<circle>`. The line symbols take only `marker.line`'s stroke (their fill covers nothing). */
export function symbolPath(symbol, r) {
    if (symbol === 'circle')
        return null;
    const rc = Math.round(r * 1.4 * 100) / 100;
    return symbol === 'line-ns' ? `M0,${rc}V-${rc}` : `M${rc},0H-${rc}`;
}
