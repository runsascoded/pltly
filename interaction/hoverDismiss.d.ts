import { type Point } from './tap.js';
export interface HoverDismissOpts {
    /** Remove the hover (labels, spikes). */
    clear: () => void;
    /** A tap/click here keeps the hover (it is on the plot area, where a tap shows one). */
    keep: (target: Element, point: Point | null) => boolean;
    /** Clear again this long after a drag ends (plotly draws a late hover at the release point). */
    settleMs?: number;
    /** A drag that ends now keeps the hover (e.g. it scrubbed the hover along the plot). */
    keepDrag?: () => boolean;
}
/**
 * Document-level hover dismissal, renderer-agnostic: a drag/scroll (pointer moved beyond the tap
 * threshold, `./tap`) or a gesture with two fingers clears the hover even when it ends on the plot; a
 * genuine tap/click clears it unless `keep` claims the target. Returns a cleanup function.
 */
export declare function listenHoverDismiss({ clear, keep, settleMs, keepDrag }: HoverDismissOpts): () => void;
