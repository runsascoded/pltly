/**
 * `withMeans`: a by-month plot's figure (a trace per year, its points the months) with its means, for a `MeanMode`
 * (`pltly/core`): as grouped bars, `layout.groupmeans` draws them (SVG backend); as a line per year, a dotted line
 * through them. Each year's hover row gets its trailing mean, on either backend.
 */
import { format as d3Format } from 'd3-format';
import { meanLabel, meanLine, meanWindow, seriesMeans } from '../core/means.js';
import { LIGHT_THEME } from '../core/theme.js';
/** `text` in a hover template, before its `<extra>` (the row's name), if any */
function beforeExtra(template, text) {
    const k = template.search(/<extra>/i);
    return k < 0 ? template + text : template.slice(0, k) + text + template.slice(k);
}
/**
 * A by-month plot's figure with its means, for `mode`:
 * - **Grouped bars:** `'all'` sets `layout.groupmeans`, each month's mean in the hover box's title (`'avg 12.3'`); a
 *   window, `groupmeans.window`, with the `n - 1` prior years as hidden traces; `'off'`, `groupmeans.visible: false`.
 * - **Lines:** a dotted line through each month's mean (`'all'`), or the latest `n` years' there (a window: `meanLine`),
 *   named by `meanLabel` (`'5-yr avg'`); none for `'off'`.
 * - **Hover:** with a window, each year's row gets its trailing mean (`' (5-yr avg 12.3)'`, before its `<extra>`)
 *   where it has one, as per-point `hovertemplate`s (its own, else `'%{y}'`).
 */
export function withMeans(traces, opts) {
    const { mode, plot, prior = [], format = ',.1f', unit = 'yr', line, underlay, theme = LIGHT_THEME, showlegend = false } = opts;
    const window = meanWindow(mode);
    const label = meanLabel(mode, unit);
    const fmt = d3Format(format);
    const values = traces.map(t => (t.y ?? []).map(v => typeof v === 'number' ? v : null));
    const before = window === undefined ? [] : prior.slice(Math.max(0, prior.length - (window - 1)));
    const lines = { ...line && { line }, ...underlay && { underlay } };
    let data = [...traces];
    if (window !== undefined) {
        const means = seriesMeans(values, mode, prior);
        data = traces.map((t, k) => {
            const own = t.hovertemplate;
            const templates = (t.y ?? []).map((_, i) => {
                const base = (Array.isArray(own) ? own[i] : own) ?? '%{y}';
                const m = means[k][i];
                return m === null ? base : beforeExtra(base, ` (${label} ${fmt(m)})`);
            });
            return { ...t, hovertemplate: templates };
        });
    }
    const x = traces.reduce((xs, t) => (t.x?.length ?? 0) > xs.length ? t.x : xs, []);
    if (plot === 'group') {
        if (mode === 'off')
            return { data, layout: { groupmeans: { visible: false } } };
        if (window === undefined)
            return { data, layout: { groupmeans: { ...lines, hovertemplate: `${label} %{groupmean:${format}}` } } };
        const hidden = before.map((y, k) => ({
            type: 'bar', name: `prior ${before.length - k}`, x: [...x], y: y.map(v => v ?? null), visible: 'legendonly', showlegend: false,
        }));
        return { data: [...hidden, ...data], layout: { groupmeans: { ...lines, window } } };
    }
    if (mode === 'off')
        return { data, layout: {} };
    const mean = {
        type: 'scatter',
        mode: 'lines',
        name: label,
        x: [...x],
        y: meanLine(values, mode, prior),
        line: { color: line?.color ?? theme.font, width: line?.width ?? 3, dash: line?.dash ?? 'dot' },
        ...line?.opacity !== undefined && { opacity: line.opacity },
        showlegend,
        hovertemplate: `%{y:${format}}<extra>${label}</extra>`,
    };
    return { data: [...data, mean], layout: {} };
}
