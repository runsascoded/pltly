/** Value labels for bars side by side, by `LabelCoverage`: none, each x's highest (with its series' name), or all. */
import { fmtNum } from '../core/fmt.js';
import { LABEL_FONT, labelPx, TEXTPAD } from './label-fit.js';
const { ceil, max } = Math;
/** A line's px, per px of font (plotly's line spacing). */
const LINE_SPACING = 1.3;
/**
 * Bars' value labels, for bars side by side (`barmode: 'group'`), by coverage:
 * - `none`: no text. The traces still say where labels would go (as `highs`'), for any an app adds, e.g. the hovered
 *   series'.
 * - `highs`: over each x's highest bar (ties: the later series'), its value and series' name, across its bar and
 *   wider than it. One label per x, so it works at any density.
 * - `all`: every bar's value (not zeros), turned to read bottom to top over its bar, with a halo (`shadow`). Where
 *   labels overlap, the earlier series' give way (or shrink first, with `minSize`), on the SVG backend.
 */
export function barLabels(series, coverage, { format = fmtNum, highText = (text, name) => `${text}<br>${name}`, highSize = LABEL_FONT, allSize = 9, minSize, shadow = coverage === 'all' ? 'auto' : undefined, } = {}) {
    const place = (textangle, size) => ({ textposition: 'outside', textangle, constraintext: 'none', cliponaxis: false, textfont: { size, ...shadow && shadow !== 'none' && { shadow } } });
    const layer = { bartextlayer: 'above' };
    if (coverage === 'none')
        return { traces: series.map(() => place(0, highSize)), layout: layer, room: 0 };
    if (coverage === 'highs') {
        const n = max(0, ...series.map(s => s.values.length));
        // each x's highest series (ties: the later); `-1` where none is above 0
        const highest = Array.from({ length: n }, (_, i) => series.reduce((best, s, k) => {
            const v = s.values[i] ?? 0;
            return v > 0 && (best < 0 || v >= (series[best].values[i] ?? 0)) ? k : best;
        }, -1));
        const texts = series.map(({ name, values }, k) => highest.map((h, i) => h === k ? highText(format(values[i]), name) : ''));
        const lines = max(0, ...texts.flat().filter(Boolean).map(t => t.split(/<br\s*\/?>/i).length));
        return {
            traces: texts.map(text => ({ ...place(0, highSize), text })),
            layout: layer,
            room: lines ? ceil(lines * LINE_SPACING * highSize + TEXTPAD) : 0,
        };
    }
    const texts = series.map(({ values }) => values.map(v => v ? format(v) : ''));
    const widest = max(0, ...texts.flat().map(labelPx));
    return {
        traces: texts.map(text => ({ ...place(-90, allSize), text })),
        layout: { ...layer, annotationoverlap: 'hide', bartextpriority: 0, ...minSize !== undefined && { bartextminsize: minSize } },
        room: widest ? ceil(widest * allSize / LABEL_FONT + TEXTPAD) : 0,
    };
}
