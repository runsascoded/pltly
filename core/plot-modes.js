/**
 * The choices a bar / line plot offers (how series are drawn, counts or %, value labels, what a
 * legend click does), with URL codecs. No DOM or plotly, so a Worker can import it.
 */
function codec(init, codes) {
    const values = new Map(Object.entries(codes).map(([v, c]) => [c, v]));
    return {
        encode: v => v === init || v === null ? undefined : codes[v],
        decode: s => (s === undefined ? undefined : values.get(s)) ?? init,
    };
}
/** The requested option if the plot offers it, else its default, `allowed[0]`. */
const resolve = (requested, allowed) => requested !== null && allowed.includes(requested) ? requested : allowed[0];
/** `l` / `s` / `g`; absent (`null`): the plot's default. */
export const modeParam = codec(null, { lines: 'l', stack: 's', group: 'g' });
/** The requested mode if the plot offers it, else its default, `allowed[0]`. */
export const resolveMode = (requested, allowed) => resolve(requested, allowed);
/** `p` for %; absent: counts. */
export const valueParam = codec('n', { n: 'n', pct: 'p' });
/** `0` / `i` / `o`; absent (`null`): the plot mode's default (`labelModes(…)[0]`). */
export const labelParam = codec(null, { off: '0', in: 'i', out: 'o' });
/**
 * The value labels a plot offers, its default first. Lines: none. Grouped bars: above each bar first.
 * Stacked bars: inside the segments first, or above as each stack's total, unless every stack is 100%.
 */
export function labelModes(mode, value, pctOf = 'total') {
    if (mode === 'lines')
        return [];
    if (mode === 'group')
        return ['out', 'in', 'off'];
    return value === 'pct' && pctOf === 'total' ? ['in', 'off'] : ['in', 'out', 'off'];
}
/** Label modes in a toggle's order. */
export const LABEL_MODES = ['off', 'in', 'out'];
/**
 * A label toggle's options: always all three, in `LABEL_MODES` order, each the plot can't draw saying why. A toggle
 * should disable those (with a tooltip from `off`) rather than drop them, so its width doesn't change with the plot's
 * mode or value. `unfit`: the modes that don't fit at this size (`seriesTraces`' `unfit`; it returns these options too,
 * as `labelOptions`).
 */
export function labelOptions(mode, value, pctOf = 'total', unfit = []) {
    const offered = labelModes(mode, value, pctOf);
    const off = (m) => m === 'off' ? undefined
        : mode === 'lines' ? 'lines'
            : !offered.includes(m) ? 'total'
                : unfit.includes(m) ? 'narrow'
                    : undefined;
    return LABEL_MODES.map(m => {
        const why = off(m);
        return why ? { mode: m, off: why } : { mode: m };
    });
}
/** The requested labels if the plot offers them, else its default; `'off'` if it offers none. */
export const resolveLabels = (requested, allowed) => allowed.length ? resolve(requested, allowed) : 'off';
/** `0` / `h` / `a`; absent (`null`): the plot's default (`labelCoverages(…)[0]`). */
export const labelCoverageParam = codec(null, { none: '0', highs: 'h', all: 'a' });
/** Label coverages in a toggle's order. */
export const LABEL_COVERAGES = ['none', 'highs', 'all'];
/** The label coverages a plot offers, its default first: grouped bars `highs`, then `all`; others only `none` (lines
 *  have no labels; stacked bars, `LabelMode`'s inside / above). */
export function labelCoverages(mode) {
    return mode === 'group' ? ['highs', 'all', 'none'] : ['none'];
}
/** A coverage toggle's options: always all three, in `LABEL_COVERAGES` order, those the plot can't draw saying why
 *  (as `labelOptions`). */
export function labelCoverageOptions(mode) {
    const offered = labelCoverages(mode);
    return LABEL_COVERAGES.map(c => offered.includes(c) ? { coverage: c } : { coverage: c, off: mode === 'lines' ? 'lines' : 'stack' });
}
/** The requested coverage if the plot offers it, else its default. */
export const resolveLabelCoverage = (requested, allowed) => resolve(requested, allowed);
/** `h` for highlight; absent: solo. */
export const legendModeParam = codec('solo', { solo: 's', highlight: 'h' });
/** Faded series' opacity under `'highlight'`. */
export const FADE_OPACITY = 0.4;
