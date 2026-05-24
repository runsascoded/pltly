import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useMemo, useEffect, useRef, useCallback } from 'react';
import { useContainerWidth } from './useContainerWidth';
import { useTheme } from './useTheme';
import { useMatchMedia } from './useMatchMedia';
import { useLegendHover } from './useLegendHover';
import { useSoloTrace } from './useSoloTrace';
import { usePlotlyHoverDismiss } from './usePlotlyHoverDismiss';
import { usePlotlyBrush } from './usePlotlyBrush';
import { useLegendDragReorder } from './useLegendDragReorder';
import { themedLayout } from '../plotly/theme';
import { autoMobileLayout, autoMobileConfig } from '../mobile/touch';
import { usePlotlyLoader, usePlotlyConfig } from './PlotlyProvider';
import { useAnnotationEvents } from './useAnnotationEvents';
/** CSS that prevents unwanted mobile touch behaviors on the plot container */
const TOUCH_SAFE_STYLE = {
    WebkitTouchCallout: 'none',
    WebkitUserSelect: 'none',
    userSelect: 'none',
    WebkitTapHighlightColor: 'transparent',
};
/** Flatten a nested style object (`{ line: { width: 5 } }`) to dot-paths
 *  (`{ 'line.width': 5 }`) for `Plotly.restyle`. Arrays are leaf values. */
function flattenStyle(obj, prefix = '') {
    const out = {};
    for (const k of Object.keys(obj)) {
        const v = obj[k];
        const path = prefix ? `${prefix}.${k}` : k;
        if (v !== null && typeof v === 'object' && !Array.isArray(v)) {
            Object.assign(out, flattenStyle(v, path));
        }
        else {
            out[path] = v;
        }
    }
    return out;
}
/** Read a dot-path on a (possibly nested) trace object. Returns undefined
 *  if any segment is missing. */
function readDotPath(obj, path) {
    let cur = obj;
    for (const seg of path.split('.')) {
        if (cur == null)
            return undefined;
        cur = cur[seg];
    }
    return cur;
}
/**
 * Plotly `<Plot>` component that wires together:
 * - Mobile scroll fix (`dragmode: false` + `fixedrange`)
 * - Touch/selection prevention CSS
 * - Dark/light theme detection (transparent bg by default)
 * - Legend hover highlight (with `fadeColor`)
 * - Click-to-solo traces
 * - Hover dismiss on outside click
 * - Container width detection
 * - Calls `Plotly.react()` directly (no react-plotly.js dependency)
 *
 * All features can be individually disabled.
 */
