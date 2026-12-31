import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
/** `<PieChart>`: draws a `pieLayout`, and makes its wedges and legend rows pickable: hovering one (with a mouse or
 *  keyboard focus) makes it active, a click or tap pins it, and a click or tap anywhere else (but a control on the
 *  page: `keepsPin`) unpins it; arrow keys step through them. The active wedge pulls out, the others fade, and a
 *  donut's middle shows its details (a pie with no hole or legend: a tip by the wedge). */
import { useEffect, useState, useSyncExternalStore } from 'react';
import { fmtNum, fmtPct } from '../core/fmt.js';
import { DEFAULT_FADE_OPACITY } from '../interaction/fade.js';
import { useHoverTrace } from '../interaction/useHoverTrace.js';
import { useOutsideDismiss } from '../interaction/useOutsideDismiss.js';
import { useSoloTrace } from '../react/useSoloTrace.js';
import { contrast } from '../core/color.js';
import { defaultMeasureText, getFontsVersion, serverFontsVersion, subscribeFonts } from '../core/measure.js';
import { useContainerWidth } from '../react/useContainerWidth.js';
import { midAngle, PIE_FONT, pieLayout, pieTip, polar, SWATCH, TIP_PAD, wedgePath } from './pie.js';
const TEXT = 'var(--pltly-text, #444)';
const PAPER = 'var(--pltly-paper-bg, #fff)';
/** Inactive slices' legend rows and outside labels stay readable. */
const TEXT_FADE = 0.5;
/** A pie's wedges, labels and legend, with hover / focus / pin; `width` (else its container's) × `height` px (else as
 *  tall as it needs, with a `radius`). */
