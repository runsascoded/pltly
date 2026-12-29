/** Where a tip goes: a part's box (viewport px), and its item's text color */
export interface TipAnchor {
    left: number;
    right: number;
    top: number;
    bottom: number;
    color: string;
}
/** A part's anchor: its box, and `text`'s color (its computed `fill`, an SVG text's; else `color`) */
export declare function tipAnchor(box: Pick<DOMRect, 'left' | 'right' | 'top' | 'bottom'>, text: Element | null): TipAnchor;
/** A tip: centered over its part (under it, when there's no room above), kept inside the window */
export declare function LegendTip({ text, anchor }: {
    text: string;
    anchor: TipAnchor;
}): import("react/jsx-runtime").JSX.Element;
/** Whether this screen hovers (a mouse): a tip shows only there (a touch's emulated hover would leave it up) */
export declare const canHover: () => boolean;