export function Plot({ data, layout: userLayout, config: userConfig, style, plotly: plotlyProp, disableMobileFix = false, disableTheme = false, disableLegendHover = false, disableSoloTrace = false, disableHoverDismiss = false, disableSoloDismiss = false, highlight, traceNames: userTraceNames, fallback, onInitialized: userOnInit, onUpdate: userOnUpdate, onLegendClick: userOnLegendClick, onLegendDoubleClick: userOnLegendDoubleClick, onHover: userOnHover, onUnhover: userOnUnhover, onRelayout, onDoubleClick, onAfterPlot, brush: brushOpt, onBrushChange, soloMode = 'fade', customHover, onTraceReorder, onActiveTraceChange, onHoverTraceChange, soloTrace: soloTraceProp, onSoloTraceChange, externalActiveTrace, onResetSolo: userOnResetSolo, deferAutoMargin, fadeOpacity, boldWeight: boldWeightProp, legendLetterSpacing: legendLetterSpacingProp, fadeInactiveAxis = false, legendRow, linkedTraces: linkedTracesFn, onClickAnnotation, onHoverAnnotation, onUnhoverAnnotation, activeStyle, inactiveStyle, }) {
    const { ref, width } = useContainerWidth();
    const plotDivRef = useRef(null);
    const initializedRef = useRef(false);
    const annotationClickRef = useRef(false);
    const { theme } = useTheme();
    // Reactive touch detection: re-evaluate when `(hover: hover)` flips (e.g.
    // toggling Chrome DevTools' mobile mode), so mobile-safe overrides follow
    // live UA changes instead of being captured once at mount.
    const isTouch = !useMatchMedia('(hover: hover)');
    const hoverDismiss = usePlotlyHoverDismiss(ref);
    const { setup: annotationSetup, cleanup: annotationCleanup } = useAnnotationEvents(ref, plotDivRef, {
        onClickAnnotation: onClickAnnotation ? (e) => {
            annotationClickRef.current = true;
            requestAnimationFrame(() => { annotationClickRef.current = false; });
            onClickAnnotation(e);
        } : undefined,
        onHoverAnnotation,
        onUnhoverAnnotation,
    });
    const brushOptions = brushOpt === true ? {} : brushOpt || undefined;
    const { selection: brushSelection, setup: brushSetup } = usePlotlyBrush(ref, brushOptions);
    const names = useMemo(() => userTraceNames ?? data.map(d => d.name).filter((n) => !!n), [userTraceNames, data]);
    const { handlers: dragReorderHandlers, isDragging } = useLegendDragReorder(ref, names, onTraceReorder);
    const { hoverTrace, handlers: legendHandlers } = useLegendHover(ref, names);
    const { activeTrace: localActiveTrace, soloTrace: localSoloTrace, previewTrace, onLegendClick, onLegendDoubleClick, resetSolo } = useSoloTrace(names, hoverTrace, {
        controlledSolo: soloTraceProp,
        onControlledSoloChange: onSoloTraceChange,
    });
    // Effective active trace for visuals: if there's no local hover/pin, fall
    // back to an external cross-plot signal (for bidirectional hover brushing).
    // soloTrace (pin) is NOT extended — bold follows only real pins, not remote
    // hovers. Remote pins already flow through `soloTrace` controlled prop.
    const activeTrace = localActiveTrace ?? externalActiveTrace ?? null;
    const soloTrace = localSoloTrace;
    // Expose LOCAL activity to consumers; externalActiveTrace comes from them.
    useEffect(() => { onActiveTraceChange?.(localActiveTrace); }, [localActiveTrace, onActiveTraceChange]);
    useEffect(() => { onHoverTraceChange?.(hoverTrace); }, [hoverTrace, onHoverTraceChange]);
    const providerConfig = usePlotlyConfig();
    const boldWeight = boldWeightProp ?? providerConfig.boldWeight ?? 600;
    // Compute letter-spacing for non-bold legend items to reserve width for bold text.
    // Derives from boldWeight when 'auto': heavier weight → more spacing needed.
    // Letter-spacing pre-reservation disabled by default — it caused a one-time
    // layout shift on first hover because Plotly's initial legend layout didn't
    // account for the letter-spacing added post-render.
    const legendLetterSpacingRaw = legendLetterSpacingProp ?? providerConfig.legendLetterSpacing ?? 0;
    const letterSpacingPx = useMemo(() => {
        if (typeof legendLetterSpacingRaw === 'number')
            return legendLetterSpacingRaw;
        return 0;
    }, [legendLetterSpacingRaw]);
    // Bold legend text for active + preview traces, with letter-spacing to reserve width.
    // Must run both on state change AND after Plotly re-renders (which recreates DOM).
    // Skip when the caller is using an external system (`highlight`) that manages
    // bold/fontWeight itself. Disable flags suppress pltly's own visual fade, but
    // bold is a state reflection — when the caller opts into state tracking via
    // `onActiveTraceChange`, they expect pltly to bold the active LI.
    const applyLegendBold = useCallback(() => {
        if (highlight)
            return;
        if (disableLegendHover && disableSoloTrace && !onActiveTraceChange && !onHoverTraceChange)
            return;
        const plotDiv = ref.current;
        if (!plotDiv)
            return;
        const legendTexts = plotDiv.querySelectorAll('.legend .traces .legendtext');
        const weight = boldWeight === 'normal' ? '' : String(boldWeight);
        legendTexts.forEach(el => {
            const svgEl = el;
            const name = el.textContent?.trim() ?? '';
            const active = name === soloTrace;
            svgEl.style.fontWeight = active ? weight : '';
            // Always apply letter-spacing to non-bold items so bold expansion is pre-reserved.
            // Active (bold) items get no letter-spacing since their natural width is wider.
            if (letterSpacingPx > 0) {
                svgEl.style.letterSpacing = active ? '' : `${letterSpacingPx}px`;
            }
            else {
                svgEl.style.letterSpacing = '';
            }
        });
    }, [highlight, disableLegendHover, disableSoloTrace, onActiveTraceChange, onHoverTraceChange, soloTrace, ref, boldWeight, letterSpacingPx]);
    useEffect(applyLegendBold, [applyLegendBold]);
    // On dual-axis plots, fade the Y-axis not associated with the active trace.
    // Derives axis from trace.yaxis ('y2' → yaxis2, default → yaxis).
    const applyAxisFade = useCallback(() => {
        const plotDiv = ref.current;
        if (!plotDiv || !fadeInactiveAxis)
            return;
        // Determine which axis the active trace belongs to
        const effectiveActive = highlight ? highlight.activeTrace : activeTrace;
        let activeAxis = null;
        if (effectiveActive) {
            const trace = data.find(t => t.name === effectiveActive);
            if (trace) {
                const ya = trace.yaxis;
                activeAxis = ya ?? 'y';
            }
        }
        // Map: 'y' → ['ytick', 'ygrid', 'g-ytitle'], 'y2' → ['y2tick', 'y2grid', 'g-y2title']
        const axisPairs = [
            { key: 'y', classes: ['ytick', 'ygrid', 'g-ytitle'] },
            { key: 'y2', classes: ['y2tick', 'y2grid', 'g-y2title'] },
        ];
        for (const { key, classes } of axisPairs) {
            const shouldFade = activeAxis !== null && activeAxis !== key;
            const opacity = shouldFade ? '0.2' : '';
            for (const cls of classes) {
                plotDiv.querySelectorAll(`.${cls}`).forEach(el => {
                    ;
                    el.style.opacity = opacity;
                });
            }
        }
    }, [ref, fadeInactiveAxis, activeTrace, highlight, data]);
    useEffect(applyAxisFade, [applyAxisFade]);
    const mergedLayout = useMemo(() => {
        // Layer order: theme → mobile-safe → user, deep-merging axis objects at
        // each step so e.g. mobile's `xaxis: { fixedrange: true }` doesn't clobber
        // theme's `xaxis: { gridcolor, linecolor, zerolinecolor }`.
        const themed = disableTheme ? {} : themedLayout(theme);
        const mobile = disableMobileFix ? {} : autoMobileLayout(isTouch);
        const AXIS_KEYS = ['xaxis', 'yaxis', 'xaxis2', 'yaxis2'];
        const mergeLayer = (a, b) => {
            const out = { ...a, ...b };
            for (const k of AXIS_KEYS) {
                if (a[k] && b[k]) {
                    out[k] = { ...a[k], ...b[k] };
                }
            }
            return out;
        };
        const merged = mergeLayer(mergeLayer(themed, mobile), userLayout ?? {});
        if (customHover)
            merged.hovermode = 'x';
        return merged;
    }, [disableTheme, disableMobileFix, theme, userLayout, customHover, isTouch]);
    const mergedConfig = useMemo(() => {
        const base = { responsive: true, displayModeBar: false };
        if (!disableMobileFix)
            Object.assign(base, autoMobileConfig(isTouch));
        const merged = { ...base, ...userConfig };
        // deferAutoMargin: prop overrides provider, provider overrides default (off)
        const dam = deferAutoMargin ?? providerConfig.deferAutoMargin;
        if (dam !== undefined)
            merged.deferAutoMargin = dam;
        return merged;
    }, [disableMobileFix, userConfig, deferAutoMargin, providerConfig.deferAutoMargin, isTouch]);
    // Trace data passes through without fade styling — fading is applied via
    // Plotly.restyle (below) for instant hover/pin without Plotly.react overhead.
    const styledData = useMemo(() => {
        if (highlight)
            return highlight.fadeTraces(data);
        return data;
    }, [data, highlight]);
    // --- Restyle-based fade/solo ---
    // Apply opacity/visibility changes via Plotly.restyle instead of mutating
    // trace data. This avoids the React render → Plotly.react cycle on every
    // hover, making legend interaction instant.
    const soloModeRef = useRef(soloMode);
    soloModeRef.current = soloMode;
    const fadeOpacityRef = useRef(fadeOpacity);
    fadeOpacityRef.current = fadeOpacity;
    const activeTraceRef = useRef(activeTrace);
    activeTraceRef.current = activeTrace;
    const activeStyleRef = useRef(activeStyle);
    activeStyleRef.current = activeStyle;
    const inactiveStyleRef = useRef(inactiveStyle);
    inactiveStyleRef.current = inactiveStyle;
    /** Reapply fade/solo visibility to the current Plotly trace set. Idempotent —
     *  safe to call on both activeTrace change AND after each `Plotly.react`
     *  (which resets `visible` flags to defaults on new trace arrays).
     *
     *  In `'hide'` mode this is a single-attr (`visible`) fast path. In `'fade'`
     *  mode (default), `activeStyle` / `inactiveStyle` callbacks describe per-
     *  trace attribute overrides; absent `inactiveStyle` defaults to a flat
     *  `opacity: fadeOpacity ?? 0.3` (preserving today's behavior).
     *
     *  In the 'fade' branch, restyles are grouped by (attr, value) and issued
     *  as scalar `Plotly.restyle({attr: val}, [idxs])` calls — array-form
     *  restyles don't repaint bar-trace SVGs (see commit history). The 'hide'
     *  branch is unaffected by that warning: it uses `Plotly.update` with a
     *  per-trace `visible` array, which routes through a layout-affecting
     *  path and does force a repaint. Originals (for fade) are stashed on
     *  the trace object itself (`trace._pltlyOrigs`) so a `Plotly.react`
     *  data swap (new trace objects) naturally clears them. */
    const applyFadeSolo = useCallback(() => {
        if (highlight || (disableLegendHover && disableSoloTrace))
            return;
        const plotDiv = plotDivRef.current;
        if (!plotDiv?.data || !plotDiv._Plotly)
            return;
        const P = plotDiv._Plotly;
        const mode = soloModeRef.current;
        const fop = fadeOpacityRef.current;
        const active = activeTraceRef.current;
        const aStyle = activeStyleRef.current;
        const iStyle = inactiveStyleRef.current;
        // 'hide' mode: single-attr (`visible`) fast path. activeStyle /
        // inactiveStyle do not apply here. Issue restyle + relayout as one
        // `Plotly.update` call so Plotly batches into a single paint at end of
        // tick — splitting into per-group restyles + a separate relayout
        // produced a visible flicker (consumer-pinned `yaxis.range` stays in
        // effect for the first paint, then the relayout's autorange recomputes
        // and the bars snap to the new range). See
        // path/www/specs/pltly-hide-mode-flicker.md.
        //
        // Also bail when `plotDiv.data[i].visible` already matches the desired
        // visArray. `applyFadeSolo` is called both from the `activeTrace`
        // useEffect *and* from `afterRender` (which fires after the linked-traces
        // `Plotly.update` too) — without this skip, a single hover triggers two
        // identical applies for the second redundant paint.
        if (mode === 'hide') {
            const visArray = new Array(plotDiv.data.length).fill(true);
            let any = false;
            let needsApply = false;
            for (let i = 0; i < plotDiv.data.length; i++) {
                const trace = plotDiv.data[i];
                if (trace.showlegend === false)
                    continue;
                any = true;
                const desired = !active ? true : (trace.name === active ? true : 'legendonly');
                visArray[i] = desired;
                // Plotly's default `visible` is `true` (often left unset on the trace).
                const current = trace.visible ?? true;
                if (current !== desired)
                    needsApply = true;
            }
            if (any && needsApply) {
                // Test hook (opt-in via `window.__PLTLY_TEST__ = true` before the
                // gesture). Lets e2e tests count actual hide-mode applies — the
                // "1 paint per logical action" invariant. Zero cost in production
                // unless the flag is set. See pltly/e2e/hide-mode-render-count.spec.ts.
                if (typeof window !== 'undefined' && window.__PLTLY_TEST__) {
                    ;
                    window.__pltlyHideApplies = (window.__pltlyHideApplies ?? 0) + 1;
                }
                P.update(plotDiv, { visible: visArray }, { 'yaxis.autorange': true });
            }
            return;
        }
        const groupsByAttr = new Map();
        const targetAttrsByIndex = new Map();
        const queue = (i, attr, value) => {
            let byValue = groupsByAttr.get(attr);
            if (!byValue)
                groupsByAttr.set(attr, byValue = new Map());
            const valueKey = JSON.stringify(value ?? null);
            const existing = byValue.get(valueKey);
            if (existing)
                existing.idxs.push(i);
            else
                byValue.set(valueKey, { value, idxs: [i] });
            let attrs = targetAttrsByIndex.get(i);
            if (!attrs)
                targetAttrsByIndex.set(i, attrs = new Set());
            attrs.add(attr);
        };
        for (let i = 0; i < plotDiv.data.length; i++) {
            const trace = plotDiv.data[i];
            if (trace.showlegend === false)
                continue;
            let style;
            if (!active) {
                style = null;
            }
            else {
                const isActive = trace.name === active;
                style = isActive
                    ? aStyle?.(trace, i)
                    : (iStyle ? iStyle(trace, i) : { opacity: fop ?? 0.3 });
            }
            if (style) {
                const flat = flattenStyle(style);
                for (const [attr, value] of Object.entries(flat)) {
                    // Save original on first override per (trace, attr) so reset can
                    // restore precisely. Stored on the trace object itself — when
                    // `Plotly.react` swaps in new trace objects, the marker is gone
                    // and bookkeeping starts fresh against the new baseline.
                    const origs = (trace._pltlyOrigs ?? (trace._pltlyOrigs = {}));
                    if (!(attr in origs))
                        origs[attr] = readDotPath(trace, attr) ?? null;
                    queue(i, attr, value);
                }
            }
        }
        // Restore attrs that were previously overridden on a trace but aren't
        // in the new target. Read from the per-trace `_pltlyOrigs` snapshot.
        for (let i = 0; i < plotDiv.data.length; i++) {
            const trace = plotDiv.data[i];
            const origs = trace._pltlyOrigs;
            if (!origs)
                continue;
            const newAttrs = targetAttrsByIndex.get(i);
            for (const attr of Object.keys(origs)) {
                if (!newAttrs?.has(attr)) {
                    queue(i, attr, origs[attr]);
                    delete origs[attr];
                }
            }
            if (Object.keys(origs).length === 0)
                delete trace._pltlyOrigs;
        }
        const bundles = new Map();
        for (const [attr, byValue] of groupsByAttr) {
            for (const { value, idxs } of byValue.values()) {
                const key = idxs.join(',');
                let b = bundles.get(key);
                if (!b)
                    bundles.set(key, b = { idxs, attrs: {} });
                b.attrs[attr] = Array.isArray(value) ? [value] : value;
            }
        }
        let didRestyle = false;
        for (const { idxs, attrs } of bundles.values()) {
            P.restyle(plotDiv, attrs, idxs);
            didRestyle = true;
        }
        if (didRestyle) {
            // Pin current axis ranges so a concurrent restyle can't trigger
            // autorange and shift the plot area. (Same rationale as before for
            // the opacity-only path.)
            const layoutUpdate = {};
            const yR = plotDiv._fullLayout?.yaxis?.range?.slice();
            const xR = plotDiv._fullLayout?.xaxis?.range?.slice();
            if (yR) {
                layoutUpdate['yaxis.range'] = yR;
                layoutUpdate['yaxis.autorange'] = false;
            }
            if (xR) {
                layoutUpdate['xaxis.range'] = xR;
                layoutUpdate['xaxis.autorange'] = false;
            }
            if (Object.keys(layoutUpdate).length > 0)
                P.relayout(plotDiv, layoutUpdate);
        }
    }, [highlight, disableLegendHover, disableSoloTrace]);
    const prevActiveRef = useRef(null);
    useEffect(() => {
        if (activeTrace === prevActiveRef.current)
            return;
        prevActiveRef.current = activeTrace;
        applyFadeSolo();
    }, [activeTrace, applyFadeSolo]);
    // Suppress native hover when customHover is active
    const finalData = useMemo(() => {
        if (!customHover)
            return styledData;
        return styledData.map(trace => {
            const t = trace;
            const patched = { ...t, hoverinfo: 'none' };
            delete patched.hovertemplate;
            return patched;
        });
    }, [styledData, customHover]);
    // --- Linked traces: secondary traces that follow the active legend item ---
    // Store callback in ref to avoid re-render on callback identity change.
    const linkedTracesFnRef = useRef(linkedTracesFn);
    linkedTracesFnRef.current = linkedTracesFn;
    const linkedCountRef = useRef(0);
    // Compute initial linked traces (with no active trace) for the first render.
    // This is only used for the initial Plotly.react call; subsequent updates
    // use Plotly.restyle to avoid the hover-reset re-render loop.
    const initialLinked = useMemo(() => {
        if (!linkedTracesFn)
            return [];
        return linkedTracesFn(null, data);
        // eslint-disable-next-line react-hooks/exhaustive-deps -- intentionally only depends on data
    }, [data, !!linkedTracesFn]);
    // Append linked traces to finalData for Plotly.react
    const plotData = useMemo(() => {
        if (initialLinked.length === 0) {
            linkedCountRef.current = 0;
            return finalData;
        }
        linkedCountRef.current = initialLinked.length;
        return [...finalData, ...initialLinked];
    }, [finalData, initialLinked]);
    // Forward brush selection changes to callback
    useEffect(() => {
        if (brushOpt && onBrushChange)
            onBrushChange(brushSelection);
    }, [brushOpt, onBrushChange, brushSelection]);
    // Raise the active trace's SVG group above others (SVG paints last-on-top)
    const effectiveActiveTrace = highlight ? highlight.activeTrace : activeTrace;
    const raiseActiveTrace = useCallback(() => {
        const plotDiv = plotDivRef.current;
        if (!plotDiv || !effectiveActiveTrace)
            return;
        const idx = plotData.findIndex(t => t.name === effectiveActiveTrace);
        if (idx < 0)
            return;
        const traceGroups = plotDiv.querySelectorAll('.plot .trace');
        const el = traceGroups[idx];
        if (el?.parentNode)
            el.parentNode.appendChild(el);
    }, [effectiveActiveTrace, plotData]);
    const useInternalLegend = !highlight;
    const afterRender = useCallback((isInit) => {
        // Always attach legend handlers if hover callbacks are provided (even when fade is disabled)
        if (useInternalLegend && (!disableLegendHover || onActiveTraceChange || onHoverTraceChange)) {
            if (isInit)
                legendHandlers.onInitialized();
            else
                legendHandlers.onUpdate();
        }
        if (!disableHoverDismiss)
            hoverDismiss();
        if (brushOpt)
            brushSetup();
        if (onTraceReorder)
            dragReorderHandlers.onUpdate();
        raiseActiveTrace();
        applyLegendBold();
        applyAxisFade();
        // Reapply fade/solo: Plotly.react resets `visible` flags to defaults on
        // new trace arrays, so if solo was pinned before a data change, we need
        // to restore `visible: 'legendonly'` / opacity on the fresh traces.
        applyFadeSolo();
        annotationSetup();
        onAfterPlot?.();
        if (isInit)
            userOnInit?.();
        else
            userOnUpdate?.();
    }, [useInternalLegend, disableLegendHover, onActiveTraceChange, onHoverTraceChange, disableHoverDismiss, brushOpt, onTraceReorder, legendHandlers, hoverDismiss, brushSetup, dragReorderHandlers, raiseActiveTrace, applyLegendBold, applyAxisFade, applyFadeSolo, annotationSetup, onAfterPlot, userOnInit, userOnUpdate]);
    // Track pltly's own handlers so we can remove only those on re-bind,
    // without wiping Plotly's internal handlers (which live on a separate
    // emitter) or any user-added handlers outside pltly.
    const pltlyHandlersRef = useRef(new Map());
    // Plotly event wiring (called after each Plotly.react when initializedRef was reset)
    const bindEvents = useCallback((plotDiv) => {
        const el = plotDiv;
        // Remove only pltly's previously-bound handlers (not all listeners)
        for (const [evt, fn] of pltlyHandlersRef.current) {
            el.removeListener?.(evt, fn);
        }
        pltlyHandlersRef.current.clear();
        const bind = (evt, fn) => {
            el.on?.(evt, fn);
            pltlyHandlersRef.current.set(evt, fn);
        };
        bind('plotly_legendclick', (event) => {
            if (isDragging())
                return false;
            // Always intercept clicks when callbacks are provided (prevents Plotly's native toggle)
            if (useInternalLegend && (!disableSoloTrace || onActiveTraceChange)) {
                return onLegendClick(event);
            }
            return userOnLegendClick?.(event) ?? true;
        });
        bind('plotly_legenddoubleclick', () => {
            if (isDragging())
                return false;
            userOnResetSolo?.();
            if (useInternalLegend && (!disableSoloTrace || onActiveTraceChange)) {
                return onLegendDoubleClick();
            }
            return userOnLegendDoubleClick?.() ?? true;
        });
        if (onRelayout)
            bind('plotly_relayout', onRelayout);
        if (onDoubleClick)
            bind('plotly_doubleclick', onDoubleClick);
        if (customHover) {
            bind('plotly_hover', customHover.handleHover);
            bind('plotly_unhover', customHover.handleUnhover);
            bind('plotly_click', customHover.handleClick);
        }
        else {
            if (userOnHover)
                bind('plotly_hover', userOnHover);
            if (userOnUnhover)
                bind('plotly_unhover', userOnUnhover);
        }
        // Annotation click/hover events are wired via native DOM in
        // useAnnotationEvents (called from afterRender), not via Plotly's
        // event emitter — see annotation-events-native-dom spec.
        // Re-apply legend bold after every Plotly render (handles deferred redraws
        // that recreate legend SVG after applyLegendBold already ran)
        bind('plotly_afterplot', applyLegendBold);
    }, [useInternalLegend, disableSoloTrace, onActiveTraceChange, onLegendClick, onLegendDoubleClick, userOnLegendClick, userOnLegendDoubleClick, userOnHover, userOnUnhover, onRelayout, onDoubleClick, customHover, isDragging, applyLegendBold]);
    // Outside-click dismiss: any document-level click outside legend items /
    // trace data points / annotations / `[data-pltly-keep-pin]` regions resets
    // solo state. Consumers can opt out specific controls by marking them (or
    // any ancestor) with `data-pltly-keep-pin`.
    useEffect(() => {
        if (disableSoloDismiss)
            return;
        // Even with disableSoloTrace, the caller may still be tracking pin state
        // via onActiveTraceChange and will want outside-click to unpin.
        if (disableSoloTrace && !onActiveTraceChange)
            return;
        const handler = (e) => {
            const target = e.target;
            if (!target)
                return;
            // Don't unpin if clicking on a legend item (handled by plotly_legendclick)
            if (target.closest('.legend .traces'))
                return;
            // Don't unpin if clicking on a trace data point
            if (target.closest('.trace'))
                return;
            // Don't unpin if clicking on an annotation (handled by plotly_clickannotation).
            // Check both DOM (.annotation) and the ref flag — Plotly's drag cover
            // intercepts mouseup so the DOM target may be the cover, not .annotation.
            if (target.closest('.annotation') || annotationClickRef.current)
                return;
            // Consumer opt-out: any element marked `data-pltly-keep-pin` (or a
            // descendant) is treated as sticky — clicks there don't dismiss.
            if (target.closest('[data-pltly-keep-pin]'))
                return;
            resetSolo();
            userOnResetSolo?.();
        };
        document.addEventListener('mouseup', handler);
        document.addEventListener('touchend', handler);
        return () => {
            document.removeEventListener('mouseup', handler);
            document.removeEventListener('touchend', handler);
        };
    }, [disableSoloTrace, disableSoloDismiss, onActiveTraceChange, resetSolo, userOnResetSolo]);
    const providerLoader = usePlotlyLoader();
    const loadPlotly = useMemo(() => {
        if (typeof plotlyProp === 'function')
            return plotlyProp;
        if (plotlyProp)
            return () => Promise.resolve(plotlyProp);
        if (providerLoader)
            return providerLoader;
        // Check for globally loaded Plotly (e.g. CDN script tag)
        const win = window.Plotly;
        if (win)
            return () => Promise.resolve(win);
        // No Plotly source configured — provide or use PlotlyProvider
        return null;
    }, [plotlyProp, providerLoader]);
    // Call Plotly.react() when data/layout/config change
    useEffect(() => {
        const plotDiv = plotDivRef.current;
        if (!plotDiv || width <= 0 || !loadPlotly)
            return;
        loadPlotly().then(P => {
            if (!plotDivRef.current)
                return;
            plotDivRef.current._Plotly = P;
            plotDivRef.current._linkedTracesFn = linkedTracesFnRef.current;
            P.react(plotDivRef.current, plotData, mergedLayout, mergedConfig).then(() => {
                if (!initializedRef.current) {
                    initializedRef.current = true;
                    bindEvents(plotDivRef.current);
                    afterRender(true);
                }
                else {
                    afterRender(false);
                }
            });
        });
        // Reset initialized flag on cleanup so bindEvents runs again after
        // StrictMode remount or dep change (Plotly.purge in the unmount effect
        // removes all event bindings, so they must be re-bound).
        return () => { initializedRef.current = false; };
    }, [plotData, mergedLayout, mergedConfig, width, afterRender, bindEvents, loadPlotly]);
    // When activeTrace changes, restyle linked traces via Plotly.restyle
    // (bypasses React render cycle, avoids hover-reset loop).
    useEffect(() => {
        const fn = linkedTracesFnRef.current;
        if (!fn || linkedCountRef.current === 0)
            return;
        const plotDiv = plotDivRef.current;
        if (!plotDiv)
            return;
        const activeData = activeTrace ? data.find(t => t.name === activeTrace) ?? null : null;
        const linked = fn(activeData, data);
        if (linked.length === 0)
            return;
        // Load Plotly and restyle just the linked trace indices. In 'fade' mode
        // pin the axes so Plotly doesn't re-autorange on y-data changes; in 'hide'
        // mode let autorange recompute for the now-smaller visible set.
        loadPlotly?.().then(P => {
            if (!plotDivRef.current)
                return;
            const plotDiv = plotDivRef.current;
            const layoutUpdate = {};
            if (soloModeRef.current === 'fade') {
                const yR = plotDiv._fullLayout?.yaxis?.range?.slice();
                const xR = plotDiv._fullLayout?.xaxis?.range?.slice();
                if (yR) {
                    layoutUpdate['yaxis.range'] = yR;
                    layoutUpdate['yaxis.autorange'] = false;
                }
                if (xR) {
                    layoutUpdate['xaxis.range'] = xR;
                    layoutUpdate['xaxis.autorange'] = false;
                }
            }
            const baseCount = finalData.length;
            for (let i = 0; i < linked.length; i++) {
                const traceIdx = baseCount + i;
                const trace = linked[i];
                const update = {};
                for (const key of Object.keys(trace)) {
                    const val = trace[key];
                    update[key] = Array.isArray(val) ? [val] : val;
                }
                P.update(plotDivRef.current, update, layoutUpdate, [traceIdx]);
            }
        });
    }, [activeTrace, data, finalData.length, loadPlotly]);
    // Cleanup on unmount
    useEffect(() => {
        return () => {
            annotationCleanup();
            const plotDiv = plotDivRef.current;
            if (!plotDiv || !loadPlotly)
                return;
            loadPlotly().then(P => P.purge(plotDiv));
        };
    }, [loadPlotly, annotationCleanup]);
    // Outside-touch dismiss for customHover
    useEffect(() => {
        if (!customHover)
            return;
        const container = ref.current;
        if (!container)
            return;
        const onTouchOutside = (e) => {
            if (!container.contains(e.target)) {
                if (e.target?.closest?.('[data-pltly-keep-pin]'))
                    return;
                customHover.dismiss();
            }
        };
        document.addEventListener('touchstart', onTouchOutside, { passive: true });
        return () => document.removeEventListener('touchstart', onTouchOutside);
    }, [customHover, ref]);
    const containerStyle = {
        width: '100%',
        ...(disableMobileFix ? {} : TOUCH_SAFE_STYLE),
        ...style,
    };
    const onMouseLeave = customHover?.handleMouseLeave;
    return (_jsxs("div", { ref: ref, style: containerStyle, onContextMenu: disableMobileFix ? undefined : e => e.preventDefault(), onMouseLeave: onMouseLeave, children: [width > 0
                ? _jsx("div", { ref: plotDivRef, style: { width: '100%', height: '100%' } })
                : (fallback ?? _jsx("div", { style: { width: '100%', height: '100%' } })), legendRow] }));
}
