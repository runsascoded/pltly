import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
/**
 * `<SvgPlot>`: renders a `Scene` (see `scene.ts`) as plain SVG, with pltly's legend interactions
 * (hover highlight, click to pin/solo, outside-click dismiss) from the shared interaction core
 * (`src/interaction/`), the same state machine `<Plot>` runs over plotly. Fade/solo styling is
 * declarative: `fadeTargets` overrides are merged into the data before layout, so every state
 * change is one React render (one paint), with no imperative restyles.
 *
 * Size comes from `width`/`height` props, else `layout.width`/`layout.height`, else the container
 * (`ResizeObserver`; height falls back to plotly's default 450 if the container has none).
 *
 * Theming: colors the layout leaves unset render as `var(--pltly-*, <plotly default>)` (see
 * `THEME_VARS`), so e.g. `.dark { --pltly-text: #ddd; --pltly-grid: #333 }` re-themes without a
 * relayout.
 */
import { memo, useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { layoutScene } from './scene';
import { applyStyle, fadeTargets, soloVisibility } from '../interaction/fade';
import { useActiveTrace } from '../interaction/useActiveTrace';
import { useHoverTrace } from '../interaction/useHoverTrace';
import { useOutsideDismiss } from '../interaction/useOutsideDismiss';
import { HoverLayer } from './HoverLayer';
// plotly: src/constants/alignment.ts
const LINE_SPACING = 1.3;
/** plotly: plots/layout_attributes.ts default `height` (used when the container has no height). */
const DEFAULT_HEIGHT = 450;
function useContainerSize(enabled) {
    const ref = useRef(null);
    const [size, setSize] = useState(null);
    useEffect(() => {
        const el = ref.current;
        if (!enabled || !el)
            return;
        const update = (width, height) => setSize(prev => prev && prev.width === width && prev.height === height ? prev : { width, height });
        // Seed synchronously: hidden/background tabs defer `ResizeObserver`
        // callbacks until shown (same reason as `useContainerWidth`).
        const { width, height } = el.getBoundingClientRect();
        if (width > 0)
            update(width, height);
        const ro = new ResizeObserver(entries => {
            const r = entries[0].contentRect;
            update(r.width, r.height);
        });
        ro.observe(el);
        return () => ro.disconnect();
    }, [enabled]);
    return { ref, size };
}
const EMPTY_LAYOUT = {};
/** Pin `layout`'s axes to `scene`'s resolved ranges (plotly's `applyFadeSolo` pins them after a
 *  fade restyle, so e.g. an active-trace bar `width` doesn't re-autorange). */
function pinRanges(layout, scene) {
    return {
        ...layout,
        xaxis: { ...layout.xaxis, range: scene.xaxis.range, autorange: false },
        yaxis: { ...layout.yaxis, range: scene.yaxis.range, autorange: false },
    };
}
export function SvgPlot({ data, layout = EMPTY_LAYOUT, width, height, strict = true, className, style, measureText, onScene, onHover, onUnhover, onClick, disableHoverDismiss = false, disableLegendHover = false, disableSoloTrace = false, disableSoloDismiss = false, soloMode = 'fade', traceNames, soloTrace: soloTraceProp, onSoloTraceChange, externalActiveTrace, onActiveTraceChange, onHoverTraceChange, onResetSolo, fadeOpacity, activeStyle, inactiveStyle, boldWeight = 600, }) {
    const fixedW = width ?? layout.width;
    const fixedH = height ?? layout.height;
    const { ref, size } = useContainerSize(fixedW === undefined || fixedH === undefined);
    const w = fixedW ?? size?.width;
    const h = fixedH ?? (size?.height || DEFAULT_HEIGHT);
    // Interaction state (shared core; same flags/semantics as `<Plot>`)
    const names = useMemo(() => traceNames ?? data.map(d => d.name).filter((n) => !!n), [traceNames, data]);
    const { hoverTrace, over, out } = useHoverTrace(names);
    const { activeTrace, soloTrace, onLegendClick, onLegendDoubleClick, resetSolo } = useActiveTrace(names, hoverTrace, {
        soloTrace: soloTraceProp,
        onSoloTraceChange,
        externalActiveTrace,
        onActiveTraceChange,
        onHoverTraceChange,
    });
    const hoverEnabled = !disableLegendHover || !!onActiveTraceChange || !!onHoverTraceChange;
    const clickEnabled = !disableSoloTrace || !!onActiveTraceChange;
    const fadeEnabled = !(disableLegendHover && disableSoloTrace);
    const boldEnabled = !(disableLegendHover && disableSoloTrace && !onActiveTraceChange && !onHoverTraceChange);
    useOutsideDismiss(!disableSoloDismiss && !(disableSoloTrace && !onActiveTraceChange), () => { resetSolo(); onResetSolo?.(); });
    const scene = useMemo(() => {
        if (!w)
            return null;
        const opts = { width: w, height: h, strict, measureText };
        // 'hide': non-active legend traces → `legendonly`, y autoranges over what's left
        const hide = soloMode === 'hide' && !!activeTrace;
        const baseData = hide ? soloVisibility(data, activeTrace) : data;
        const baseLayout = hide ? { ...layout, yaxis: { ...layout.yaxis, autorange: true, range: undefined } } : layout;
        const base = layoutScene(baseData, baseLayout, opts);
        if (!fadeEnabled || soloMode === 'hide')
            return base;
        const targets = fadeTargets(data, activeTrace, { fadeOpacity, activeStyle, inactiveStyle });
        if (!targets.some(Boolean))
            return base;
        return layoutScene(data.map((t, i) => applyStyle(t, targets[i])), pinRanges(layout, base), opts);
    }, [data, layout, w, h, strict, measureText, soloMode, activeTrace, fadeEnabled, fadeOpacity, activeStyle, inactiveStyle]);
    useEffect(() => { if (scene)
        onScene?.(scene); }, [scene, onScene]);
    const nameOf = useCallback((i) => data[i]?.name, [data]);
    const legendOpts = useMemo(() => ({
        handlers: {
            onMouseOver: hoverEnabled ? (i) => { const n = nameOf(i); if (n)
                over(n); } : undefined,
            onMouseOut: hoverEnabled ? () => out() : undefined,
            onClick: clickEnabled ? (i) => { onLegendClick({ data: data, curveNumber: i }); } : undefined,
            onDoubleClick: () => { onResetSolo?.(); if (clickEnabled)
                onLegendDoubleClick(); },
        },
        fontWeight: (i) => boldEnabled && boldWeight !== 'normal' && soloTrace !== null && nameOf(i) === soloTrace ? boldWeight : undefined,
    }), [hoverEnabled, clickEnabled, boldEnabled, boldWeight, soloTrace, nameOf, over, out, onLegendClick, onLegendDoubleClick, onResetSolo, data]);
    return (_jsx("div", { ref: ref, className: className, style: { width: fixedW ?? '100%', ...style }, children: scene && (_jsx(SceneSvg, { scene: scene, legend: legendOpts, overlay: _jsx(HoverLayer, { scene: scene, data: data, measureText: measureText, onHover: onHover, onUnhover: onUnhover, onClick: onClick, disableDismiss: disableHoverDismiss }) })) }));
}
const crisp = { shapeRendering: 'crispEdges' };
function SegmentLine({ s, stroke, width, dasharray }) {
    return _jsx("line", { x1: s.x1, y1: s.y1, x2: s.x2, y2: s.y2, stroke: stroke, strokeWidth: width, strokeDasharray: dasharray, style: crisp });
}
function Label({ label, font }) {
    const { x, y, anchor, lines, rotate } = label;
    return (_jsx("text", { x: x, y: y, textAnchor: anchor, fontSize: font.size, fill: font.color, fontFamily: font.family, transform: rotate ? `rotate(${rotate.angle},${rotate.cx},${rotate.cy})` : undefined, children: lines.length === 1
            ? lines[0]
            : lines.map((line, i) => _jsx("tspan", { x: x, y: y, dy: `${i * LINE_SPACING}em`, children: line }, i)) }));
}
function AxisLayer({ axis }) {
    const { tickMarks, line, title } = axis;
    return (_jsxs("g", { className: `pltly-${axis.letter}axis`, "data-range": axis.range.join(','), children: [line && _jsx(SegmentLine, { s: line.segment, stroke: line.color, width: line.width }), tickMarks && tickMarks.segments.map((s, i) => _jsx(SegmentLine, { s: s, stroke: tickMarks.color, width: tickMarks.width }, i)), axis.font && axis.ticks.map((t, i) => t.label && _jsx(Label, { label: t.label, font: axis.font }, i)), title && (_jsx("text", { x: title.x, y: title.y, textAnchor: "middle", fontSize: title.font.size, fill: title.font.color, fontFamily: title.font.family, transform: title.rotate ? `rotate(${title.rotate},${title.x},${title.y})` : undefined, children: title.lines.length === 1
                    ? title.lines[0]
                    : title.lines.map((l, i) => _jsx("tspan", { x: title.x, y: title.y, dy: `${i * LINE_SPACING}em`, children: l }, i)) }))] }));
}
/** `layout.title`: plotly's `<text dy>`; multi-line titles as `<tspan>`s (their `dy` wins on line 1). */
function MainTitle({ title }) {
    const { x, y, dy, anchor, font, lines } = title;
    return (_jsx("text", { className: "pltly-title", x: x, y: y, dy: `${dy}em`, textAnchor: anchor, fontSize: font.size, fill: font.color, fontFamily: font.family, style: { whiteSpace: 'pre' }, children: lines.length === 1
            ? lines[0]
            : lines.map((l, i) => _jsx("tspan", { x: x, y: y, dy: `${i * LINE_SPACING}em`, children: l }, i)) }));
}
function LegendItem({ item, font, opts }) {
    const { line, marker, bar, text, hit } = item;
    const h = opts?.handlers;
    const weight = opts?.fontWeight?.(item.trace);
    return (_jsxs("g", { className: "pltly-legend-item", "data-trace": item.trace, opacity: item.opacity === 1 ? undefined : item.opacity, onMouseOver: h?.onMouseOver && (() => h.onMouseOver(item.trace)), onMouseOut: h?.onMouseOut && (() => h.onMouseOut(item.trace)), onClick: h?.onClick && (() => h.onClick(item.trace)), onDoubleClick: h?.onDoubleClick && (() => h.onDoubleClick(item.trace)), children: [_jsxs("g", { className: "pltly-legend-symbol", opacity: item.symbolOpacity === 1 ? undefined : item.symbolOpacity, children: [line && _jsx("line", { x1: line.x1, y1: line.y, x2: line.x2, y2: line.y, stroke: line.color, strokeWidth: line.width, strokeDasharray: line.dasharray || undefined }), bar && _jsx("rect", { x: bar.x, y: bar.y, width: bar.width, height: bar.height, fill: bar.fill, stroke: bar.stroke ?? undefined, strokeWidth: bar.stroke ? bar.strokeWidth : undefined }), marker && _jsx("circle", { cx: marker.x, cy: marker.y, r: marker.r, fill: marker.color })] }), _jsx("text", { x: text.x, y: text.y, textAnchor: "start", fontSize: font.size, fill: font.color, fontFamily: font.family, fontWeight: weight, style: { whiteSpace: 'pre' }, children: text.lines.length === 1
                    ? text.lines[0]
                    : text.lines.map((l, i) => _jsx("tspan", { x: text.x, y: text.y, dy: `${i * LINE_SPACING}em`, children: l }, i)) }), _jsx("rect", { className: "pltly-legend-hit", x: hit.x, y: hit.y, width: hit.width, height: hit.height, fill: "transparent", pointerEvents: "all", style: { cursor: 'pointer' } })] }));
}
function LegendLayer({ legend, opts }) {
    const { bg } = legend;
    return (_jsxs("g", { className: "pltly-legend", children: [_jsx("rect", { className: "pltly-legend-bg", x: bg.x, y: bg.y, width: bg.width, height: bg.height, fill: bg.fill, stroke: bg.strokeWidth ? bg.stroke : undefined, strokeWidth: bg.strokeWidth || undefined, style: crisp }), legend.items.map(item => _jsx(LegendItem, { item: item, font: legend.font, opts: opts }, item.trace))] }));
}
/**
 * Renders a precomputed `Scene` (exported for callers that run `layoutScene` themselves). `overlay`
 * draws on top (`<SvgPlot>`'s hover layer, which keeps its own pointer state so moves don't re-render
 * the marks).
 */
export const SceneSvg = memo(function SceneSvg({ scene, legend: legendOpts, overlay }) {
    const clipId = `pltly-clip-${useId().replace(/:/g, '')}`;
    const { plot, xaxis, yaxis } = scene;
    const marks = [];
    for (const bar of scene.bars) {
        marks.push(_jsx("g", { className: "pltly-bars", "data-trace": bar.trace, opacity: bar.opacity === 1 ? undefined : bar.opacity, stroke: bar.line.width ? bar.line.color : undefined, strokeWidth: bar.line.width || undefined, children: bar.rects.map(r => _jsx("rect", { x: r.x, y: r.y, width: r.width, height: r.height, fill: r.fill }, r.i)) }, `b${bar.trace}`));
    }
    for (const sc of scene.scatters) {
        const { line, markers } = sc;
        marks.push(_jsxs("g", { className: "pltly-scatter", "data-trace": sc.trace, opacity: sc.opacity === 1 ? undefined : sc.opacity, children: [line && line.segments.map((seg, i) => (_jsx("polyline", { points: seg.map(([x, y]) => `${x},${y}`).join(' '), fill: "none", stroke: line.color, strokeWidth: line.width, strokeDasharray: line.dasharray || undefined, strokeLinejoin: "round" }, i))), markers && markers.points.map(p => _jsx("circle", { cx: p.x, cy: p.y, r: markers.r, fill: markers.color }, p.i))] }, `s${sc.trace}`));
    }
    const gridLayer = (axis) => axis.grid && (_jsx("g", { className: `pltly-${axis.letter}grid`, children: axis.grid.segments.map((s, i) => _jsx(SegmentLine, { s: s, stroke: axis.grid.color, width: axis.grid.width }, i)) }));
    const zeroLayer = (axis) => axis.zeroline && (_jsx(SegmentLine, { s: axis.zeroline.segment, stroke: axis.zeroline.color, width: axis.zeroline.width }));
    return (_jsxs("svg", { className: "pltly-svg", width: scene.width, height: scene.height, viewBox: `0 0 ${scene.width} ${scene.height}`, fontFamily: scene.font.family, style: { display: 'block', overflow: 'visible' }, children: [_jsx("defs", { children: _jsx("clipPath", { id: clipId, children: _jsx("rect", { x: plot.x, y: plot.y, width: plot.width, height: plot.height }) }) }), _jsx("rect", { className: "pltly-paper", width: scene.width, height: scene.height, fill: scene.paperBg }), _jsx("rect", { className: "pltly-plot-bg", x: plot.x, y: plot.y, width: plot.width, height: plot.height, fill: scene.plotBg }), gridLayer(xaxis), gridLayer(yaxis), zeroLayer(xaxis), zeroLayer(yaxis), _jsx("g", { clipPath: `url(#${clipId})`, children: marks }), _jsx(AxisLayer, { axis: xaxis }), _jsx(AxisLayer, { axis: yaxis }), scene.title && _jsx(MainTitle, { title: scene.title }), scene.legend && _jsx(LegendLayer, { legend: scene.legend, opts: legendOpts }), overlay] }));
});
