export interface LegendPinItemProps {
    active: boolean;
    faded: boolean;
    pinned: boolean;
    onMouseEnter: () => void;
    onMouseLeave: () => void;
    onClick: () => void;
}
export interface UseLegendPinReturn<T extends string> {
    /** Currently active item (pinned > hovered, null = none) */
    activeItem: T | null;
    /** Currently pinned item (null = no pin) */
    pinnedItem: T | null;
    /** Effective hover (null when suppressed after unpin) */
    hovered: T | null;
    /** Get props to spread onto a `<LegendItem>` */
    getItemProps: (name: T) => LegendPinItemProps;
    /** Force-clear pin (for outside-click handlers, reset-all) */
    clear: () => void;
}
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
export declare function useLegendPin<T extends string>(items: readonly T[]): UseLegendPinReturn<T>;
