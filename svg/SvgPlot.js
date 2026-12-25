import { jsx as _jsx, Fragment as _Fragment, jsxs as _jsxs } from "react/jsx-runtime";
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
import { yAxisIdOf } from './schema.js';
import { layoutRange, layoutScene, marksInOrder } from './scene.js';
import { applyStyle, fadeTargets, soloEmptiedYAxes, soloVisibility, traceActivity } from '../interaction/fade.js';
import { useActiveTrace } from '../interaction/useActiveTrace.js';
import { useHoverTrace } from '../interaction/useHoverTrace.js';
import { useOutsideDismiss } from '../interaction/useOutsideDismiss.js';
import { AnnotationLayer } from './AnnotationLayer.js';
import { HoverLayer } from './HoverLayer.js';
import { LegendLayer, MarkerShape } from './LegendLayer.js';
import { PatternDef } from './PatternFill.js';
import { TextAt, TextLines } from './TextLines.js';
import { zoomCorners, zoomboxPath } from './pan.js';
import { usePan } from './usePan.js';
import { BACKGROUND, DEFAULT_LINE, luminance } from './color.js';
import { recordFigure, SVG_PLOT_CLASS } from './figure.js';
import { ErrorFrame, PlotErrorBoundary } from './PlotErrorBoundary.js';
import { errorReporter } from '../core/errors.js';
import { withXRange, xRangeKey } from '../core/x-range.js';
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
const NO_TRACES = [];
/** Pin `layout`'s axes to `scene`'s resolved ranges (plotly's `applyFadeSolo` pins them after a
 *  fade restyle, so e.g. an active-trace bar `width` doesn't re-autorange). */
