import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
/**
 * The hover dock's readout (`useHoverDock`, `HoverDock.tsx`): the chart's table at the hovered or pinned x
 * (`figureTable`), or a heatmap's cells, in its box. Loaded when a chart first docks (`lazy.tsx`): apps that never
 * dock don't load it, nor `pltly/core/table`.
 */
import { useMemo } from 'react';
import { cellKey, figureTable, formatCell } from '../core/table.js';
import { category } from '../core/table-row.js';
import { sameCell } from '../interaction/cells.js';
import { traceColors } from '../plotly/hover-defaults.js';
import { stackTraceorder } from '../plotly/stack-order.js';
import { useTheme } from './useTheme.js';
/** A cell's x (y): `x[column]` (`y[row]`), else from `x0` / `dx` */
function along(vals, v0, d, i) {
    if (Array.isArray(vals)) {
        const v = vals[i];
        return typeof v === 'number' || typeof v === 'string' ? v : v instanceof Date ? v.toISOString() : null;
    }
    return (typeof v0 === 'number' ? v0 : 0) + (typeof d === 'number' ? d : 1) * i;
}
/** Text as the dock's head shows it: lines (`<br>`) joined by " · ", tags dropped */
const plain = (s) => s.replace(/<br\s*\/?>/gi, ' · ').replace(/<[^>]*>/g, '');
/** A heatmap cell's numbers and text, from `data` (so a changed figure re-reads them) */
function dockCell(data, ref, formatX) {
    const t = data[ref.trace];
    if (t?.type !== 'heatmap')
        return null;
    const [row, col] = ref.cell;
    const grid = (v) => {
        if (!Array.isArray(v))
            return undefined;
        const [i, j] = t.transpose ? [col, row] : [row, col];
        return Array.isArray(v[i]) ? v[i][j] : undefined;
    };
    const zv = grid(t.z);
    const z = typeof zv === 'number' && Number.isFinite(zv) ? zv : null;
    const x = along(t.x, t.x0, t.dx, col);
    const y = along(t.y, t.y0, t.dy, row);
    const raw = [grid(t.hovertext), grid(t.text)].find(v => v !== undefined && v !== null && v !== '');
    const text = raw === undefined ? undefined : String(raw);
    return { ...ref, name: typeof t.name === 'string' ? t.name : 'z', x, y, z, text, label: text ? plain(text) : `${formatX ? formatX(x) : x}, ${y}` };
}
/** A point of another trace than a heatmap's, from `data` (its x, y and text) */
function dockPoint(data, ref) {
    const t = data[ref.trace];
    if (!t || t.type === 'heatmap')
        return null;
    const at = (v) => Array.isArray(v) || ArrayBuffer.isView(v) ? v[ref.index] : undefined;
    const horizontal = t.type === 'bar' && t.orientation === 'h';
    const [x, y] = [at(horizontal ? t.y : t.x), at(horizontal ? t.x : t.y)];
    const raw = [at(t.hovertext) ?? (typeof t.hovertext === 'string' ? t.hovertext : undefined), at(t.text) ?? (typeof t.text === 'string' ? t.text : undefined)].find(v => v !== undefined && v !== null && v !== '');
    return {
        ...ref,
        name: typeof t.name === 'string' ? t.name : `trace ${ref.trace}`,
        x: x === undefined ? ref.index : category(x),
        y: y === undefined ? null : category(y),
        text: raw === undefined ? undefined : String(raw),
    };
}
/** Points as the dock shows them: the first one's text (else its x) over a row for each one's y, in its trace's color */
const pointsReadout = (ps, pinned, colors, formatX) => ({
    x: ps[0].x,
    label: ps[0].text ? plain(ps[0].text) : formatX ? formatX(ps[0].x) : formatCell(ps[0].x, 0),
    rows: ps.flatMap(p => p.y === null ? [] : [{ name: p.name, value: p.y, text: formatCell(p.y, 1), color: colors[p.trace] ?? null }]),
    pinned,
    points: ps,
});
/** A cell as the dock's rows show it: its z, as its trace's */
const cellReadout = (c, pinned) => ({
    x: c.x,
    label: c.label,
    rows: c.z === null ? [] : [{ name: c.name, value: c.z, text: formatCell(c.z, 1), color: null }],
    pinned,
});
export default function DockPanel({ box, floating, data, layout, dock, cells, hovered, pinned, hoveredCell, pinnedCell, hoveredPoints, pinnedPoints, noHover, unpin }) {
    const bg = useTheme().theme.bg;
    const table = useMemo(() => cells ? null : figureTable(data, layout), [cells, data, layout]);
    const colors = useMemo(() => traceColors(data, layout?.colorway), [data, layout]);
    // the legend's order: a stack top-first (`stackTraceorder`), or the layout's `traceorder`
    const reversed = useMemo(() => {
        const lay = (layout ?? {});
        return !!(lay.legend?.traceorder ?? stackTraceorder(data, lay))?.includes('reversed');
    }, [data, layout]);
    const key = pinned ?? hovered;
    const row = key === null || !table ? undefined : table.rows.find(r => r[0] !== null && cellKey(r[0]) === key);
    const format = table?.format ?? formatCell;
    const [hc, pc] = [hoveredCell, pinnedCell].map(c => c && dockCell(data, c, dock.formatX));
    const [hp, pp] = [hoveredPoints, pinnedPoints].map(ps => {
        const read = ps?.flatMap(p => dockPoint(data, p) ?? []);
        return read?.length ? read : null;
    });
    // (a cell or a point, pinned, or hovered: one of either kind is hovered over the other kind's pin)
    const cellsOf = (hovered, pinned) => ({ ...cellReadout((pinned ?? hovered), !!pinned), cells: { hovered, pinned } });
    const readout = hp && pc ? pointsReadout(hp, false, colors, dock.formatX)
        : hc && pp ? cellsOf(hc, null)
            : pp || hp ? pointsReadout((pp ?? hp), !!pp, colors, dock.formatX)
                : hc || pc ? cellsOf(hc, pc) : row && table ? {
                    x: row[0],
                    label: dock.formatX ? dock.formatX(row[0]) : format(row[0], 0),
                    rows: legendOrder(table.columns.slice(1), table.columnTraces ?? [], reversed).flatMap(i => {
                        const value = row[i + 1];
                        if (value === null)
                            return [];
                        const traces = table.columnTraces?.[i] ?? [];
                        return [{ name: table.columns[i + 1], value, text: format(value, i + 1), color: traces.length ? colors[traces[0]] ?? null : null }];
                    }),
                    pinned: pinned !== null && row !== undefined,
                } : null;
    const hint = noHover ? 'Tap the chart for its numbers' : 'Hover over the chart for its numbers; click to pin them';
    if (floating && !readout)
        return null;
    return (_jsxs("div", { className: ['pltly-dock', dock.className].filter(Boolean).join(' '), "data-pltly-keep-pin": "", "data-pinned": readout?.pinned ? '' : undefined, role: "region", "aria-label": "Chart readout", style: floating ? { background: `var(--pltly-dock-bg, ${bg})`, ...box } : box, children: [readout
                ? dock.render ? dock.render(readout) : readout.cells ? _jsx(DockCells, { cells: readout.cells }) : _jsx(DockRows, { readout: readout })
                : _jsx("div", { className: "pltly-dock-rest", style: dock.rest ? undefined : { opacity: 0.6 }, children: dock.rest ?? hint }), readout?.pinned && (_jsx("button", { type: "button", className: "pltly-dock-unpin", "aria-label": "Unpin", onClick: unpin, style: { position: 'absolute', top: '0.2em', right: '0.3em', background: 'none', border: 'none', color: 'inherit', cursor: 'pointer', font: 'inherit', fontSize: '1.1em', lineHeight: 1, padding: '0.1em 0.3em', opacity: 0.7, pointerEvents: 'auto' }, children: "\u00D7" }))] }));
}
/** The table's columns (after x) in the legend's order: reversed, a series' parts still after it, a Total last */
function legendOrder(columns, traces, reversed) {
    const groups = [];
    columns.forEach((_, i) => {
        const own = traces[i] ?? [];
        const last = groups[groups.length - 1];
        // a part (`meta.table.part`): its traces are its series'
        if (last && own.length && own.every(t => traces[last[0]].includes(t)))
            last.push(i);
        else
            groups.push([i]);
    });
    const last = groups[groups.length - 1];
    const total = last && !(traces[last[0]] ?? []).length ? groups.pop() : [];
    return [...(reversed ? groups.reverse() : groups).flat(), ...total];
}
/** A heatmap's cells: the pinned one, then the hovered one (fainter) */
function DockCells({ cells: { hovered, pinned } }) {
    return (_jsxs(_Fragment, { children: [pinned && _jsx(DockRows, { readout: cellReadout(pinned, true) }), hovered && !sameCell(hovered, pinned) && (_jsx("div", { className: "pltly-dock-hovered", style: pinned ? { opacity: 0.75, marginTop: '0.2em' } : undefined, children: _jsx(DockRows, { readout: cellReadout(hovered, false) }) }))] }));
}
function DockRows({ readout: { label, rows, pinned } }) {
    return (_jsxs(_Fragment, { children: [_jsx("div", { className: "pltly-dock-head", style: { fontWeight: 600, paddingRight: pinned ? '1.6em' : undefined }, children: label }), _jsx("div", { className: "pltly-dock-rows", style: { display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(10em, 1fr))', columnGap: '1.2em' }, children: rows.map(r => (_jsxs("div", { className: "pltly-dock-row", "data-name": r.name, style: { display: 'flex', alignItems: 'baseline', gap: '0.4em', minWidth: 0 }, children: [_jsx("span", { className: "pltly-dock-swatch", "aria-hidden": true, style: { flex: 'none', width: '0.7em', height: '0.7em', borderRadius: 2, background: r.color ?? 'transparent', alignSelf: 'center' } }), _jsx("span", { style: { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }, children: r.name }), _jsx("span", { style: { marginLeft: 'auto', fontWeight: 600 }, children: r.text })] }, r.name))) })] }));
}
