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
/** Whether `e` is a `TouchEvent` (without the constructor, which desktop Firefox lacks). */
export declare const isTouchEvent: (e: Event) => e is TouchEvent;
/** The end of a touch sequence: its first finger's start (when recorded), its last finger's end, and whether a second
 *  finger came down (then it's never a tap). */
export interface TouchSequenceEnd {
    start: Point | null;
    end: Point | null;
    multi: boolean;
}
/**
 * One touch sequence, from its first finger down to its last finger up, for telling taps from drags. Call `down` on
 * each `touchstart` (only the first finger's point counts; pass `null` to not count it), and `up` on each `touchend`:
 * `undefined` while a finger is still down, then the sequence's `TouchSequenceEnd`. Two fingers (in one event, or
 * one per finger, as Chrome sends them) make it `multi`, wherever one lifts.
 */
export declare function touchSequence(): {
    down: (e: TouchEvent, p?: Point | null) => void;
    up: (e: TouchEvent) => TouchSequenceEnd | undefined;
};
