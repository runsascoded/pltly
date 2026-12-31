import { jsx as _jsx, Fragment as _Fragment, jsxs as _jsxs } from "react/jsx-runtime";
/**
 * The hover dock (`hover: 'dock'`, both backends' `<Plot>`): the numbers at the hovered or pinned x, in a panel under
 * the chart, in place of the box over it. The box sits nearest the data and hides some of it; the dock hides nothing,
 * keeps its place when pinned, and suits phones, where a box would sit under the thumb. `hover: 'auto'` docks on
 * devices with no hover (`(hover: none)`) and keeps the box with a mouse.
 *
 * - **Rows**: the chart's table (`figureTable`) at that x: a row per series with a value there (a swatch in its color,
 *   its name, the value as its hover formats it), in the legend's order (a stack top-first), and the Total over a
 *   stack. `dock.render` replaces them and their head.
 * - **Hover shows, click pins**: a pinned x stays while the pointer moves elsewhere (as a pinned legend item does),
 *   until a click on it again, its ×, Escape, or a click anywhere but the chart's plot areas, legend items,
 *   colorbars and controls, the dock (`tapsChart`), and the page's controls (`keepsPin`): on the page around the chart,
 *   or on its margins, tick labels or padding.
 * - **Touch**: hover is ignored; a tap pins, and a scrub (`touch: 'scrub'`, or `'pan'`'s long press) moves the pin.
 * - **The app's pin**: a pin, unpin or scrub asks `onPinnedXChange` (a heatmap's: `onPinnedCellChange`,
 *   `onPinnedPointsChange`); with `pinnedX` (`pinnedCell`, `pinnedPoints`) the app keeps it, and the dock shows the
 *   app's.
 * - **Heatmaps**: a cell, not an x: its x, y, z and text (`DockCell`), the hovered one's and the pinned one's
 *   (`readout.cells`, to compare; by default the pinned one shows over the hovered one). A tap pins, and a scrub moves
 *   the hovered cell, not the pin, so a phone can compare too. On the SVG backend the plot outlines both
 *   (`pinnedCell`). Other traces' points in such a figure (a line in a panel under it) are points too, not an x: the
 *   event's (`readout.points`), its first one's text as the head, a row for each one's y. A tap on either kind pins it
 *   in place of the other kind's pin, a scrub along a line moves the pin (as in a chart without a heatmap), and a
 *   hovered one of either kind shows over the other kind's pin.
 * - **A fixed height** (`--pltly-dock-height`, about 4 lines), scrolling inside, so the page under it doesn't move.
 *   With nothing hovered or pinned it shows `dock.rest` (the latest numbers, a summary), else a hint.
 *
 * Class names to find the parts by (`pltly-dock`, `-head`, `-rows`, `-row`, `-swatch`, `-unpin`, `-rest`); custom
 * properties to theme it: `--pltly-dock-height`, `--pltly-dock-border`.
 *
 * `hover: 'float'`: the same readout in a panel over the chart, not under it: at its top or bottom edge, on the side
 * away from the pointer (or finger), as tall as its rows (up to `--pltly-dock-height`), on the page's background
 * (`--pltly-dock-bg`), and only while something's hovered or pinned. It sticks to the screen's edge while the chart
 * runs past it (`position: sticky`), so a chart taller than the screen shows it too (`.pltly-float`, `[data-side]`).
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { category, cellKey, pointX } from '../core/table-row.js';
import { tapsChart, useOutsideDismiss } from '../interaction/useOutsideDismiss.js';
import { eventCell, eventPoints, sameCell, sameCells, samePoints } from '../interaction/cells.js';
import { LazyDockPanel } from './lazy.js';
import { useMatchMedia } from './useMatchMedia.js';
/** A second click on the same x this soon is the same click (stock plotly's second per tap) */
const REPEAT_MS = 300;
const BORDER = 'var(--pltly-dock-border, color-mix(in srgb, currentColor 20%, transparent))';
/** The dock's box: a fixed height, so the page under it doesn't move (the readout loads into it, `DockPanel.tsx`) */
const dockBoxStyle = (dock) => ({
    position: 'relative', boxSizing: 'border-box', height: 'var(--pltly-dock-height, 6.6em)', overflow: 'auto',
    margin: '0.25em 0', padding: '0.3em 0.6em', border: `1px solid ${BORDER}`, borderRadius: 4, fontSize: '0.85em',
    lineHeight: 1.4, fontVariantNumeric: 'tabular-nums', ...dock.style,
});
/** The floating panel's box (`hover: 'float'`): as tall as its rows, up to the dock's height */
const floatBoxStyle = (dock) => ({
    ...dockBoxStyle(dock), height: 'auto', maxHeight: 'var(--pltly-dock-height, 6.6em)', margin: '0.25em',
    boxShadow: '0 1px 4px rgba(0, 0, 0, 0.25)', ...dock.style,
});
/** A row's x, from a hover event's first point */
function eventX(data, event) {
    const p = event.points?.[0];
    const trace = p && data[p.curveNumber ?? 0];
    return !p || !trace ? null : pointX(trace, p.pointIndex ?? p.pointNumber ?? 0);
}
export function useHoverDock({ data, layout, hover = 'box', dock = {}, customHover, onCellsChange, onUnpin, ...pins }, container) {
    const noHover = useMatchMedia('(hover: none)');
    const floating = !customHover && hover === 'float';
    const docked = floating || (!customHover && (hover === 'dock' || (hover === 'auto' && noHover)));
    // `'float'`: the side of the chart the panel goes on, away from the pointer
    const [side, setSide] = useState('top');
    const awayFrom = useCallback((e) => {
        const r = container.current?.getBoundingClientRect();
        if (r && e?.clientY !== undefined)
            setSide(e.clientY < r.top + r.height / 2 ? 'bottom' : 'top');
    }, [container]);
    const horizontal = useMemo(() => data.length > 0 && data.every(t => t.type === 'bar' && t.orientation === 'h'), [data]);
    // a heatmap's cells: the hovered one and the pinned one, not an x
    const cells = useMemo(() => data.some(t => t.type === 'heatmap'), [data]);
    const [hovered, setHovered] = useState(null);
    const [hoveredCell, setHoveredCell] = useState(null);
    // (and, in a figure with a heatmap, other traces' points: a line's)
    const [hoveredPoints, setHoveredPoints] = useState(null);
    // the pins: the dock's own, or the app's (`pinnedCell` / `pinnedPoints`), each change asked of `on…Change`
    const [ownCell, setOwnCell] = useState(null);
    const [ownPoints, setOwnPoints] = useState(null);
    const [ownX, setOwnX] = useState(null);
    const cellKept = pins.pinnedCell !== undefined;
    const pointsKept = pins.pinnedPoints !== undefined;
    const xKept = pins.pinnedX !== undefined;
    const pinnedCell = cellKept ? pins.pinnedCell : ownCell;
    const pinnedPoints = pointsKept ? pins.pinnedPoints : ownPoints;
    const pinnedX = xKept ? category(pins.pinnedX) : ownX;
    const live = useRef({ pins, cellKept, pointsKept, xKept, pinnedCell, pinnedPoints, pinnedX });
    live.current = { pins, cellKept, pointsKept, xKept, pinnedCell, pinnedPoints, pinnedX };
    // (each reads the pin as the last call left it, so one handler's calls compose)
    const setPinnedCell = useCallback((to) => {
        const l = live.current;
        const next = typeof to === 'function' ? to(l.pinnedCell) : to;
        if (next === l.pinnedCell || sameCell(next, l.pinnedCell))
            return;
        l.pinnedCell = next;
        if (!l.cellKept)
            setOwnCell(next);
        l.pins.onPinnedCellChange?.(next);
    }, []);
    const setPinnedPoints = useCallback((to) => {
        const l = live.current;
        const next = typeof to === 'function' ? to(l.pinnedPoints) : to;
        if (next === l.pinnedPoints || samePoints(next, l.pinnedPoints))
            return;
        l.pinnedPoints = next;
        if (!l.pointsKept)
            setOwnPoints(next);
        l.pins.onPinnedPointsChange?.(next);
    }, []);
    const setPinned = useCallback((to) => {
        const l = live.current;
        const next = typeof to === 'function' ? to(l.pinnedX) : to;
        if (next === l.pinnedX)
            return;
        l.pinnedX = next;
        if (!l.xKept)
            setOwnX(next);
        l.pins.onPinnedXChange?.(next);
    }, []);
    const onUnpinRef = useRef(onUnpin);
    onUnpinRef.current = onUnpin;
    const unpin = useCallback(() => { setPinned(null); setPinnedCell(null); setPinnedPoints(null); onUnpinRef.current?.(); }, []);
    const lastClick = useRef(null);
    // (a click on plotly's chart ends on its drag cover, on `<body>`; a click outside clears the hover too, which a
    // pointer that left from over plotly's drag cover may not have)
    const dismiss = useCallback(() => { setPinned(null); setHovered(null); setPinnedCell(null); setHoveredCell(null); setPinnedPoints(null); setHoveredPoints(null); }, []);
    // (a tap the chart handles keeps it: on a plot area, a colorbar, a control; one on its margins, tick labels or
    // padding doesn't)
    useOutsideDismiss(docked && (pinnedX !== null || pinnedCell !== null || pinnedPoints !== null), dismiss, (target, p) => tapsChart(container.current, target, p));
    const handlers = useMemo(() => ({
        handleHover: event => {
            if (floating)
                awayFrom(event.event);
            const c = eventCell(event);
            const touch = event.event?.pointerType === 'touch';
            if (c) {
                // a mouse, or a scrub (a touch device's other hovers are noise)
                if (touch || !noHover) {
                    setHoveredCell(c);
                    setHoveredPoints(null);
                }
                return;
            }
            if (cells) {
                const ps = eventPoints(event);
                if (!ps.length)
                    return;
                // a scrub moves the pin, in place of a pinned cell; a mouse hovers
                if (touch) {
                    setPinnedPoints(p => samePoints(p, ps) ? p : ps);
                    setPinnedCell(null);
                    setHoveredCell(null);
                }
                else if (!noHover) {
                    setHoveredPoints(ps);
                    setHoveredCell(null);
                }
                return;
            }
            const x = eventX(data, event);
            if (x === null)
                return;
            // a scrub (touch: 'scrub') moves the pin; a mouse hovers; a touch device's other hovers (after a tap) are noise
            if (event.event?.pointerType === 'touch')
                setPinned(x);
            else if (!noHover)
                setHovered(cellKey(x));
        },
        handleUnhover: () => { setHoveredCell(null); if (!noHover) {
            setHovered(null);
            setHoveredPoints(null);
        } },
        handleClick: event => {
            if (floating)
                awayFrom(event.event);
            const c = eventCell(event);
            const ps = !c && cells ? eventPoints(event) : null;
            const x = c || ps ? null : eventX(data, event);
            const k = c ? `${c.trace}:${c.cell.join(',')}` : ps ? (ps.length ? ps.map(p => `${p.trace}.${p.index}`).join(',') : null) : x === null ? null : cellKey(x);
            if (k === null)
                return;
            // stock plotly (2.x) clicks twice per tap: from the touch, then from the browser's emulated mouse events
            const now = Date.now();
            const last = lastClick.current;
            lastClick.current = { k, at: now };
            if (last?.k === k && now - last.at < REPEAT_MS)
                return;
            const tapped = event.event?.pointerType === 'touch' || noHover;
            if (c) {
                setPinnedCell(p => sameCell(p, c) ? null : c);
                setPinnedPoints(null);
                // (a tap's cell is the pinned one: no other hovered)
                if (tapped)
                    setHoveredCell(null);
                return;
            }
            if (ps) {
                setPinnedPoints(p => samePoints(p, ps) ? null : ps);
                setPinnedCell(null);
                if (tapped) {
                    setHoveredCell(null);
                    setHoveredPoints(null);
                }
                return;
            }
            setPinned(p => p === x ? null : x);
        },
        dismiss: () => { setHovered(null); setHoveredCell(null); setHoveredPoints(null); },
        // (not where the pointer is still over the chart: plotly's drag cover, over it from a click's mousedown to its
        // mouseup, leaves it, and plotly doesn't hover the same point again after)
        handleMouseLeave: (e) => {
            const r = container.current?.getBoundingClientRect();
            const { clientX: x, clientY: y } = e ?? {};
            if (r && x !== undefined && y !== undefined && x > r.left && x < r.right && y > r.top && y < r.bottom)
                return;
            setHovered(null);
            setHoveredCell(null);
            setHoveredPoints(null);
        },
    }), [data, noHover, container, floating, awayFrom, cells, setPinned]);
    // (the app's: the cells the readout shows, as they change)
    const shown = useRef({ hovered: null, pinned: null });
    const onCells = useRef(onCellsChange);
    onCells.current = onCellsChange;
    useEffect(() => {
        const next = docked ? { hovered: hoveredCell, pinned: pinnedCell } : { hovered: null, pinned: null };
        if (sameCells(shown.current, next))
            return;
        shown.current = next;
        onCells.current?.(next);
    }, [docked, hoveredCell, pinnedCell]);
    const hovermode = horizontal ? 'closest' : 'x';
    if (!docked)
        return { hovermode, node: null, place: plot => plot };
    const panel = _jsx(LazyDockPanel, { box: floating ? floatBoxStyle(dock) : dockBoxStyle(dock), floating: floating, data: data, layout: layout, dock: dock, cells: cells, hovered: hovered, pinned: pinnedX === null ? null : cellKey(pinnedX), hoveredCell: hoveredCell, pinnedCell: pinnedCell, hoveredPoints: hoveredPoints, pinnedPoints: pinnedPoints, noHover: noHover, unpin: unpin });
    if (!floating)
        return { customHover: handlers, hovermode, node: panel, place: plot => _jsxs(_Fragment, { children: [plot, panel] }), pinnedCell, ...cells && { pinnedPoints } };
    // (a sticky line at the chart's edge, taking no room, the panel hanging from it over the chart; before the chart for
    // the top, after it for the bottom, the chart in the same place either way. The pointer passes through it all (but
    // the ×) to the chart, so moving toward the panel hovers the chart under it, and sends it to the other side)
    const node = (_jsx("div", { className: "pltly-float", "data-side": side, style: { position: 'sticky', [side]: 0, height: 0, zIndex: 2, pointerEvents: 'none' }, children: _jsx("div", { style: { position: 'absolute', left: 0, right: 0, [side]: 0 }, children: panel }) }));
    const place = (plot) => (_jsxs("div", { className: "pltly-float-wrap", style: { position: 'relative' }, children: [side === 'top' && node, plot, side === 'bottom' && node] }));
    return { customHover: handlers, hovermode, node, place, pinnedCell, ...cells && { pinnedPoints } };
}
