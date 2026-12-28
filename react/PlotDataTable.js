import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
/**
 * `<PlotDataTable>`: under a chart, a "Table" toggle that shows the numbers it plots (`figureTable`: a row per x
 * value, a column per series), and a "CSV" button that downloads them. Both backends' `datatable` prop renders it.
 *
 * Inline styles, with class names to find the parts by (`pltly-datatable`, `-buttons`, `-toggle`, `-csv`, `-scroll`)
 * and custom properties an app sets on any ancestor to theme them: `--pltly-datatable-border`,
 * `--pltly-datatable-head-bg` (the sticky header's; default: the page's, behind the table, else `useTheme`'s `bg`), `--pltly-datatable-stripe` (every
 * other row) and `--pltly-datatable-max-height` (where the table scrolls; default: the header and 15 rows).
 */
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { csvFileName, figureTable, formatCell, toCsv } from '../core/table.js';
import { useTheme } from './useTheme.js';
/** `datatable` (`<Plot>`'s, `<SvgBackend>`'s) as `<PlotDataTable>`'s options, or `undefined` for none */
export const dataTableOptions = (datatable) => datatable === true ? {} : datatable || undefined;
const BORDER = 'var(--pltly-datatable-border, color-mix(in srgb, currentColor 25%, transparent))';
const BUTTON = {
    background: 'none',
    border: `1px solid ${BORDER}`,
    borderRadius: 4,
    color: 'inherit',
    cursor: 'pointer',
    font: 'inherit',
    padding: '0.1em 0.6em',
};
const CELL = { padding: '0.15em 0.6em', textAlign: 'right', whiteSpace: 'nowrap', fontWeight: 'normal' };
const FIRST = { ...CELL, textAlign: 'left' };
const useBrowserLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect;
/** The first opaque background behind an element (its own, or an ancestor's): the sticky header's, so rows scroll
 *  out of sight under it */
function backgroundBehind(el) {
    for (; el; el = el.parentElement) {
        const bg = getComputedStyle(el).backgroundColor;
        const alpha = /^rgba\(.*,\s*([\d.]+)\)$/.exec(bg)?.[1];
        if (bg.startsWith('rgb') && (alpha === undefined || Number(alpha) === 1))
            return bg;
    }
    return undefined;
}
/** A CSV with anything past ASCII starts with a byte-order mark, so Excel reads it as UTF-8 */
function download(table, name, rounded) {
    const csv = toCsv(table, { rounded });
    const blob = new Blob([/[^\x00-\x7f]/.test(csv) ? '\ufeff' + csv : csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = csvFileName(name);
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export function PlotDataTable({ data, layout, table: given, name, defaultOpen = false, csv = 'raw', className, style, xLabel, formatX, legendonly, total }) {
    const [open, setOpen] = useState(defaultOpen);
    const { isDark, theme } = useTheme();
    const ref = useRef(null);
    const [pageBg, setPageBg] = useState();
    useBrowserLayoutEffect(() => {
        if (open)
            setPageBg(backgroundBehind(ref.current));
    }, [open, isDark]);
    const table = useMemo(() => given ?? figureTable(data ?? [], layout, { xLabel, formatX, legendonly, total }), [given, data, layout, xLabel, formatX, legendonly, total]);
    if (!table.rows.length)
        return null;
    const format = table.format ?? formatCell;
    const head = { position: 'sticky', top: 0, background: `var(--pltly-datatable-head-bg, ${pageBg ?? theme.bg})`, borderBottom: `1px solid ${BORDER}` };
    return (_jsxs("div", { ref: ref, className: ['pltly-datatable', className].filter(Boolean).join(' '), "data-pltly-keep-pin": "", style: { fontSize: '0.85em', margin: '0.25em 0 0.5em', ...style }, children: [_jsxs("div", { className: "pltly-datatable-buttons", style: { display: 'flex', justifyContent: 'flex-end', gap: '0.5em' }, children: [_jsxs("button", { type: "button", className: "pltly-datatable-toggle", "aria-expanded": open, onClick: () => setOpen(!open), style: BUTTON, children: [_jsx("span", { "aria-hidden": true, children: open ? '▾' : '▸' }), " Table"] }), _jsxs("button", { type: "button", className: "pltly-datatable-csv", onClick: () => download(table, name, csv === 'rounded'), style: BUTTON, children: [_jsx("span", { "aria-hidden": true, children: "\u2913" }), " CSV"] })] }), open && (_jsx("div", { className: "pltly-datatable-scroll", role: "region", "aria-label": name ? `${name}: data` : 'Chart data', tabIndex: 0, style: { maxHeight: 'var(--pltly-datatable-max-height, 27.4em)', overflow: 'auto', marginTop: '0.4em', border: `1px solid ${BORDER}`, borderRadius: 4 }, children: _jsxs("table", { style: { borderCollapse: 'collapse', width: '100%', fontVariantNumeric: 'tabular-nums', lineHeight: 1.4 }, children: [_jsx("thead", { children: _jsx("tr", { children: table.columns.map((c, i) => _jsx("th", { scope: "col", style: { ...(i ? CELL : FIRST), ...head, fontWeight: 600 }, children: c }, i)) }) }), _jsx("tbody", { children: table.rows.map((r, ri) => (_jsx("tr", { style: ri % 2 ? { background: 'var(--pltly-datatable-stripe, color-mix(in srgb, currentColor 6%, transparent))' } : undefined, children: r.map((v, i) => i
                                    ? _jsx("td", { style: CELL, children: format(v, i) }, i)
                                    : _jsx("th", { scope: "row", style: FIRST, children: format(v, i) }, i)) }, ri))) })] }) }))] }));
}
