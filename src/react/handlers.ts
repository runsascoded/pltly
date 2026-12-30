/** Both handlers, one after the other; either alone; or neither (`undefined`). Internal: both backends' `<Plot>` call
 *  the app's `onHover` / `onUnhover` / `onClick` after the hover dock's (or a `customHover`'s). */
export function both<E>(a?: (e: E) => void, b?: (e: E) => void): ((e: E) => void) | undefined {
  return a && b ? e => { a(e); b(e) } : a ?? b
}
