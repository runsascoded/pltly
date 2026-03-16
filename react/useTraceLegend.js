import { useCallback, useMemo, useRef } from 'react';
import { useLegendHover } from './useLegendHover';
/**
 * Legend interaction hook for selection-based plots (stacked bars, multi-series).
 *
 * Wraps `useLegendHover` with:
 * - `nameMap` (item key → display name) for indirect trace naming
 * - `isFaded(traceName)` based on selection state + hover
 * - Legend DOM opacity styling via `attachLegend()`
 * - Solo/restore click behavior
 *
 * For pin-to-select behavior, wrap with `usePinnedLegend`.
 */
export function useTraceLegend(allItems, selectedItems, setSelectedItems, nameMap, 
/** Items to restore when un-soloing via LI click (defaults to allItems). */
restoreItems, 
/** Optional external containerRef (for shared-ref cases). */
externalContainerRef) {
    const traceName = useCallback((item) => nameMap?.[item] ?? item, [nameMap]);
    const reverseMap = useMemo(() => {
        if (!nameMap)
            return null;
        return Object.fromEntries(Object.entries(nameMap).map(([k, v]) => [v, k]));
    }, [nameMap]);
    const itemForTrace = useCallback((name) => reverseMap ? reverseMap[name] : (allItems.includes(name) ? name : undefined), [reverseMap, allItems]);
    const traceNames = useMemo(() => allItems.map(item => traceName(item)), [allItems, traceName]);
    const internalRef = useRef(null);
    const containerRef = externalContainerRef ?? internalRef;
    const { hoverTrace, handlers: legendHandlers } = useLegendHover(containerRef, traceNames);
    const isAllSelected = selectedItems.length === 0 || selectedItems.length >= allItems.length;
    const onLegendClick = useCallback((event) => {
        const name = event.data[event.curveNumber]?.name;
        if (!name || !traceNames.includes(name))
            return false;
        const item = itemForTrace(name);
        if (!item)
            return false;
        if (selectedItems.length === 1 && selectedItems[0] === item) {
            setSelectedItems([...(restoreItems ?? allItems)]);
        }
        else {
            setSelectedItems([item]);
        }
        return false;
    }, [allItems, selectedItems, setSelectedItems, itemForTrace, traceNames, restoreItems]);
    const onLegendDoubleClick = useCallback(() => {
        setSelectedItems([...(restoreItems ?? allItems)]);
        return false;
    }, [allItems, restoreItems, setSelectedItems]);
    const hoveredItem = hoverTrace ? itemForTrace(hoverTrace) ?? null : null;
    const singleSelected = !isAllSelected && selectedItems.length === 1 ? selectedItems[0] : null;
    const activeItem = hoveredItem ?? singleSelected;
    const effectiveItems = useMemo(() => hoveredItem ? [hoveredItem] : (isAllSelected ? [...allItems] : selectedItems), [hoveredItem, isAllSelected, allItems, selectedItems]);
    const selectedSet = useMemo(() => new Set(isAllSelected ? allItems : selectedItems), [isAllSelected, allItems, selectedItems]);
    const isFaded = useCallback((name) => {
        const item = itemForTrace(name);
        if (!item)
            return false;
        if (hoverTrace)
            return name !== hoverTrace;
        if (isAllSelected)
            return false;
        return !selectedSet.has(item);
    }, [hoverTrace, isAllSelected, selectedSet, itemForTrace]);
    /** Reattach legend hover handlers + apply faded opacity to legend items.
     *  Call from `onAfterPlot`. */
    const attachLegend = useCallback(() => {
        legendHandlers.onUpdate();
        const container = containerRef.current;
        if (!container)
            return;
        const legendTraces = container.querySelectorAll('.legend .traces');
        legendTraces.forEach(traceEl => {
            const textEl = traceEl.querySelector('.legendtext');
            if (!textEl)
                return;
            const name = textEl.textContent?.trim() ?? '';
            if (!traceNames.includes(name))
                return;
            const faded = isFaded(name);
            traceEl.style.opacity = faded ? '0.4' : '1';
        });
    }, [legendHandlers, containerRef, traceNames, isFaded]);
    return {
        containerRef,
        traceNames,
        hoverTrace,
        hoveredItem,
        activeItem,
        effectiveItems,
        isAllSelected,
        isFaded,
        onLegendClick: onLegendClick,
        onLegendDoubleClick: onLegendDoubleClick,
        attachLegend,
    };
}
//# sourceMappingURL=useTraceLegend.js.map