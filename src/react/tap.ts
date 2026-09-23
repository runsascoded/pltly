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