function pinRanges(layout, scene) {
    return {
        ...layout,
        xaxis: { ...layout.xaxis, range: layoutRange(scene.xaxis), autorange: false },
        yaxis: { ...layout.yaxis, range: layoutRange(scene.yaxis), autorange: false },
        ...(scene.yaxis2 && { yaxis2: { ...layout.yaxis2, range: layoutRange(scene.yaxis2), autorange: false } }),
    };
}
export function SvgPlot(props) {
    const { onError, errorFallback, onScene, data, layout = EMPTY_LAYOUT, width, height, strict, measureText, legendItem, className, style } = props;
    const [errors] = useState(errorReporter);
    const drew = useCallback((scene) => { errors.clear(); onScene?.(scene); }, [errors, onScene]);
    if (onError === false)
        return _jsx(SvgPlotView, { ...props });
    return (_jsx(PlotErrorBoundary, { onError: onError, reporter: errors, resetKeys: [data, layout, xRangeKey(props.xRange), width, height, strict, measureText, legendItem], fallback: error => (_jsx(ErrorFrame, { error: error, fallback: errorFallback, font: layout.font, className: className ? `${SVG_PLOT_CLASS} ${className}` : SVG_PLOT_CLASS, width: width ?? layout.width, height: height ?? layout.height, style: style })), children: _jsx(SvgPlotView, { ...props, onScene: drew }) }));
}
function SvgPlotView({ data, layout = EMPTY_LAYOUT, width, height, strict = true, className, style, measureText, legendItem, onScene, onHover, onUnhover, onClick, onClickAnnotation, onHoverAnnotation, onUnhoverAnnotation, disableHoverDismiss = false, unifiedHoverY, disableLegendHover = false, disableSoloTrace = false, disableSoloDismiss = false, soloMode = 'fade', traceNames, soloTrace: soloTraceProp, onSoloTraceChange, externalActiveTrace, onActiveTraceChange, onHoverTraceChange, onResetSolo, fadeOpacity, activeStyle, inactiveStyle, boldWeight = 600, fadeInactiveAxis = false, linkedTraces, onRelayout, doubleClick, touch: touchMode, touchDrag, scrollZoom, xRange, onXRangeChange, }) {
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
    // `legend.itemclick: false`: clicks do nothing; `itemdoubleclick: false`, double-clicks
    const clickEnabled = layout.legend?.itemclick !== false && (!disableSoloTrace || !!onActiveTraceChange);
    const doubleClickEnabled = layout.legend?.itemdoubleclick !== false;
    const fadeEnabled = !(disableLegendHover && disableSoloTrace);
    const boldEnabled = !(disableLegendHover && disableSoloTrace && !onActiveTraceChange && !onHoverTraceChange);
    // as on the plotly backend, clicking an annotation isn't a click outside (`KEEP_PIN_SELECTOR`)
    useOutsideDismiss(!disableSoloDismiss && !(disableSoloTrace && !onActiveTraceChange), () => { resetSolo(); onResetSolo?.(); });
    const linkedRef = useRef(linkedTraces);
    linkedRef.current = linkedTraces;
    const hasLinked = !!linkedTraces;
    const linked = useMemo(() => linkedRef.current?.(activeTrace ? data.find(t => t.name === activeTrace) ?? null : null, data) ?? NO_TRACES, [data, activeTrace, hasLinked]);
    // what's drawn: `data`, then the linked traces
    const all = useMemo(() => linked.length ? [...data, ...linked] : data, [data, linked]);
    // `dragmode` `'pan'` / `'zoom'`: `view` is `layout` with the panned or zoomed ranges
    const sceneRef = useRef(null);
    // a controlled x range (apps often pass a new array each render: the layout changes with the range)
    const xKey = xRangeKey(xRange);
    // eslint-disable-next-line react-hooks/exhaustive-deps
    const ranged = useMemo(() => withXRange(layout, xRange), [layout, xKey]);
    const xControl = xRange === undefined ? undefined : { range: xRange, onChange: onXRangeChange };
    const touch = touchMode ?? (touchDrag ? 'drag' : 'scroll');
    const { layout: view, dragging, zoom } = usePan(ref, ranged, sceneRef, { onRelayout, doubleClick, touch, scrollZoom, x: xControl });
    const scene = useMemo(() => {
        if (!w)
            return null;
        const opts = { width: w, height: h, strict, measureText, legendItemSize: legendItem?.size };
        // 'hide': non-active legend traces → `legendonly`, y autoranges over what's left (if anything)
        const hide = soloMode === 'hide' && !!activeTrace;
        const baseData = hide ? [...soloVisibility(data, activeTrace), ...linked] : all;
        let baseLayout = view;
        if (hide) {
            baseLayout = { ...view, yaxis: { ...view.yaxis, autorange: true, range: undefined } };
            const emptied = soloEmptiedYAxes(data, activeTrace);
            if (emptied.length) {
                const { yaxis, yaxis2 } = pinRanges(view, layoutScene(all, view, opts));
                if (emptied.includes('y'))
                    baseLayout.yaxis = yaxis;
                if (emptied.includes('y2'))
                    baseLayout.yaxis2 = yaxis2;
            }
        }
        const base = layoutScene(baseData, baseLayout, opts);
        if (!fadeEnabled || soloMode === 'hide')
            return base;
        const targets = fadeTargets(all, activeTrace, { fadeOpacity, activeStyle, inactiveStyle });
        if (!targets.some(Boolean))
            return base;
        return layoutScene(all.map((t, i) => applyStyle(t, targets[i])), pinRanges(view, base), opts);
    }, [data, linked, all, view, w, h, strict, measureText, legendItem, soloMode, activeTrace, fadeEnabled, fadeOpacity, activeStyle, inactiveStyle]);
    sceneRef.current = scene;
    useEffect(() => { if (ref.current && w)
        recordFigure(ref.current, { data: all, layout: { ...view, width: w, height: h }, legendItem }); }, [all, view, w, h, legendItem]);
    useEffect(() => { if (scene)
        onScene?.(scene); }, [scene, onScene]);
    const activeInput = fadeInactiveAxis && activeTrace ? data.find(t => t.name === activeTrace) : undefined;
    const fadedAxis = activeInput ? (yAxisIdOf(activeInput) === 'y' ? 'y2' : 'y') : null;
    const nameOf = useCallback((i) => all[i]?.name, [all]);
    const activity = useMemo(() => legendItem ? traceActivity(all, activeTrace) : [], [legendItem, all, activeTrace]);
    const legendOpts = useMemo(() => ({
        handlers: {
            onMouseOver: hoverEnabled ? (i) => { const n = nameOf(i); if (n)
                over(n); } : undefined,
            onMouseOut: hoverEnabled ? () => out() : undefined,
            onClick: clickEnabled ? (i) => { onLegendClick({ data: all, curveNumber: i }); } : undefined,
            onDoubleClick: doubleClickEnabled ? () => { onResetSolo?.(); if (clickEnabled)
                onLegendDoubleClick(); } : undefined,
        },
        fontWeight: (i) => boldEnabled && boldWeight !== 'normal' && soloTrace !== null && nameOf(i) === soloTrace ? boldWeight : undefined,
        ...legendItem && {
            renderItem: legendItem.render,
            itemState: (i) => {
                const name = nameOf(i);
                return {
                    hovered: !!name && name === hoverTrace,
                    pinned: !!name && name === soloTrace,
                    active: !!name && name === activeTrace,
                    dimmed: fadeEnabled && activity[i] === 'inactive',
                };
            },
        },
    }), [hoverEnabled, clickEnabled, doubleClickEnabled, boldEnabled, boldWeight, soloTrace, nameOf, over, out, onLegendClick, onLegendDoubleClick, onResetSolo, all, legendItem, hoverTrace, activeTrace, fadeEnabled, activity]);
    return (_jsx("div", { ref: ref, className: className ? `${SVG_PLOT_CLASS} ${className}` : SVG_PLOT_CLASS, style: { width: fixedW ?? '100%', ...style }, children: scene && (_jsx(SceneSvg, { scene: scene, legend: legendOpts, fadedAxis: fadedAxis, annotations: { inputs: layout.annotations, handlers: { onClickAnnotation, onHoverAnnotation, onUnhoverAnnotation } }, overlay: _jsxs(_Fragment, { children: [zoom && _jsx(ZoomLayer, { scene: scene, zoom: zoom }), _jsx(HoverLayer, { scene: scene, data: all, measureText: measureText, onHover: onHover, onUnhover: onUnhover, onClick: layout.clickmode === 'none' ? undefined : onClick, disableDismiss: disableHoverDismiss, unifiedHoverY: unifiedHoverY, paused: dragging, scrub: touch === 'scrub' })] }) })) }));
}
const crisp = { shapeRendering: 'crispEdges' };
function SegmentLine({ s, stroke, width, dasharray }) {
    return _jsx("line", { x1: s.x1, y1: s.y1, x2: s.x2, y2: s.y2, stroke: stroke, strokeWidth: width, strokeDasharray: dasharray, style: crisp });
}
function Label({ label, font }) {
    const { x, y, anchor, lines, rotate } = label;
    return (_jsx("text", { x: x, y: y, textAnchor: anchor, fontSize: label.size ?? font.size, fill: font.color, fontFamily: font.family, transform: rotate ? `rotate(${rotate.angle},${rotate.cx},${rotate.cy})` : undefined, children: _jsx(TextLines, { lines: lines, x: x, y: y }) }));
}
/** The axis `fadeInactiveAxis` dims (the plotly backend's value). */
const FADED_AXIS_OPACITY = 0.2;
function AxisLayer({ axis, opacity }) {
    const { tickMarks, minorTickMarks, line, title } = axis;
    return (_jsxs("g", { className: `pltly-${axis.id}axis`, "data-range": axis.range.join(','), children: [line && _jsx(SegmentLine, { s: line.segment, stroke: line.color, width: line.width }), _jsxs("g", { className: "pltly-axis-labels", opacity: opacity, children: [minorTickMarks && minorTickMarks.segments.map((s, i) => _jsx(SegmentLine, { s: s, stroke: minorTickMarks.color, width: minorTickMarks.width }, `m${i}`)), tickMarks && tickMarks.segments.map((s, i) => _jsx(SegmentLine, { s: s, stroke: tickMarks.color, width: tickMarks.width }, i)), axis.font && axis.ticks.map((t, i) => t.label && _jsx(Label, { label: t.label, font: axis.font }, i)), title && (_jsx("text", { className: "pltly-axis-title", x: title.x, y: title.y, textAnchor: "middle", fontSize: title.font.size, fill: title.font.color, fontFamily: title.font.family, transform: title.rotate ? `rotate(${title.rotate},${title.x},${title.y})` : undefined, children: _jsx(TextLines, { lines: title.lines, x: title.x, y: title.y }) }))] })] }));
}
function BarLabel({ t }) {
    const { font, lines, x, y, scale, angle, cx, cy } = t;
    const transform = [
        `translate(${x},${y})`,
        ...(scale === 1 ? [] : [`scale(${scale})`]),
        ...(angle ? [`rotate(${angle},${cx},${cy})`] : []),
    ].join(' ');
    return (_jsx("text", { className: `pltly-bartext pltly-bartext-${t.position}`, textAnchor: "middle", fontSize: font.size, fill: font.color, stroke: "none", fontFamily: font.family, transform: transform, style: { whiteSpace: 'pre', textShadow: font.shadow }, children: _jsx(TextLines, { lines: lines, x: 0, y: 0 }) }));
}
/** plotly's zoom box (`dragbox#makeZoombox`, `makeCorners`): the plot area outside the box dimmed, dark over a light
 *  plot background and light over a dark one, and corner marks. */
