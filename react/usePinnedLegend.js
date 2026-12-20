import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTraceLegend } from './useTraceLegend.js';
const DEFAULT_UNPIN_EXCLUDE = '.legend .traces, .plot-toggles, .filter-badge, .baseline-controls';
/**
 * High-level legend interaction hook with pin-to-select behavior.
 *
 * - **Hover** a legend item to transiently highlight its trace
 * - **Click** to "pin" (persistent selection that survives hover-out)
 * - **Click again** to unpin, **click different item** to switch pin
 * - **Click empty space** to unpin
 * - Pinned item is **bold**, others faded but hoverable (0.7 opacity cue)
 *
 * Wraps `useTraceLegend` which wraps `useLegendHover`.
 */
export function usePinnedLegend({ allItems, selectedItems, setSelectedItems, nameMap, active = true, containerRef: externalContainerRef, unpinExcludeSelectors = [], soloMode = 'fade', fadeOpacity = 0.4, }) {
    const pickerSnapshotRef = useRef([...allItems]);
    const pinnedRef = useRef(null);
    const suppressRef = useRef(null);
    const isHoverActiveRef = useRef(false);
    const legend = useTraceLegend(allItems, selectedItems, setSelectedItems, nameMap, pickerSnapshotRef.current, externalContainerRef);
    const containerRef = legend.containerRef;
    // --- Picker integration ---
    const onPickerChange = useCallback((items) => {
        pickerSnapshotRef.current = items;
        pinnedRef.current = null;
        setSelectedItems(items);
    }, [setSelectedItems]);
    // --- Plotly.restyle-based fading ---
    // Instead of changing selectedItems (which triggers full trace data recompute +
    // Plotly.react), we restyle opacity directly on the Plotly div. This is instant
    // because it only updates SVG attributes, no React render cycle.
    const restyleFade = useCallback((activeItem) => {
        const container = containerRef?.current;
        if (!container)
            return;
        const plotDiv = container.querySelector('.js-plotly-plot');
        if (!plotDiv?.data || !plotDiv._Plotly)
            return;
        const P = plotDiv._Plotly;
        const rnm = reverseNameMapRef.current;
        const indices = [];
        const updates = soloMode === 'hide'
            ? { visible: [] }
            : { opacity: [] };
        for (let i = 0; i < plotDiv.data.length; i++) {
            const trace = plotDiv.data[i];
            if (trace.showlegend === false)
                continue; // skip linked traces
            indices.push(i);
            if (!activeItem) {
                if (soloMode === 'hide') {
                    updates.visible.push(true);
                }
                else {
                    updates.opacity.push(undefined);
                }
            }
            else {
                const item = rnm ? rnm[trace.name] : trace.name;
                const isActive = (item || trace.name) === activeItem;
                if (soloMode === 'hide') {
                    updates.visible.push(isActive ? true : 'legendonly');
                }
                else {
                    updates.opacity.push(isActive ? 1 : fadeOpacity);
                }
            }
        }
        if (indices.length > 0) {
            P.restyle(plotDiv, updates, indices);
        }
        // Update linked traces (e.g. rolling avg) — find the active trace data
        // and call the linkedTraces callback stored by Plot on the div.
        const linkedFn = plotDiv._linkedTracesFn;
        if (linkedFn) {
            const allData = plotDiv.data.filter((t) => t.showlegend !== false);
            const activeTrace = activeItem
                ? allData.find((t) => {
                    const item = rnm ? rnm[t.name] : t.name;
                    return (item || t.name) === activeItem;
                }) ?? null
                : null;
            const linked = linkedFn(activeTrace, allData);
            // Restyle linked trace indices (they're at the end of the data array)
            const linkedIndices = plotDiv.data
                .map((t, i) => t.showlegend === false ? i : -1)
                .filter((i) => i >= 0);
            for (let j = 0; j < Math.min(linked.length, linkedIndices.length); j++) {
                const lt = linked[j];
                P.restyle(plotDiv, {
                    y: [lt.y],
                    'line.color': [lt.line?.color],
                }, [linkedIndices[j]]);
            }
        }
    }, [containerRef]);
    // --- Hover effect ---
    const prevHoveredRef = useRef(null);
    useEffect(() => {
        if (!active)
            return;
        if (legend.hoveredItem === prevHoveredRef.current)
            return;
        prevHoveredRef.current = legend.hoveredItem;
        if (pinnedRef.current)
            return;
        if (legend.hoveredItem) {
            if (suppressRef.current && suppressRef.current !== legend.hoveredItem) {
                suppressRef.current = null;
            }
            if (suppressRef.current)
                return;
            isHoverActiveRef.current = true;
            restyleFade(legend.hoveredItem);
        }
        else {
            suppressRef.current = null;
            if (isHoverActiveRef.current) {
                isHoverActiveRef.current = false;
                restyleFade(null);
            }
        }
    }, [legend.hoveredItem, active, restyleFade]);
    // --- Click handler: pin/unpin/switch ---
    // Pin changes trigger a lightweight state bump (pinVersion) so effectiveLegend
    // recomputes and applyPinnedStyling re-runs, WITHOUT changing selectedItems
    // (which would cause expensive trace data recomputation + Plotly.react).
    const [pinVersion, setPinVersion] = useState(0);
    const onLegendClick = useCallback((event) => {
        if (!active)
            return legend.onLegendClick(event);
        if (!legend.hoveredItem)
            return false;
        if (pinnedRef.current === legend.hoveredItem) {
            // Unpin
            pinnedRef.current = null;
            suppressRef.current = legend.hoveredItem;
            isHoverActiveRef.current = false;
            restyleFade(null);
        }
        else {
            // Pin (or switch pin)
            pinnedRef.current = legend.hoveredItem;
            isHoverActiveRef.current = false;
            restyleFade(legend.hoveredItem);
        }
        setPinVersion((n) => n + 1);
        return false;
    }, [legend.hoveredItem, active, restyleFade]);
    // --- Effective legend (strips hover when pinned/suppressed) ---
    const reverseNameMap = useMemo(() => {
        if (!nameMap)
            return null;
        return Object.fromEntries(Object.entries(nameMap).map(([k, v]) => [v, k]));
    }, [nameMap]);
    // Stable isFaded callback — reads from refs so it never changes identity.
    // This prevents downstream useMemo deps (e.g. BridgeTunnel's trace builder)
    // from recomputing on every hover change, which would trigger Plotly.react
    // and cause legend item flicker.
    const selectedItemsRef = useRef(selectedItems);
    selectedItemsRef.current = selectedItems;
    const isAllSelectedRef = useRef(legend.isAllSelected);
    isAllSelectedRef.current = legend.isAllSelected;
    const reverseNameMapRef = useRef(reverseNameMap);
    reverseNameMapRef.current = reverseNameMap;
    const stableIsFaded = useCallback((traceName) => {
        // Pin takes priority over selectedItems (which reflect hover state)
        if (pinnedRef.current) {
            const rnm = reverseNameMapRef.current;
            const item = rnm ? rnm[traceName] : traceName;
            return (item || traceName) !== pinnedRef.current;
        }
        if (isAllSelectedRef.current)
            return false;
        const rnm = reverseNameMapRef.current;
        const item = rnm ? rnm[traceName] : traceName;
        const sel = selectedItemsRef.current;
        const key = item || traceName;
        return !sel.includes(key);
    }, []);
    const effectiveLegend = useMemo(() => {
        // When pinned, always return pinned state regardless of hover.
        if (pinnedRef.current) {
            const pinnedName = nameMap?.[pinnedRef.current] ?? pinnedRef.current;
            return {
                ...legend,
                activeItem: pinnedName,
                isFaded: stableIsFaded,
            };
        }
        // Suppress hover on just-unpinned trace (prevents flash before mouseout)
        if (suppressRef.current && suppressRef.current === legend.hoveredItem) {
            return {
                ...legend,
                activeItem: null,
                isFaded: stableIsFaded,
            };
        }
        return { ...legend, isFaded: stableIsFaded };
        // eslint-disable-next-line react-hooks/exhaustive-deps -- pinVersion triggers recompute when pinnedRef changes
    }, [legend, nameMap, stableIsFaded, pinVersion]);
    // --- Effective items (hover-inclusive, respects pin/suppress) ---
    const effectiveItems = useMemo(() => {
        if (pinnedRef.current)
            return [pinnedRef.current];
        if (active && legend.hoveredItem && suppressRef.current !== legend.hoveredItem) {
            return [legend.hoveredItem];
        }
        return legend.isAllSelected ? [...allItems] : selectedItems;
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [active, legend.hoveredItem, legend.isAllSelected, allItems, selectedItems, pinVersion]);
    // --- Pinned styling (CSS class + opacity) ---
    // Uses CSS classes instead of inline fontWeight so styling survives Plotly.react
    // DOM resets. Plotly doesn't touch class attributes on legend SVG elements.
    const applyPinnedStyling = useCallback(() => {
        const container = containerRef?.current;
        if (!container)
            return;
        const pinnedItem = pinnedRef.current;
        const pinnedName = pinnedItem ? (nameMap?.[pinnedItem] ?? pinnedItem) : null;
        const hoveredName = legend.hoverTrace;
        const traceNames = legend.traceNames;
        container.querySelectorAll('.legend .traces').forEach(traceEl => {
            const svg = traceEl;
            const textEl = traceEl.querySelector('.legendtext');
            if (!textEl)
                return;
            const name = textEl.textContent?.trim() ?? '';
            if (!traceNames.includes(name))
                return;
            svg.style.pointerEvents = '';
            if (pinnedName) {
                if (name === pinnedName) {
                    svg.classList.add('pltly-pinned');
                    svg.classList.remove('pltly-faded', 'pltly-hover-cue');
                    svg.style.opacity = '1';
                }
                else if (name === hoveredName) {
                    svg.classList.add('pltly-hover-cue');
                    svg.classList.remove('pltly-pinned', 'pltly-faded');
                    svg.style.opacity = '0.7';
                }
                else {
                    svg.classList.add('pltly-faded');
                    svg.classList.remove('pltly-pinned', 'pltly-hover-cue');
                    svg.style.opacity = '0.4';
                }
            }
            else {
                svg.classList.remove('pltly-pinned', 'pltly-faded', 'pltly-hover-cue');
                svg.style.opacity = '';
            }
        });
    }, [containerRef, legend.hoverTrace, legend.traceNames, nameMap]);
    // Inject CSS rule for pinned bold (once per document)
    useEffect(() => {
        const id = 'pltly-pinned-style';
        if (document.getElementById(id))
            return;
        const style = document.createElement('style');
        style.id = id;
        style.textContent = `.pltly-pinned .legendtext { font-weight: 700 !important; }`;
        document.head.appendChild(style);
    }, []);
    useEffect(() => {
        applyPinnedStyling();
    }, [selectedItems, applyPinnedStyling, legend.hoveredItem]);
    const onAfterPlot = useCallback(() => {
        legend.attachLegend();
        applyPinnedStyling();
    }, [legend.attachLegend, applyPinnedStyling]);
    // --- Container click to unpin ---
    const excludeSelector = [DEFAULT_UNPIN_EXCLUDE, ...unpinExcludeSelectors].join(', ');
    const onContainerClick = useCallback((e) => {
        if (!pinnedRef.current)
            return;
        const target = e.target;
        if (target.closest(excludeSelector))
            return;
        pinnedRef.current = null;
        suppressRef.current = null;
        setSelectedItems([...pickerSnapshotRef.current]);
    }, [setSelectedItems, excludeSelector]);
    // --- Clear pin (for filter badge × buttons, keyboard shortcuts) ---
    const clearPin = useCallback(() => {
        pinnedRef.current = null;
        suppressRef.current = null;
        setSelectedItems([...pickerSnapshotRef.current]);
    }, [setSelectedItems]);
    return {
        containerRef,
        traceNames: legend.traceNames,
        hoverTrace: legend.hoverTrace,
        hoveredItem: legend.hoveredItem,
        onLegendDoubleClick: legend.onLegendDoubleClick,
        activeItem: effectiveLegend.activeItem,
        isAllSelected: effectiveLegend.isAllSelected,
        isFaded: effectiveLegend.isFaded,
        effectiveItems,
        onLegendClick: onLegendClick,
        onAfterPlot,
        onContainerClick,
        onPickerChange,
        clearPin,
        isPinned: pinnedRef.current !== null,
    };
}
