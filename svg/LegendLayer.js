import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
/** Renders the legend, and scrolls it when it's taller than `maxheight`. */
import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { SHOW_ALL_TRACE } from './legend.js';
import { useMatchMedia } from '../react/useMatchMedia.js';
import { BarSwatch } from './PatternFill.js';
import { TextAt, TextLines } from './TextLines.js';
import { symbolPath } from './symbols.js';
const { max, min } = Math;
// plotly: components/legend/constants.ts
const SCROLLBAR_COLOR = '#808BA4';
const IDLE = { hovered: false, pinned: false, active: false, dimmed: false };
/** A hovered hit region's tint (the legend's text color), when a click on it does something */
const HOVER_TINT = 0.14;
/** A hit region's least height on a touch screen (a coarse pointer), px */
export const TOUCH_HIT = 24;
/** Arrow keys (and Home / End): how far they step through the items */
const STEPS = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1, Home: 'first', End: 'last' };
/** A hollow swatch's outline, px */
const HOLLOW_STROKE = 1.5;
/** A marker: a `<circle>`, or the symbol's path (`symbolPath`) at the point. */
export function MarkerShape({ symbol, x, y, r, fill, opacity, stroke, strokeWidth, className }) {
    const style = {
        className,
        fill,
        opacity: opacity === 1 ? undefined : opacity,
        stroke: strokeWidth ? stroke : undefined,
        strokeWidth: strokeWidth || undefined,
    };
    const d = symbolPath(symbol, r);
    return d === null ? _jsx("circle", { cx: x, cy: y, r: r, ...style }) : _jsx("path", { transform: `translate(${x},${y})`, d: d, ...style });
}
/** A legend item's symbol, drawn as plotly layers it: fill, line, bar, marker, "Aa" (also in the unified hover box).
 *  `hollow` (a trace toggled off): outlines in its colors, a line dotted. */
