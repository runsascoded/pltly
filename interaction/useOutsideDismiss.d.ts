/** Elements whose clicks never dismiss: either backend's legend items, and consumer opt-outs. */
export declare const KEEP_PIN_SELECTOR = ".legend .traces, .pltly-legend-item, [data-pltly-keep-pin]";
/**
 * Outside-click/tap dismiss, renderer-agnostic: a document-level click whose target isn't a legend
 * item, a `[data-pltly-keep-pin]` region (or descendant), or anything `keep(target)` claims calls
 * `onDismiss`. Only genuine taps/clicks count: the `touchend` ending a page scroll (or the
 * `mouseup` ending a drag) moved beyond the tap threshold (`./tap`) and is ignored.
 *
 * `keep` / `onDismiss` are read through refs, so only `enabled` (re)registers the listeners.
 */
export declare function useOutsideDismiss(enabled: boolean, onDismiss: () => void, keep?: (target: Element) => boolean): void;
