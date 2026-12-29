import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
/**
 * The hover dock (`hover: 'dock'`, both backends' `<Plot>`): the numbers at the hovered or pinned x, in a panel under
 * the chart, in place of the box over it. The box sits nearest the data and hides some of it; the dock hides nothing,
 * keeps its place when pinned, and suits phones, where a box would sit under the thumb. `hover: 'auto'` docks on
 * devices with no hover (`(hover: none)`) and keeps the box with a mouse.
 *
 * - **Rows**: the chart's table (`figureTable`) at that x: a row per series with a value there (a swatch in its color,
 *   its name, the value as its hover formats it), in the legend's order (a stack top-first), and the Total over a
 *   stack. `dock.render` replaces them.
 * - **Hover shows, click pins**: a pinned x stays while the pointer moves elsewhere (as a pinned legend item does),
 *   until a click on it again, its ×, Escape, or a click outside the chart and dock.
 * - **Touch**: hover is ignored; a tap pins, and a scrub (`touch: 'scrub'`) moves the pin.
 * - **Heatmaps**: a cell, not an x: its x, y, z and text (`DockCell`), the hovered one's and the pinned one's
 *   (`readout.cells`, to compare; by default the pinned one shows over the hovered one). A tap pins, and a scrub moves
 *   the hovered cell, not the pin, so a phone can compare too. On the SVG backend the plot outlines both
 *   (`pinnedCell`).
 * - **A fixed height** (`--pltly-dock-height`, about 4 lines), scrolling inside, so the page under it doesn't move.
 *   With nothing hovered or pinned it shows `dock.rest` (the latest numbers, a summary), else a hint.
 *
 * Class names to find the parts by (`pltly-dock`, `-head`, `-rows`, `-row`, `-swatch`, `-unpin`, `-rest`); custom
 * properties to theme it: `--pltly-dock-height`, `--pltly-dock-border`.
 */