function ZoomLayer({ scene: { plotBg }, zoom: { box, start, area } }) {
    return (_jsxs("g", { className: "pltly-zoomlayer", transform: `translate(${area.x},${area.y})`, pointerEvents: "none", children: [_jsx("path", { className: "pltly-zoombox", d: zoomboxPath(box, [area.width, area.height]), fill: luminance(plotBg) > 0.2 ? 'rgba(0,0,0,0.4)' : 'rgba(255,255,255,0.3)', strokeWidth: 0 }), _jsx("path", { className: "pltly-zoombox-corners", d: zoomCorners(box, start), fill: BACKGROUND, stroke: DEFAULT_LINE, strokeWidth: 1 })] }));
}
/** `layout.title`: plotly's `<text dy>`; multi-line titles as `<tspan>`s (their `dy` wins on line 1). */
function MainTitle({ title }) {
    const { x, y, dy, anchor, font, lines } = title;
    return (_jsx("text", { className: "pltly-title", x: x, y: y, dy: `${dy}em`, textAnchor: anchor, fontSize: font.size, fill: font.color, fontFamily: font.family, style: { whiteSpace: 'pre' }, children: _jsx(TextLines, { lines: lines, x: x, y: y }) }));
}
/**
 * Renders a precomputed `Scene` (exported for callers that run `layoutScene` themselves). `overlay`
 * draws on top (`<SvgPlot>`'s hover layer, which keeps its own pointer state so moves don't re-render
 * the marks). `standalone` makes it an SVG document of its own, for a file or a rasterizer (see `sceneToSvg`),
 * or to put inside another `<svg>`.
 */
