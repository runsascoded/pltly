/** Max pointer travel (px) between down and up for a gesture to count as a
 *  tap/click rather than a scroll/drag. */
export declare const TAP_MOVE_THRESHOLD = 10;
export type Point = {
    x: number;
    y: number;
};
/** Client coordinates of a mouse or touch event. `touchend` carries its point
 *  in `changedTouches` (`touches` is empty by then). */
export declare function pointOf(e: Event): Point | null;
/** Whether a gesture from `start` to `end` moved too far to be a tap. Unknown
 *  endpoints (e.g. a `mousedown` swallowed before reaching `document`) count
 *  as a tap, preserving pre-threshold behavior. */
export declare function movedBeyondTap(start: Point | null, end: Point | null): boolean;
