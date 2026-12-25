/** Max pointer travel (px) between down and up for a gesture to count as a
 *  tap/click rather than a scroll/drag. */
export const TAP_MOVE_THRESHOLD = 10

export type Point = { x: number; y: number }

const { hypot } = Math

/** Client coordinates of a mouse or touch event. `touchend` carries its point
 *  in `changedTouches` (`touches` is empty by then). */
export function pointOf(e: Event): Point | null {
  if (typeof TouchEvent !== 'undefined' && e instanceof TouchEvent) {
    const t = e.changedTouches[0] ?? e.touches[0]
    return t ? { x: t.clientX, y: t.clientY } : null
  }
  const { clientX: x, clientY: y } = e as MouseEvent
  return { x, y }
}

/** Whether a gesture from `start` to `end` moved too far to be a tap. Unknown
 *  endpoints (e.g. a `mousedown` swallowed before reaching `document`) count
 *  as a tap, preserving pre-threshold behavior. */
export function movedBeyondTap(start: Point | null, end: Point | null): boolean {
  return !!start && !!end && hypot(end.x - start.x, end.y - start.y) > TAP_MOVE_THRESHOLD
}

/** Whether `e` is a `TouchEvent` (without the constructor, which desktop Firefox lacks). */
export const isTouchEvent = (e: Event): e is TouchEvent => 'touches' in e

/** The end of a touch sequence: its first finger's start (when recorded), its last finger's end, and whether a second
 *  finger came down (then it's never a tap). */
export interface TouchSequenceEnd { start: Point | null, end: Point | null, multi: boolean }

/**
 * One touch sequence, from its first finger down to its last finger up, for telling taps from drags. Call `down` on
 * each `touchstart` (only the first finger's point counts; pass `null` to not count it), and `up` on each `touchend`:
 * `undefined` while a finger is still down, then the sequence's `TouchSequenceEnd`. Two fingers (in one event, or
 * one per finger, as Chrome sends them) make it `multi`, wherever one lifts.
 */
export function touchSequence(): { down: (e: TouchEvent, p?: Point | null) => void, up: (e: TouchEvent) => TouchSequenceEnd | undefined } {
  let start: Point | null = null
  let multi = false
  return {
    down(e, p = pointOf(e)) {
      if (e.touches.length > 1) multi = true
      else { start = p; multi = false }
    },
    up(e) {
      if (e.touches.length) { multi = true; return undefined }
      const out = { start, end: pointOf(e), multi }
      start = null
      multi = false
      return out
    },
  }
}
