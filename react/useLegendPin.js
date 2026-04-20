import { useState, useCallback, useRef, useMemo } from 'react';
/**
 * Hover + pin state manager for custom legends built with `<LegendItem>`.
 *
 * Handles the tricky state machine that causes bugs when consumers own it:
 * - **Re-click unpin**: clicking the pinned item unpins, but suppresses
 *   its hover until the pointer truly leaves (prevents instant re-solo)
 * - **Flush adjacency**: works correctly with gap-0 layouts where
 *   `mouseleave(A)` + `mouseenter(B)` fire back-to-back
 *
 * Generic over `T` so consumers keep their narrow string union types.
 */
export function useLegendPin(items) {
    const [hovered, setHovered] = useState(null);
    const [pinned, setPinned] = useState(null);
    const suppressRef = useRef(null);
    const effectiveHover = hovered && hovered === suppressRef.current ? null : hovered;
    const activeItem = pinned ?? effectiveHover ?? null;
    const pinnedItem = pinned;
    const getItemProps = useCallback((name) => ({
        active: activeItem === name,
        faded: activeItem !== null && activeItem !== name,
        pinned: pinned === name,
        onMouseEnter: () => {
            if (suppressRef.current && suppressRef.current !== name)
                suppressRef.current = null;
            setHovered(name);
        },
        onMouseLeave: () => {
            suppressRef.current = null;
            setHovered(prev => prev === name ? null : prev);
        },
        onClick: () => {
            setPinned(prev => {
                if (prev === name) {
                    suppressRef.current = name;
                    return null;
                }
                suppressRef.current = null;
                return name;
            });
        },
    }), [activeItem, pinned]);
    const clear = useCallback(() => {
        suppressRef.current = null;
        setPinned(null);
    }, []);
    return useMemo(() => ({
        activeItem,
        pinnedItem,
        hovered: effectiveHover,
        getItemProps,
        clear,
    }), [activeItem, pinnedItem, effectiveHover, getItemProps, clear]);
}