import { useCallback, useMemo, useRef, useState } from 'react';
import { cellKey, figureTable, formatCell, pointX } from '../core/table.js';
import { useOutsideDismiss } from '../interaction/useOutsideDismiss.js';
import { eventCell, sameCell } from '../interaction/cells.js';
import { traceColors } from '../plotly/hover-defaults.js';
import { stackTraceorder } from '../plotly/stack-order.js';
import { useMatchMedia } from './useMatchMedia.js';
/** A second click on the same x this soon is the same click (stock plotly's second per tap) */
const REPEAT_MS = 300;
const BORDER = 'var(--pltly-dock-border, color-mix(in srgb, currentColor 20%, transparent))';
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
/** A cell as the dock's rows show it: its z, as its trace's */
const cellReadout = (c, pinned) => ({
    x: c.x,
    label: c.label,
    rows: c.z === null ? [] : [{ name: c.name, value: c.z, text: formatCell(c.z, 1), color: null }],
    pinned,
});
/** A row's key, from a hover event's first point */
function eventKey(data, event) {
    const p = event.points?.[0];
    const trace = p && data[p.curveNumber ?? 0];
    if (!p || !trace)
        return null;
    const x = pointX(trace, p.pointIndex ?? p.pointNumber ?? 0);
    return x === null ? null : cellKey(x);
}
export function useHoverDock({ data, layout, hover = 'box', dock = {}, customHover }, container) {
    const noHover = useMatchMedia('(hover: none)');
    const docked = !customHover && (hover === 'dock' || (hover === 'auto' && noHover));
    const horizontal = useMemo(() => data.length > 0 && data.every(t => t.type === 'bar' && t.orientation === 'h'), [data]);
    // a heatmap's cells: the hovered one and the pinned one, not an x
    const cells = useMemo(() => data.some(t => t.type === 'heatmap'), [data]);
    const table = useMemo(() => docked && !cells ? figureTable(data, layout) : null, [docked, cells, data, layout]);
    const colors = useMemo(() => docked ? traceColors(data, layout?.colorway) : [], [docked, data, layout]);
    // the legend's order: a stack top-first (`stackTraceorder`), or the layout's `traceorder`
    const reversed = useMemo(() => {
        const lay = (layout ?? {});
        return !!(lay.legend?.traceorder ?? stackTraceorder(data, lay))?.includes('reversed');
    }, [data, layout]);
    const [hovered, setHovered] = useState(null);
    const [pinned, setPinned] = useState(null);
    const [hoveredCell, setHoveredCell] = useState(null);
    const [pinnedCell, setPinnedCell] = useState(null);
    const unpin = useCallback(() => { setPinned(null); setPinnedCell(null); }, []);
    const lastClick = useRef(null);
    // (a click on plotly's chart ends on its drag cover, on `<body>`; a click outside clears the hover too, which a
    // pointer that left from over plotly's drag cover may not have)
    const dismiss = useCallback(() => { setPinned(null); setHovered(null); setPinnedCell(null); setHoveredCell(null); }, []);
    useOutsideDismiss(docked && (pinned !== null || pinnedCell !== null), dismiss, target => !!container.current?.contains(target) || !!target.closest('.dragcover'));
    const handlers = useMemo(() => ({
        handleHover: event => {
            const c = eventCell(event);
            if (c) {
                // a mouse, or a scrub (a touch device's other hovers are noise)
                if (event.event?.pointerType === 'touch' || !noHover)
                    setHoveredCell(c);
                return;
            }
            const k = eventKey(data, event);
            if (k === null)
                return;
            // a scrub (touch: 'scrub') moves the pin; a mouse hovers; a touch device's other hovers (after a tap) are noise
            if (event.event?.pointerType === 'touch')
                setPinned(k);
            else if (!noHover)
                setHovered(k);
        },
        handleUnhover: () => { setHoveredCell(null); if (!noHover)
            setHovered(null); },
        handleClick: event => {
            const c = eventCell(event);
            const k = c ? `${c.trace}:${c.cell.join(',')}` : eventKey(data, event);
            if (k === null)
                return;
            // stock plotly (2.x) clicks twice per tap: from the touch, then from the browser's emulated mouse events
            const now = Date.now();
            const last = lastClick.current;
            lastClick.current = { k, at: now };
            if (last?.k === k && now - last.at < REPEAT_MS)
                return;
            if (c) {
                setPinnedCell(p => sameCell(p, c) ? null : c);
                // (a tap's cell is the pinned one: no other hovered)
                if (event.event?.pointerType === 'touch' || noHover)
                    setHoveredCell(null);
                return;
            }
            setPinned(p => p === k ? null : k);
        },
        dismiss: () => { setHovered(null); setHoveredCell(null); },
        // (not where the pointer is still over the chart: plotly's drag cover, over it from a click's mousedown to its
        // mouseup, leaves it, and plotly doesn't hover the same point again after)
        handleMouseLeave: (e) => {
            const r = container.current?.getBoundingClientRect();
            const { clientX: x, clientY: y } = e ?? {};
            if (r && x !== undefined && y !== undefined && x > r.left && x < r.right && y > r.top && y < r.bottom)
                return;
            setHovered(null);
            setHoveredCell(null);
        },
    }), [data, noHover, container]);
    const hovermode = horizontal ? 'closest' : 'x';
    if (!docked || !(table || cells))
        return { hovermode, node: null };
    const key = pinned ?? hovered;
    const row = key === null || !table ? undefined : table.rows.find(r => r[0] !== null && cellKey(r[0]) === key);
    const format = table?.format ?? formatCell;
    const [hc, pc] = [hoveredCell, pinnedCell].map(c => c && dockCell(data, c, dock.formatX));
    const readout = hc || pc ? { ...cellReadout((pc ?? hc), !!pc), cells: { hovered: hc, pinned: pc } } : row && table ? {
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
    const node = (_jsxs("div", { className: ['pltly-dock', dock.className].filter(Boolean).join(' '), "data-pltly-keep-pin": "", "data-pinned": readout?.pinned ? '' : undefined, role: "region", "aria-label": "Chart readout", style: {
            position: 'relative', boxSizing: 'border-box', height: 'var(--pltly-dock-height, 6.6em)', overflow: 'auto',
            margin: '0.25em 0', padding: '0.3em 0.6em', border: `1px solid ${BORDER}`, borderRadius: 4, fontSize: '0.85em',
            lineHeight: 1.4, fontVariantNumeric: 'tabular-nums', ...dock.style,
        }, children: [readout
                ? dock.render ? dock.render(readout) : readout.cells ? _jsx(DockCells, { cells: readout.cells }) : _jsx(DockRows, { readout: readout })
                : _jsx("div", { className: "pltly-dock-rest", style: dock.rest ? undefined : { opacity: 0.6 }, children: dock.rest ?? hint }), readout?.pinned && (_jsx("button", { type: "button", className: "pltly-dock-unpin", "aria-label": "Unpin", onClick: unpin, style: { position: 'absolute', top: '0.2em', right: '0.3em', background: 'none', border: 'none', color: 'inherit', cursor: 'pointer', font: 'inherit', fontSize: '1.1em', lineHeight: 1, padding: '0.1em 0.3em', opacity: 0.7 }, children: "\u00D7" }))] }));
    return { customHover: handlers, hovermode, node, pinnedCell };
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