export function SymbolShapes({ symbol, hollow }) {
    const { fill, line, marker, bar, sample } = symbol;
    if (hollow) {
        const w = HOLLOW_STROKE;
        return (_jsxs("g", { className: "pltly-legend-hollow", children: [fill && _jsx("rect", { x: fill.x + w / 2, y: fill.y + w / 2, width: max(fill.width - w, 0), height: max(fill.height - w, 0), fill: "none", stroke: fill.color, strokeWidth: w }), line && _jsx("line", { x1: line.x1, y1: line.y, x2: line.x2, y2: line.y, stroke: line.color, strokeWidth: max(min(line.width, 2), 1), strokeDasharray: "1 3", strokeLinecap: "round" }), bar && _jsx("rect", { x: bar.x + w / 2, y: bar.y + w / 2, width: max(bar.width - w, 0), height: max(bar.height - w, 0), fill: "none", stroke: bar.fill, strokeWidth: w }), marker && _jsx(MarkerShape, { symbol: marker.symbol, x: marker.x, y: marker.y, r: max(marker.r - w / 2, 1), fill: "none", opacity: 1, stroke: marker.color, strokeWidth: w }), sample && _jsx(TextAt, { t: sample, className: "pltly-text-sample" })] }));
    }
    return (_jsxs(_Fragment, { children: [fill && _jsx("rect", { className: "pltly-fill-swatch", x: fill.x, y: fill.y, width: fill.width, height: fill.height, fill: fill.color }), line && _jsx("line", { x1: line.x1, y1: line.y, x2: line.x2, y2: line.y, stroke: line.color, strokeWidth: line.width, strokeDasharray: line.dasharray || undefined }), bar && _jsx(BarSwatch, { bar: bar }), marker && _jsx(MarkerShape, { symbol: marker.symbol, x: marker.x, y: marker.y, r: marker.r, fill: marker.color, opacity: marker.opacity, stroke: marker.lineColor, strokeWidth: marker.lineWidth }), sample && _jsx(TextAt, { t: sample, className: "pltly-text-sample" })] }));
}
function LegendItem({ item, font, opts, focus, minHit }) {
    const { text, custom } = item;
    const grow = max(0, (minHit - item.hit.height) / 2);
    const hit = { ...item.hit, y: item.hit.y - grow, height: item.hit.height + 2 * grow };
    const h = opts?.handlers;
    const weight = opts?.fontWeight?.(item.trace);
    const pinned = !!opts?.pinned?.(item.trace);
    const all = item.trace === SHOW_ALL_TRACE;
    const split = !!opts?.split && !custom && !all;
    /** A hit region's events, for its part */
    const on = (target) => ({
        onMouseOver: h?.onMouseOver && (() => h.onMouseOver(item.trace, target)),
        onMouseOut: h?.onMouseOut && (() => h.onMouseOut(item.trace, target)),
        onClick: h?.onClick && (() => h.onClick(item.trace, target)),
    });
    // the swatch's region runs to just before the text (flipped, from just after it)
    const edge = item.flipped?.edge ?? min(max(text.x - 2, hit.x), hit.x + hit.width);
    const [swatchX, swatchW, labelX, labelW] = item.flipped
        ? [edge, hit.x + hit.width - edge, hit.x, edge - hit.x]
        : [hit.x, edge - hit.x, edge, hit.x + hit.width - edge];
    // the part a click would hit, tinted while the pointer's over it (a finger: while it's down; it leaves as it lifts)
    const [hot, setHot] = useState(null);
    const hitClass = (target) => `pltly-legend-hit${split ? ` pltly-legend-${target}-hit` : ''}${hot === target ? ' pltly-legend-hit--hover' : ''}`;
    const hitProps = (target) => {
        const lit = hot === target && !custom && !!opts?.clickable?.(item.trace, target);
        return {
            fill: lit ? font.color : 'transparent',
            ...lit && { fillOpacity: HOVER_TINT, rx: 3 },
            pointerEvents: 'all',
            style: { cursor: 'pointer' },
            onPointerEnter: () => setHot(target),
            onPointerLeave: () => setHot(null),
        };
    };
    // The keyboard: focus hovers the label (keyboard focus only: a click focuses the item too, and the pointer has
    // hovered its part), Enter / Space click it, Shift+Enter / Space the swatch; arrows, Home and End step; Escape
    // leaves
    const aria = all ? {} : opts?.aria ? opts.aria(item.trace) : { pressed: pinned };
    const keys = focus && {
        role: 'button',
        tabIndex: focus.tabStop ? 0 : -1,
        'aria-pressed': aria.pressed,
        'aria-label': aria.hidden ? `${item.name}, hidden` : item.name,
        'aria-description': all ? undefined : opts?.description?.(item.trace),
        style: { outline: 'none' },
        onFocus: (e) => { if (e.currentTarget.matches(':focus-visible'))
            focus.onFocus(item.trace); },
        onBlur: () => { if (focus.ring)
            focus.onBlur(item.trace); },
        onKeyDown: (e) => {
            if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                h?.onClick?.(item.trace, e.shiftKey ? 'swatch' : 'label');
                return;
            }
            if (e.key === 'Escape') {
                e.currentTarget.blur();
                return;
            }
            const step = STEPS[e.key];
            if (step === undefined)
                return;
            e.preventDefault();
            const items = Array.from(e.currentTarget.parentElement.querySelectorAll(':scope > .pltly-legend-item[tabindex]'));
            const n = items.length;
            const i = items.indexOf(e.currentTarget);
            items[step === 'first' ? 0 : step === 'last' ? n - 1 : (i + step + n) % n].focus();
        },
    };
    return (_jsxs("g", { className: [
            'pltly-legend-item',
            pinned && 'pltly-legend-item--pinned',
            all && 'pltly-legend-all',
        ].filter(Boolean).join(' '), "data-trace": item.trace, "data-name": item.name, opacity: item.opacity === 1 ? undefined : item.opacity, ...!split && on('label'), onDoubleClick: h?.onDoubleClick && !all ? () => h.onDoubleClick(item.trace) : undefined, ...keys, children: [pinned && opts?.pinBox && !custom && (_jsx("rect", { className: "pltly-legend-pin", x: item.hit.x, y: item.hit.y, width: item.hit.width, height: item.hit.height, rx: 3, fill: font.color, fillOpacity: 0.1, stroke: font.color, strokeOpacity: 0.4, pointerEvents: "none" })), focus?.ring && (_jsx("rect", { className: "pltly-legend-focus", x: item.hit.x - 1, y: item.hit.y - 1, width: item.hit.width + 2, height: item.hit.height + 2, rx: 4, fill: "none", stroke: font.color, strokeWidth: 1.5, strokeOpacity: 0.8, pointerEvents: "none" })), custom
                ? (_jsx("g", { className: "pltly-legend-custom", transform: `translate(${custom.x},${custom.y})`, children: opts?.renderItem?.(custom.entry, opts.itemState?.(item.trace) ?? IDLE) }))
                : (_jsxs(_Fragment, { children: [_jsx("g", { className: "pltly-legend-symbol", opacity: item.symbolOpacity === 1 ? undefined : item.symbolOpacity, children: _jsx(SymbolShapes, { symbol: item, hollow: opts?.hollow?.(item.trace) }) }), _jsx("text", { x: text.x, y: text.y, textAnchor: "start", fontSize: font.size, fill: font.color, fontFamily: font.family, fontWeight: weight, style: { whiteSpace: 'pre' }, children: _jsx(TextLines, { lines: text.lines, x: text.x, y: text.y }) })] })), split
                ? (_jsxs(_Fragment, { children: [_jsx("rect", { className: hitClass('swatch'), x: swatchX, y: hit.y, width: swatchW, height: hit.height, ...hitProps('swatch'), ...on('swatch') }), _jsx("rect", { className: hitClass('label'), x: labelX, y: hit.y, width: labelW, height: hit.height, ...hitProps('label'), ...on('label') })] }))
                : _jsx("rect", { className: hitClass('label'), x: hit.x, y: hit.y, width: hit.width, height: hit.height, ...hitProps('label') })] }));
}
/**
 * Wheel, touch drag, and scrollbar drag. Past either end, wheel and touch go on to scroll the page.
 * (Unlike plotly, the items follow the wheel and finger 1:1; plotly scales by the scrollbar's travel.)
 */
