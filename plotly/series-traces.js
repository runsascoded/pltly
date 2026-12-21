import { fmtNum, fmtPct } from '../core/fmt.js';
import { labelModes, labelOptions } from '../core/plot-modes.js';
import { insideFit, LABEL_FONT, LABEL_MIN_FONT, labelPx, placeAbove, TEXTPAD } from './label-fit.js';
const { max } = Math;
/** Px between a stack and its total. */
const LABEL_PAD_PX = 4;
/** Each value as a fraction of its base (`pctOf`). `null` stays `null`; a zero base gives 0. */
export function seriesFractions(series, pctOf) {
    const over = (v, base) => v === null ? null : base > 0 ? v / base : 0;
    if (pctOf === 'peak') {
        return series.map(({ values }) => {
            const peak = max(...values.map(v => v ?? 0));
            return values.map(v => over(v, peak));
        });
    }
    const totals = (series[0]?.values ?? []).map((_, i) => series.reduce((sum, { values }) => sum + (values[i] ?? 0), 0));
    return series.map(({ values }) => values.map((v, i) => over(v, totals[i])));
}
/** How labels fit above bars `tops[k][i]` high (`n` to a slot, `k`th from the left): across them all, turned 90° on
 *  them all (where a line fits), or across those that stand clear. `null` if none do. */
function aboveFit(tops, texts, { slotPx, barPx, plotHeight, pad }) {
    const all = tops.map(ts => ts.map(() => true));
    const widest = max(0, ...texts.flat().map(labelPx));
    const px = LABEL_FONT + 2 * LABEL_PAD_PX;
    if (widest <= barPx)
        return { angle: 0, shown: all, px };
    if (LABEL_FONT + 2 <= barPx)
        return { angle: -90, shown: all, px: widest + 2 * LABEL_PAD_PX };
    const n = tops.length;
    const slots = tops[0].length;
    const yMax = rangeOver(max(...tops.flat()), px, plotHeight);
    const order = tops[0].flatMap((_, i) => tops.map((_, k) => [k, i]));
    const placed = placeAbove(order.map(([k, i]) => ({ x: (i + 0.5) * slotPx + (k - (n - 1) / 2) * barPx, w: barPx, top: tops[k][i] / yMax * plotHeight })), order.map(([k, i]) => labelPx(texts[k][i])), { pad, xMin: -slotPx / 2, xMax: (slots + 0.5) * slotPx });
    return placed.some(Boolean) ? { angle: 0, shown: tops.map((ts, k) => ts.map((_, i) => placed[i * n + k])), px } : null;
}
/** The top of a y range with `px` of room over a bar `top` high (at most half the plot), and 2%. */
const rangeOver = (top, px, plotHeight) => top * plotHeight / max(plotHeight - px, plotHeight / 2) * 1.02;
/**
 * Traces for `series` over `x`, as stacked / grouped bars or lines, showing counts or %; hover labels show
 * both. Spread `yaxis` into the layout's, and pass it `barmode` and, for value labels, `uniformtext` and
 * `annotations`. `labels` and `unfit` say which labels were drawn, and which couldn't be; `labelOptions`, a label
 * toggle's buttons.
 */
