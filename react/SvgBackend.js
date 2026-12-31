import { jsx as _jsx, Fragment as _Fragment, jsxs as _jsxs } from "react/jsx-runtime";
/**
 * `<SvgBackend>`: the migration path in specs/svg-backend.md ("API / migration posture"), from
 * `pltly/react/svg`. Pass it to `<Plot backend={SvgBackend}>` to move one chart, or render it directly
 * (same props) where nothing needs plotly. `<Plot>` doesn't import it, so plotly apps don't bundle it.
 * Takes `<Plot>`'s props, applies the same theme → mobile-safe → user layout layering, and renders
 * `<SvgPlot>` with the legend interaction props. Props the SVG backend doesn't support yet throw
 * `UnsupportedFeatureError` naming the prop, so each chart's migration surfaces its own gaps.
 *
 * Its props (`SvgBackendProps`) are typed by the SVG schema, not plotly.js, so an app rendering it directly
 * needn't install plotly.js; through `<Plot>`, it gets `<Plot>`'s and checks them at render.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { mergePlotLayouts } from './mergePlotLayouts.js';
import { dataTableOptions } from './data-table-options.js';
import { LazyDataTable } from './lazy.js';
import { useHoverDock } from './HoverDock.js';
import { both } from './handlers.js';
import { keepsPin } from '../interaction/useOutsideDismiss.js';
import { useTheme } from './useTheme.js';
import { useFittedTicks } from './useFittedTicks.js';
import { useMatchMedia } from './useMatchMedia.js';
import { usePlotlyConfig } from './PlotlyProvider.js';
import { SVG_LEGEND, useLegendDragReorder } from './useLegendDragReorder.js';
import { themedLayout } from '../plotly/theme.js';
import { defaultHovermode, withHoverColors, withHoverLabelDefaults } from '../plotly/hover-defaults.js';
import { stackTraceorder, withStackTraceorder } from '../plotly/stack-order.js';
import { autoMobileLayout } from '../mobile/touch.js';
import { SvgPlot } from '../svg/SvgPlot.js';
import { moduleOf } from '../svg/scene.js';
import { gestureAsks } from '../svg/movable.js';
import { ErrorFrame, PlotErrorBoundary } from '../svg/PlotErrorBoundary.js';
import { errorReporter } from '../core/errors.js';
import { homeXRange, withXRange, xRangeKey } from '../core/x-range.js';
import { UnsupportedFeatureError } from '../svg/schema.js';
/** Same as the plotly backend's container. */
const TOUCH_SAFE_STYLE = {
    WebkitTouchCallout: 'none',
    WebkitUserSelect: 'none',
    userSelect: 'none',
    WebkitTapHighlightColor: 'transparent',
};
const FILL_HEIGHT = { height: '100%' };
/** `<Plot>` props with no SVG-backend implementation yet (any value throws). */
export const SVG_UNSUPPORTED_PROPS = [
    'brush',
    'onBrushChange',
    'onDoubleClick',
    'onLegendClick',
    'onLegendDoubleClick',
    'onInitialized',
    'onUpdate',
    'onAfterPlot',
];
/** `config` keys that are no-ops for the SVG backend (no modebar, always responsive). */
const IGNORED_CONFIG = new Set(['displayModeBar', 'displaylogo', 'responsive', 'showTips', 'doubleClickDelay', 'deferAutoMargin']);
const DOUBLE_CLICKS = [false, 'reset', 'autosize', 'reset+autosize'];
const TOUCH_MODES = ['scroll', 'drag', 'scrub', 'pan'];
const SCRUB_DIRECTIONS = ['sideways', 'any'];
/** Throw `UnsupportedFeatureError` for props the SVG backend can't honor. */
export function checkSvgProps(props, provider = {}) {
    for (const k of SVG_UNSUPPORTED_PROPS) {
        if (props[k] !== undefined)
            throw new UnsupportedFeatureError(`<SvgBackend> ${k}`);
    }
    const letterSpacing = props.legendLetterSpacing ?? provider.legendLetterSpacing;
    if (typeof letterSpacing === 'number' && letterSpacing !== 0) {
        throw new UnsupportedFeatureError('<SvgBackend> legendLetterSpacing');
    }
    for (const [k, v] of Object.entries(props.config ?? {})) {
        if (v === undefined || IGNORED_CONFIG.has(k))
            continue;
        if (k === 'scrollZoom' && typeof v === 'boolean')
            continue;
        if (k === 'doubleClick' && DOUBLE_CLICKS.includes(v))
            continue;
        if (k === 'touchDrag' && typeof v === 'boolean')
            continue;
        if (k === 'touch' && TOUCH_MODES.includes(v))
            continue;
        if (k === 'scrub' && SCRUB_DIRECTIONS.includes(v))
            continue;
        if (k === 'loupe' && (typeof v === 'boolean' || (typeof v === 'object' && v !== null)))
            continue;
        throw new UnsupportedFeatureError(`<SvgBackend> config.${k}`);
    }
}
export function SvgBackend(props) {
    const { onError, errorFallback, data, layout, config, strict, style, datatable } = props;
    const [errors] = useState(errorReporter);
    const table = dataTableOptions(datatable);
    // (outside the error boundary: a plot that fails to draw still has its numbers)
    const plot = onError === false ? _jsx(SvgBackendView, { ...props }) : (
    // (catches an unsupported prop, here; `<SvgPlot>` catches its own failures, which keeps `legendRow`)
    _jsx(PlotErrorBoundary, { onError: onError, reporter: errors, resetKeys: [data, layout, xRangeKey(props.xRange), config, strict], fallback: error => _jsx(ErrorFrame, { error: error, fallback: errorFallback, font: layout?.font, height: layout?.height, style: style }), children: _jsx(SvgBackendView, { ...props, onDrawn: errors.clear }) }));
    return table ? _jsxs(_Fragment, { children: [plot, _jsx(LazyDataTable, { data: data, layout: layout, ...table })] }) : plot;
}
function SvgBackendView({ onDrawn, ...props }) {
    const providerConfig = usePlotlyConfig();
    checkSvgProps(props, providerConfig);
    const { data, layout: userLayout, style, strict, disableMobileFix = false, disableTheme = false, fitTicks = true, legendRow, boldWeight, customHover: ownCustomHover, xRange, } = props;
    const { theme } = useTheme();
    const isTouch = !useMatchMedia('(hover: hover)');
    const touch = props.config?.touch ?? (props.config?.touchDrag ? 'drag' : 'scroll');
    // (touch gestures opted into: the mobile layout, which turns dragging off on touch devices, steps aside; as it does
    // for a plot that asks for gestures without the `pan` module, which can't move it anyway, so `<SvgPlot>` says it
    // needs `pan` on every device)
    const lacksPan = !moduleOf(props.modules, 'pan') && gestureAsks(userLayout ?? {}, props.config?.scrollZoom, touch).length > 0;
    const mobileFix = !disableMobileFix && touch === 'scroll' && !lacksPan;
    const ref = useRef(null);
    // `hover: 'dock'`: the numbers under the chart, through the `customHover` events
    const { pinnedCell, onPinnedCellChange, pinnedPoints, onPinnedPointsChange } = props;
    // a heatmap's picks: the app's, or the chart's own (here, so the dock's × lets them go)
    const [ownPicks, setOwnPicks] = useState(null);
    const picksKept = props.picks !== undefined;
    const picks = picksKept ? props.picks : ownPicks;
    const onPicksRef = useRef(props.onPicksChange);
    onPicksRef.current = props.onPicksChange;
    const setPicks = useCallback((next) => {
        if (!picksKept)
            setOwnPicks(next);
        onPicksRef.current?.(next);
    }, [picksKept]);
    // (the app's, read-only without `onPicksChange`)
    const onPicks = picksKept && !props.onPicksChange ? undefined : setPicks;
    const dock = useHoverDock({ data, layout: userLayout, hover: props.hover, dock: props.dock, customHover: ownCustomHover, onCellsChange: props.onCellsChange, pinnedCell, onPinnedCellChange, pinnedPoints, onPinnedPointsChange, pinnedX: props.pinnedX, onPinnedXChange: props.onPinnedXChange, onUnpin: onPicks && (() => { if (picks)
            onPicks(null); }) }, ref);
    // (docked, the dock keeps the pins, and the plot draws them; else the plot keeps its cell's)
    const docked = !!dock.customHover;
    const customHover = ownCustomHover ?? dock.customHover;
    // `customHover` replaces the native labels, as on the plotly backend: x hover, events only
    const hasCustomHover = !!customHover;
    // a controlled x range: the fitted ticks fit it (and not the drag's relayouts)
    const controlledX = xRange !== undefined;
    const xKey = xRangeKey(xRange);
    // eslint-disable-next-line react-hooks/exhaustive-deps
    const rangedLayout = useMemo(() => withXRange(userLayout ?? {}, xRange), [userLayout, xKey]);
    const fittedTicks = useFittedTicks(fitTicks, data, rangedLayout, ref);
    const applyTicks = fittedTicks.apply;
    // (a string, so a new `data` array alone doesn't rebuild the layout)
    const stackOrder = useMemo(() => stackTraceorder(data, rangedLayout), [data, rangedLayout]);
    const autoHovermode = useMemo(() => defaultHovermode(data), [data]);
    const layout = useMemo(() => {
        const merged = withStackTraceorder(applyTicks(mergePlotLayouts(disableTheme ? {} : themedLayout(theme), mobileFix ? autoMobileLayout(isTouch) : {}, rangedLayout)), stackOrder);
        if (hasCustomHover)
            return { ...merged, hovermode: ownCustomHover ? 'x' : dock.hovermode };
        return withHoverLabelDefaults(merged, theme, { hovermode: autoHovermode, themed: !disableTheme });
    }, [disableTheme, mobileFix, theme, isTouch, rangedLayout, hasCustomHover, ownCustomHover, dock.hovermode, applyTicks, stackOrder, autoHovermode]);
    const userOnRelayout = props.onRelayout;
    const onRelayout = useCallback(update => {
        if (!controlledX)
            fittedTicks.onRelayout(update);
        userOnRelayout?.(update);
    }, [fittedTicks, userOnRelayout, controlledX]);
    const highlight = props.highlight;
    const plotData = useMemo(() => {
        // (a custom hover: no box, but the same points hovered: `'skip'` stays)
        const d = hasCustomHover ? data.map(t => t.hoverinfo === 'skip' ? t : { ...t, hoverinfo: 'none', hovertemplate: undefined }) : withHoverColors(data, layout);
        return highlight ? highlight.fadeTraces(d) : d;
    }, [data, hasCustomHover, highlight, layout]);
    // `onTraceReorder`: drag legend items to reorder, re-attached after each render (as on the plotly backend)
    const names = useMemo(() => props.traceNames ?? data.map(t => t.name).filter((n) => !!n), [props.traceNames, data]);
    const { handlers: { onUpdate: attachDrag }, isDragging } = useLegendDragReorder(ref, names, props.onTraceReorder, SVG_LEGEND);
    const isDraggingRef = useRef(isDragging);
    isDraggingRef.current = isDragging;
    const reorderable = !!props.onTraceReorder;
    const onScene = useCallback(() => {
        onDrawn?.();
        if (reorderable)
            attachDrag();
    }, [onDrawn, reorderable, attachDrag]);
    useEffect(() => {
        const el = ref.current;
        if (!el || !reorderable)
            return;
        // The click (or double-click) that ends a drag isn't a legend click. (Chromium already sends it to `<body>`,
        // not the item; this is for browsers that don't, as the plotly backend's `isDragging` check is.)
        const swallow = (e) => { if (isDraggingRef.current())
            e.stopPropagation(); };
        el.addEventListener('click', swallow, true);
        el.addEventListener('dblclick', swallow, true);
        return () => {
            el.removeEventListener('click', swallow, true);
            el.removeEventListener('dblclick', swallow, true);
        };
    }, [reorderable]);
    const dismissCustomHover = customHover?.dismiss;
    useEffect(() => {
        if (!dismissCustomHover)
            return;
        const onTouchOutside = (e) => {
            const target = e.target;
            if (target && (ref.current?.contains(target) || (typeof target.closest === 'function' && keepsPin(target))))
                return;
            dismissCustomHover();
        };
        document.addEventListener('touchstart', onTouchOutside, { passive: true });
        return () => document.removeEventListener('touchstart', onTouchOutside);
    }, [dismissCustomHover]);
    const plot = (_jsxs("div", { ref: ref, onMouseLeave: customHover?.handleMouseLeave, style: { width: '100%', ...(disableMobileFix ? {} : TOUCH_SAFE_STYLE), ...style }, onContextMenu: disableMobileFix ? undefined : e => e.preventDefault(), children: [_jsx(SvgPlot, { data: plotData, layout: layout, 
                // fill the container, as the plotly backend's graph div does (`style={{ height: 540 }}`
                // sizes the plot; with no container height, the default 450 applies)
                style: FILL_HEIGHT, strict: strict, modules: props.modules, disableLegendHover: highlight ? true : props.disableLegendHover, disableSoloTrace: highlight ? true : props.disableSoloTrace, disableSoloDismiss: props.disableSoloDismiss, soloMode: highlight ? undefined : props.soloMode, traceNames: props.traceNames, soloTrace: props.soloTrace, onSoloTraceChange: props.onSoloTraceChange, externalActiveTrace: highlight ? highlight.activeTrace : props.externalActiveTrace, onActiveTraceChange: highlight ? undefined : props.onActiveTraceChange, onHoverTraceChange: highlight ? undefined : props.onHoverTraceChange, onResetSolo: props.onResetSolo, onLegendItem: props.onLegendItem, legendTip: props.legendTip, hiddenTraces: props.hiddenTraces, onHiddenTracesChange: props.onHiddenTracesChange, fadeOpacity: props.fadeOpacity, activeStyle: props.activeStyle, inactiveStyle: props.inactiveStyle, fadeInactiveAxis: props.fadeInactiveAxis, boldWeight: boldWeight ?? providerConfig.boldWeight ?? 600, legendPinStyle: props.legendPinStyle, onHover: both(customHover?.handleHover, props.onHover), onUnhover: both(customHover?.handleUnhover, props.onUnhover), onClick: both(customHover?.handleClick, props.onClick), pinnedCell: docked ? dock.pinnedCell : pinnedCell, onPinnedCellChange: docked ? undefined : onPinnedCellChange, onCellsChange: docked ? undefined : props.onCellsChange, pinnedPoints: docked ? dock.pinnedPoints : pinnedPoints, picks: picks, onPicksChange: onPicks, onBandHover: props.onBandHover, onColorbarHover: props.onColorbarHover, colorbarLabel: props.colorbarLabel, onClickAnnotation: props.onClickAnnotation, onHoverAnnotation: props.onHoverAnnotation, onUnhoverAnnotation: props.onUnhoverAnnotation, disableHoverDismiss: props.disableHoverDismiss, unifiedHoverY: props.unifiedHoverY, linkedTraces: props.linkedTraces, legendItem: props.legendItem, legendButtons: props.legendButtons, onScene: onScene, onRelayout: onRelayout, doubleClick: props.config?.doubleClick, touch: touch, scrub: props.config?.scrub, loupe: props.config?.loupe, scrollZoom: props.config?.scrollZoom, xRange: xRange, onXRangeChange: props.onXRangeChange, xHome: controlledX ? homeXRange(userLayout) : undefined, onError: props.onError, errorFallback: props.errorFallback }), legendRow] }));
    return dock.place(plot);
}