function useLegendScroll(maxTop, barMax, startAtEnd) {
    const ref = useRef(null);
    // `null` until scrolled by hand: at the start, or the end (`scrollstart: 'end'`), as the legend changes
    const [scrolled, setScrolled] = useState(null);
    const top = scrolled === null ? (startAtEnd ? maxTop : 0) : min(scrolled, maxTop);
    const topRef = useRef(top);
    topRef.current = top;
    useEffect(() => {
        const el = ref.current;
        if (!el || !maxTop)
            return;
        /** Whether there was anywhere to scroll. */
        const scrollTo = (to) => {
            const next = max(0, min(to, maxTop));
            if (next === topRef.current)
                return false;
            topRef.current = next;
            setScrolled(next);
            return true;
        };
        const onWheel = (e) => {
            if (scrollTo(topRef.current + e.deltaY * (e.deltaMode === WheelEvent.DOM_DELTA_LINE ? 16 : 1)))
                e.preventDefault();
        };
        let touchY = null;
        let scrolling = false;
        const onTouchStart = (e) => {
            touchY = e.touches.length === 1 ? e.touches[0].clientY : null;
            scrolling = false;
        };
        const onTouchMove = (e) => {
            if (touchY === null)
                return;
            const { clientY } = e.touches[0];
            scrolling = scrollTo(topRef.current + touchY - clientY) || scrolling;
            touchY = clientY;
            // (once it's ours, the browser can't take the gesture over mid-way)
            if (scrolling)
                e.preventDefault();
        };
        el.addEventListener('wheel', onWheel, { passive: false });
        el.addEventListener('touchstart', onTouchStart, { passive: true });
        el.addEventListener('touchmove', onTouchMove, { passive: false });
        return () => {
            el.removeEventListener('wheel', onWheel);
            el.removeEventListener('touchstart', onTouchStart);
            el.removeEventListener('touchmove', onTouchMove);
        };
    }, [maxTop]);
    /** Scrolls an item (`y0`–`y1`, in the items' coordinates) into the clip (`c0`–`c1`): the least it takes, but the first
     *  and last items to either end */
    const reveal = useCallback((y0, y1, c0, c1, end) => {
        const t = topRef.current;
        const to = end === 'first' ? 0 : end === 'last' ? maxTop : y0 - t < c0 ? y0 - c0 : y1 - t > c1 ? y1 - c1 : t;
        if (to !== t)
            setScrolled(max(0, min(to, maxTop)));
    }, [maxTop]);
    const drag = useRef(null);
    const bar = {
        onPointerDown: (e) => {
            if (e.pointerType === 'touch')
                return;
            e.preventDefault();
            e.currentTarget.setPointerCapture(e.pointerId);
            drag.current = { y: e.clientY, top: topRef.current };
        },
        onPointerMove: (e) => {
            if (drag.current)
                setScrolled(max(0, min(drag.current.top + (e.clientY - drag.current.y) * maxTop / barMax, maxTop)));
        },
        onPointerUp: () => { drag.current = null; },
        onPointerCancel: () => { drag.current = null; },
    };
    return { ref, top, bar, reveal };
}
export function LegendLayer({ legend, opts }) {
    const { bg, scroll } = legend;
    const clipId = `pltly-legend-${useId().replace(/:/g, '')}`;
    const { ref, top, bar, reveal } = useLegendScroll(scroll?.max ?? 0, scroll?.barMax ?? 0, scroll?.startAtEnd ?? false);
    const h = opts?.handlers;
    const interactive = !!(h?.onClick || h?.onMouseOver);
    const minHit = useMatchMedia('(pointer: coarse)') && interactive ? TOUCH_HIT : 0;
    // One tab stop: the pinned item's, else the last focused, else the first. `ring`: the item keyboard focus is on
    const [focused, setFocused] = useState(null);
    const [ring, setRing] = useState(null);
    const traces = legend.items.map(i => i.trace);
    const tabStop = [traces.find(t => opts?.pinned?.(t)), focused].find(t => t !== undefined && t !== null && traces.includes(t)) ?? traces[0];
    const onFocus = (trace) => {
        setFocused(trace);
        setRing(trace);
        const k = legend.items.findIndex(i => i.trace === trace);
        const item = legend.items[k];
        const end = k === 0 ? 'first' : k === legend.items.length - 1 ? 'last' : undefined;
        if (scroll && item)
            reveal(item.hit.y, item.hit.y + item.hit.height, scroll.clip.y, scroll.clip.y + scroll.clip.height, end);
        h?.onMouseOver?.(trace, 'label');
    };
    const onBlur = (trace) => {
        setRing(r => r === trace ? null : r);
        h?.onMouseOut?.(trace, 'label');
    };
    const items = legend.items.map(item => (_jsx(LegendItem, { item: item, font: legend.font, opts: opts, minHit: minHit, focus: interactive ? { tabStop: item.trace === tabStop, ring: ring === item.trace, onFocus, onBlur } : undefined }, item.trace)));
    return (_jsxs("g", { ref: ref, className: "pltly-legend", children: [_jsx("rect", { className: "pltly-legend-bg", x: bg.x, y: bg.y, width: bg.width, height: bg.height, fill: bg.fill, stroke: bg.strokeWidth ? bg.stroke : undefined, strokeWidth: bg.strokeWidth || undefined, shapeRendering: "crispEdges", pointerEvents: scroll ? 'all' : undefined }), legend.items.some(i => i.pole) && (
            // (`placement: 'x'`: each item's line to its x, under the items)
            _jsx("g", { className: "pltly-legend-poles", pointerEvents: "none", children: legend.items.map(({ trace, pole, opacity }) => pole && (_jsx("line", { className: "pltly-legend-pole", "data-trace": trace, x1: pole.x, x2: pole.x, y1: pole.y1, y2: pole.y2, stroke: pole.color, strokeWidth: 1, opacity: opacity === 1 ? undefined : opacity, shapeRendering: "crispEdges" }, trace))) })), scroll
                ? (_jsxs(_Fragment, { children: [_jsx("defs", { children: _jsx("clipPath", { id: clipId, children: _jsx("rect", { x: scroll.clip.x, y: scroll.clip.y, width: scroll.clip.width, height: scroll.clip.height }) }) }), _jsx("g", { clipPath: `url(#${clipId})`, children: _jsx("g", { className: "pltly-legend-items", transform: `translate(0,${-top})`, children: items }) }), _jsx("rect", { className: "pltly-legend-scrollbar", x: scroll.bar.x, y: scroll.bar.y + top * scroll.barMax / scroll.max, width: scroll.bar.width, height: scroll.bar.height, rx: 3, fill: SCROLLBAR_COLOR, "data-pltly-keep-pin": "", ...bar })] }))
                : items] }));
}