export const SceneSvg = memo(function SceneSvg({ scene, legend: legendOpts, fadedAxis, annotations: annotationOpts, overlay, standalone }) {
    const clipId = `pltly-clip-${useId().replace(/:/g, '')}`;
    const { plot } = scene;
    const axes = [scene.xaxis, scene.yaxis, ...(scene.yaxis2 ? [scene.yaxis2] : [])];
    const axisOpacity = (axis) => axis.id === fadedAxis ? FADED_AXIS_OPACITY : undefined;
    /** The plot area a y axis is drawn in. */
    const panelOf = (y) => scene.subplots.find(s => s.yaxes.includes(y)) ?? plot;
    /** plotly's clip rects: a plot area, or the paper's width / height along one axis. */
    const clipRect = (c) => {
        if (c === 'x')
            return { x: plot.x, y: 0, width: plot.width, height: scene.height };
        if (c.startsWith('x'))
            return panelOf(c.slice(1));
        const { y, height } = panelOf(c);
        return { x: 0, y, width: scene.width, height };
    };
    const usedClips = new Set();
    const clipOf = (c) => {
        if (c === null)
            return undefined;
        usedClips.add(c);
        return `url(#${clipId}-${c})`;
    };
    const patternKey = (p) => JSON.stringify(p);
    const patterns = new Map(scene.bars.flatMap(b => b.rects).flatMap(r => r.pattern ? [[patternKey(r.pattern), r.pattern]] : []));
    const patternIds = new Map([...patterns.keys()].map((key, i) => [key, `${clipId}-pattern${i}`]));
    const barNode = (bar) => {
        const clip = clipOf(`x${bar.yaxis}`);
        // unclipped labels: clip the bars one by one instead of the trace
        const rectClip = bar.clipTexts ? undefined : clip;
        const texts = new Map(bar.texts.map(t => [t.i, t]));
        const drawn = new Set(bar.rects.map(r => r.i));
        const children = bar.rects.map(r => ({ i: r.i, nodes: [
                _jsx("rect", { x: r.x, y: r.y, width: r.width, height: r.height, fill: r.pattern ? `url(#${patternIds.get(patternKey(r.pattern))})` : r.fill, opacity: r.opacity === 1 ? undefined : r.opacity, clipPath: rectClip }, r.i),
                texts.has(r.i) && _jsx(BarLabel, { t: texts.get(r.i) }, `t${r.i}`),
            ] }));
        for (const t of bar.texts)
            if (!drawn.has(t.i))
                children.push({ i: t.i, nodes: [_jsx(BarLabel, { t: t }, `t${t.i}`)] });
        return (_jsx("g", { className: "pltly-bars", "data-trace": bar.trace, opacity: bar.opacity === 1 ? undefined : bar.opacity, stroke: bar.line.width ? bar.line.color : undefined, strokeWidth: bar.line.width || undefined, clipPath: bar.clipTexts ? clip : undefined, children: children.sort((a, b) => a.i - b.i).flatMap(c => c.nodes) }, `b${bar.trace}`));
    };
    const scatterNode = (sc) => {
        const { fills, line, markers, texts } = sc;
        const clip = clipOf(`x${sc.yaxis}`);
        // `cliponaxis: false`: only the fills and line are clipped
        const lineClip = sc.clip ? undefined : clip;
        return (_jsxs("g", { className: "pltly-scatter", "data-trace": sc.trace, opacity: sc.opacity === 1 ? undefined : sc.opacity, clipPath: sc.clip ? clip : undefined, children: [fills.map(f => _jsx("path", { className: "pltly-fill", "data-trace": f.trace, d: f.d, fill: f.color, stroke: "none", clipPath: lineClip }, `f${f.trace}`)), line && line.segments.map((seg, i) => (_jsx("polyline", { points: seg.map(([x, y]) => `${x},${y}`).join(' '), fill: "none", stroke: line.color, strokeWidth: line.width, strokeDasharray: line.dasharray || undefined, strokeLinejoin: "round", clipPath: lineClip }, i))), markers && markers.points.map(p => (_jsx(MarkerShape, { className: "pltly-marker", symbol: markers.symbol, x: p.x, y: p.y, r: p.r ?? markers.r, fill: markers.color, opacity: markers.opacity, stroke: markers.line.color, strokeWidth: markers.line.width }, p.i))), texts.map(t => _jsx(TextAt, { t: t, className: "pltly-scattertext" }, `t${t.i}`))] }, `s${sc.trace}`));
    };
    const marks = marksInOrder(scene).map(m => m.kind === 'bar' ? barNode(m) : scatterNode(m));
    const gridLayer = (axis, grid, className) => grid && (_jsx("g", { className: className, opacity: axisOpacity(axis), children: grid.segments.map((s, i) => _jsx(SegmentLine, { s: s, stroke: grid.color, width: grid.width, dasharray: grid.dasharray }, i)) }, axis.id));
    const zeroLayer = (axis) => axis.zeroline && axis.zeroline.segments.map((s, i) => (_jsx(SegmentLine, { s: s, stroke: axis.zeroline.color, width: axis.zeroline.width }, `${axis.id}${i}`)));
    const { images } = scene;
    const imageLayer = (list, name) => list.length > 0 && (_jsx("g", { className: `pltly-images-${name}`, pointerEvents: "none", children: list.map(img => (_jsx("image", { href: img.href, x: img.x, y: img.y, width: img.width, height: img.height, preserveAspectRatio: img.preserveAspectRatio, opacity: img.opacity === 1 ? undefined : img.opacity, clipPath: clipOf(img.clip) }, img.i))) }));
    const shapeLayer = (layer) => scene.shapes[layer].length > 0 && (_jsx("g", { className: `pltly-shapes-${layer}`, pointerEvents: "none", children: scene.shapes[layer].map(s => (_jsx("path", { d: s.d, fill: s.fill, stroke: s.stroke, strokeWidth: s.strokeWidth, strokeDasharray: s.dasharray || undefined, opacity: s.opacity === 1 ? undefined : s.opacity, clipPath: clipOf(s.clip) }, s.i))) }));
    // (before the `<defs>`: they note the clips they use)
    const layers = {
        imagesBelowPaper: imageLayer(images.belowPaper, 'below-paper'),
        shapesBelow: shapeLayer('below'),
        imagesBelowAxes: imageLayer(images.belowAxes, 'below'),
        imagesAbove: imageLayer(images.above, 'above'),
        shapesAbove: shapeLayer('above'),
    };
    return (_jsxs("svg", { xmlns: standalone ? 'http://www.w3.org/2000/svg' : undefined, className: "pltly-svg", width: scene.width, height: scene.height, viewBox: `0 0 ${scene.width} ${scene.height}`, fontFamily: scene.font.family, overflow: standalone ? 'visible' : undefined, style: standalone ? undefined : { display: 'block', overflow: 'visible' }, children: [_jsxs("defs", { children: [[...usedClips].map(c => {
                        const r = clipRect(c);
                        return _jsx("clipPath", { id: `${clipId}-${c}`, children: _jsx("rect", { x: r.x, y: r.y, width: r.width, height: r.height }) }, c);
                    }), [...patterns].map(([key, p]) => _jsx(PatternDef, { id: patternIds.get(key), pattern: p }, key))] }), _jsx("rect", { className: "pltly-paper", width: scene.width, height: scene.height, fill: scene.paperBg }), scene.subplots.map(s => _jsx("rect", { className: "pltly-plot-bg", "data-subplot": s.id, x: s.x, y: s.y, width: s.width, height: s.height, fill: scene.plotBg }, s.id)), layers.imagesBelowPaper, layers.shapesBelow, layers.imagesBelowAxes, axes.map(axis => gridLayer(axis, axis.minorGrid, `pltly-${axis.id}minorgrid`)), axes.map(axis => gridLayer(axis, axis.grid, `pltly-${axis.id}grid`)), axes.map(zeroLayer), _jsx("g", { className: "pltly-marks", children: marks }), axes.map(axis => _jsx(AxisLayer, { axis: axis, opacity: axisOpacity(axis) }, axis.id)), layers.imagesAbove, layers.shapesAbove, scene.title && _jsx(MainTitle, { title: scene.title }), scene.legend && _jsx(LegendLayer, { legend: scene.legend, opts: legendOpts }), scene.annotations.length > 0 && _jsx(AnnotationLayer, { annotations: scene.annotations, ...annotationOpts }), overlay] }));
});
