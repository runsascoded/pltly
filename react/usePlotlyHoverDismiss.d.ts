import React from 'react';
/**
 * Dismiss Plotly hover tooltips when clicking outside the plot area, and after
 * any drag/scroll gesture (even one ending on the plot itself — otherwise the
 * hover box + spikeline plotly draws at the release point are left dangling).
 * A genuine tap/click on the plot keeps its tooltip.
 *
 * Returns a `setup` function to call from `onInitialized` / `onUpdate`.
 */
export declare function usePlotlyHoverDismiss(containerRef: React.RefObject<HTMLDivElement>): () => void;