export function seriesTraces(x, series, { mode, value, pctOf = 'total', unit = '', labels: requested = 'off', plotWidth, plotHeight, bargap = 0.2, }) {
    const fracs = seriesFractions(series, pctOf);
    const pct = value === 'pct';
    const pctText = pctOf === 'peak' ? ' of peak' : '';
    const ys = series.map(({ values }, k) => pct ? fracs[k] : values);
    const fmt = pct ? fmtPct : fmtNum;
    const texts = ys.map(vs => vs.map(v => v === null ? '' : fmt(v)));
    const totals = x.map((_, i) => ys.reduce((sum, vs) => sum + (vs[i] ?? 0), 0));
    const grouped = mode === 'group';
    const slotPx = (plotWidth ?? 0) / max(x.length, 1);
    const barPx = slotPx * (1 - bargap) / (grouped ? max(series.length, 1) : 1);
    // above: each grouped bar's value, or each stack's total
    const tops = grouped ? ys.map(vs => vs.map(v => v ?? 0)) : [totals];
    const top = max(0, ...tops.flat());
    const options = labelModes(mode, value, pctOf);
    // (unknown until the plot is measured)
    const inside = plotWidth && top ? insideFit(texts.flatMap((ts, k) => ts.filter((_, i) => ys[k][i])), barPx) : 'across';
    const above = plotWidth && plotHeight && top && mode !== 'lines'
        ? aboveFit(tops, grouped ? texts : [totals.map(fmt)], {
            slotPx,
            barPx,
            plotHeight,
            // plotly's, over a bar's own text
            pad: !grouped ? LABEL_PAD_PX : barPx > 2 * TEXTPAD ? TEXTPAD : 0,
        })
        : undefined;
    const fits = (m) => m === 'off' || (m === 'in' ? inside : above) !== null;
    const labels = mode === 'lines' ? 'off' : fits(requested) ? requested : options.find(fits) ?? 'off';
    const out = labels === 'out' ? above : undefined;
    const unfit = options.filter(m => !fits(m));
    const traces = series.map(({ name, color, values }, k) => {
        const common = {
            name,
            x,
            y: ys[k],
            customdata: values.map((v, i) => [v, fracs[k][i]]),
            hovertemplate: pct
                ? `%{customdata[1]:.1%}${pctText} (%{customdata[0]:,.0f}${unit})<extra>${name}</extra>`
                : `%{customdata[0]:,.0f}${unit} (%{customdata[1]:.1%}${pctText})<extra>${name}</extra>`,
        };
        const text = { texttemplate: '%{text}', textfont: { size: LABEL_FONT } };
        return (mode === 'lines'
            // lines bridge a missing value instead of breaking
            ? { ...common, type: 'scatter', mode: 'lines+markers', connectgaps: true, line: { color, width: 2 }, marker: { color, size: 5 } }
            : {
                ...common,
                type: 'bar',
                marker: { color },
                ...labels === 'in'
                    ? { ...text, text: texts[k], textposition: 'inside', insidetextanchor: 'middle', textangle: inside === 'along' ? -90 : 0 }
                    : out && grouped
                        ? {
                            ...text,
                            text: texts[k].map((t, i) => out.shown[k][i] ? t : ''),
                            textposition: 'outside',
                            textangle: out.angle,
                            cliponaxis: false,
                            // plotly would shrink a label until its width before it's turned fits the bar
                            constraintext: 'none',
                        }
                        : { textposition: 'none' },
            });
    });
    const annotations = out && !grouped
        ? x.flatMap((xi, i) => out.shown[0][i]
            ? [{
                    x: xi, y: totals[i], text: fmt(totals[i]), showarrow: false, yanchor: 'bottom', yshift: LABEL_PAD_PX,
                    // (a number in plotly, a string in its types)
                    textangle: out.angle, font: { size: LABEL_FONT },
                }]
            : [])
        : undefined;
    // plotly's autorange leaves no room for labels above bars
    const range = out && plotHeight
        ? [0, rangeOver(top, out.px, plotHeight)]
        : pct && mode === 'stack' && pctOf === 'total' ? [0, 1] : undefined;
    return {
        traces,
        barmode: grouped ? 'group' : 'stack',
        yaxis: { tickformat: pct ? '.0%' : '~s', rangemode: 'tozero', ...range && { range } },
        ...labels === 'in' && { uniformtext: { mode: 'hide', minsize: LABEL_MIN_FONT } },
        ...annotations && { annotations },
        labels,
        unfit,
        labelOptions: labelOptions(mode, value, pctOf, unfit),
    };
}