export function PieChart(props) {
    const { ref, width } = useContainerWidth();
    if (props.width !== undefined)
        return _jsx(PieSvg, { ...props, width: props.width });
    return _jsx("div", { ref: ref, className: "pltly-pie-box", style: { width: '100%' }, children: width > 0 && _jsx(PieSvg, { ...props, width: width }) });
}
function PieSvg(props) {
    const { slices, width, height, measureText, pinned: pinnedProp, onPinnedChange, onActiveChange, fadeOpacity = DEFAULT_FADE_OPACITY, pull = 6, color = TEXT, center: centerProp, tip: tipProp, className, style, 'aria-label': ariaLabel, ...opts } = props;
    const font = { ...PIE_FONT, ...props.font };
    // (a font that loads after the first layout: drawn again, its text measured afresh)
    useSyncExternalStore(subscribeFonts, getFontsVersion, serverFontsVersion);
    const measure = measureText ?? defaultMeasureText();
    const L = pieLayout(slices, { ...opts, width, height, font, measure });
    const valueOf = (w) => opts.legendValue ? opts.legendValue(w) : fmtNum(w.value);
    const details = (w) => [w.label, `${valueOf(w)} · ${fmtPct(w.frac)}`];
    const center = centerProp ?? ((w, total) => w ? details(w) : [fmtNum(total), 'Total']);
    const tipLines = typeof tipProp === 'function' ? tipProp : (tipProp ?? (L.r0 === 0 && !L.legend)) ? details : null;
    const names = L.wedges.map(w => w.label);
    const { hoverTrace, over, out } = useHoverTrace(names);
    const [pinnedState, setPinnedState] = useState(null);
    const pinned = pinnedProp !== undefined ? pinnedProp : pinnedState;
    const setPinned = (label) => {
        if (pinnedProp === undefined)
            setPinnedState(label);
        onPinnedChange?.(label);
    };
    // unpinning (a click on the pinned wedge, a click elsewhere, Escape) suppresses that wedge's hover until the pointer
    // leaves it, so letting go shows at once
    const { activeTrace: active, onLegendClick, resetSolo } = useSoloTrace(names, hoverTrace, {
        controlledSolo: pinned !== null && names.includes(pinned) ? pinned : null,
        onControlledSoloChange: setPinned,
    });
    useEffect(() => { onActiveChange?.(active); }, [active, onActiveChange]);
    useOutsideDismiss(pinned !== null, resetSolo);
    // One tab stop among the wedges, and one among the legend rows: the pinned slice's, else the last focused, else the
    // first. Arrow keys step from there.
    const [focused, setFocused] = useState(null);
    const tabStop = [pinned, focused].find(l => l !== null && names.includes(l)) ?? names[0];
    const toggle = (label) => onLegendClick({ data: [{ name: label }], curveNumber: 0 });
    const pick = (label) => ({
        'data-pltly-keep-pin': '',
        role: 'button',
        tabIndex: label === tabStop ? 0 : -1,
        'aria-pressed': pinned === label,
        onPointerEnter: (e) => { if (e.pointerType === 'mouse')
            over(label); },
        onPointerLeave: (e) => { if (e.pointerType === 'mouse')
            out(); },
        onFocus: () => { setFocused(label); over(label); },
        onBlur: out,
        onClick: () => toggle(label),
        onKeyDown: (e) => {
            if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                toggle(label);
                return;
            }
            const step = STEPS[e.key];
            if (step === undefined)
                return;
            e.preventDefault();
            // The next wedge clockwise (or the next legend row down), and round; Home and End: the first and last. A pin
            // moves along with it.
            const items = Array.from(e.currentTarget.parentElement.children).filter(el => el.hasAttribute('data-label'));
            const n = items.length;
            const i = items.indexOf(e.currentTarget);
            const next = items[step === 'first' ? 0 : step === 'last' ? n - 1 : (i + step + n) % n];
            next.focus();
            if (pinned !== null)
                setPinned(next.getAttribute('data-label'));
        },
    });
    const opacityOf = (w, faded) => active === null || active === w.label ? 1 : faded;
    const activeIndex = L.wedges.findIndex(w => w.label === active);
    const activeWedge = L.wedges[activeIndex] ?? null;
    const tip = activeWedge && tipLines ? pieTip(L, activeIndex, tipLines(activeWedge, L.total), { measure, pull }) : null;
    const lh = L.lineHeight;
    const lineY = (y, n, i) => y - (n - 1) * lh / 2 + i * lh;
    const transition = 'opacity 0.15s, transform 0.15s';
    return (_jsxs("svg", { xmlns: "http://www.w3.org/2000/svg", width: L.width, height: L.height, viewBox: `0 0 ${L.width} ${L.height}`, className: ['pltly-pie', className].filter(Boolean).join(' '), role: "group", "aria-label": ariaLabel, fontFamily: font.family, fontSize: font.size, textRendering: "geometricPrecision", style: style, children: [_jsxs("g", { transform: `translate(${L.cx},${L.cy})`, children: [L.wedges.map(w => {
                        const [px, py] = polar(pull, midAngle(w));
                        return (_jsx("path", { className: "pltly-pie-wedge", "data-label": w.label, d: wedgePath(L.r0, L.r, w.a0, w.a1), fill: w.color, stroke: PAPER, strokeWidth: 1, opacity: opacityOf(w, fadeOpacity), transform: active === w.label ? `translate(${round2(px)},${round2(py)})` : undefined, "aria-label": `${w.label}: ${valueOf(w)} (${fmtPct(w.frac)})`, style: { transition, cursor: 'pointer', outline: 'none' }, ...pick(w.label) }, w.label));
                    }), L.labels.map(l => {
                        const w = L.wedges[l.wedge];
                        const [px, py] = active === w.label ? polar(pull, midAngle(w)) : [0, 0];
                        return (_jsxs("g", { className: "pltly-pie-label", opacity: opacityOf(w, l.inside ? fadeOpacity : TEXT_FADE), pointerEvents: "none", transform: px || py ? `translate(${round2(px)},${round2(py)})` : undefined, style: { transition }, children: [l.leader && _jsx("polyline", { points: l.leader.map(p => p.map(round2).join(',')).join(' '), fill: "none", stroke: color, strokeOpacity: 0.5 }), !(tip && l.wedge === activeIndex && !l.inside) && (_jsx("text", { x: round2(l.x), textAnchor: l.anchor, dominantBaseline: "central", fill: l.inside ? contrast(w.color) : color, children: l.lines.map((line, i) => _jsx("tspan", { x: round2(l.x), y: round2(lineY(l.y, l.lines.length, i)), children: line }, i)) }))] }, w.label));
                    }), L.r0 > 0 && L.wedges.length > 0 && (_jsx("text", { className: "pltly-pie-center", textAnchor: "middle", dominantBaseline: "central", fill: color, pointerEvents: "none", children: center(activeWedge, L.total).map((line, i, lines) => (_jsx("tspan", { x: 0, y: round2(lineY(0, lines.length, i)), fontWeight: i === 0 ? 600 : undefined, children: line }, i))) }))] }), L.legend && (_jsx("g", { className: "pltly-pie-legend", children: L.legend.rows.map(row => {
                    const w = L.wedges[row.wedge];
                    const lg = L.legend;
                    return (_jsxs("g", { className: "pltly-pie-legend-row", "data-label": w.label, opacity: opacityOf(w, TEXT_FADE), fontWeight: active === w.label ? 'bold' : undefined, style: { transition, cursor: 'pointer', outline: 'none' }, "aria-label": `${w.label}: ${row.value} (${row.pct})`, ...pick(w.label), children: [_jsx("rect", { x: lg.x, y: round2(row.y - lg.rowHeight / 2), width: lg.width, height: lg.rowHeight, fill: "transparent" }), _jsx("rect", { x: lg.swatch, y: round2(row.y - SWATCH / 2), width: SWATCH, height: SWATCH, rx: 2, fill: w.color }), _jsx("text", { x: lg.label, y: round2(row.y), dominantBaseline: "central", fill: color, children: w.label }), _jsx("text", { x: round2(lg.value), y: round2(row.y), dominantBaseline: "central", textAnchor: "end", fill: color, children: row.value }), _jsx("text", { x: round2(lg.pct), y: round2(row.y), dominantBaseline: "central", textAnchor: "end", fill: color, fillOpacity: 0.7, children: row.pct })] }, w.label));
                }) })), tip && (_jsxs("g", { className: "pltly-pie-tip", pointerEvents: "none", "aria-hidden": true, children: [_jsx("rect", { x: round2(tip.x), y: round2(tip.y), width: round2(tip.width), height: round2(tip.height), rx: 3, fill: PAPER, stroke: activeWedge.color, strokeWidth: 1 }), _jsx("text", { dominantBaseline: "central", fill: color, children: tip.lines.map((line, i) => (_jsx("tspan", { x: round2(tip.x + TIP_PAD[0]), y: round2(tip.y + TIP_PAD[1] + (i + 0.5) * lh), fontWeight: i === 0 ? 'bold' : undefined, children: line }, i))) })] }))] }));
}
/** Arrow keys (and Home / End): how far they step through the wedges, or legend rows. */
const STEPS = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1, Home: 'first', End: 'last' };
const round2 = (v) => Math.round(v * 100) / 100 || 0;
