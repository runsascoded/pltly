/** Both handlers, one after the other; either alone; or neither (`undefined`). Internal: both backends' `<Plot>` call
 *  the app's `onHover` / `onUnhover` / `onClick` after the hover dock's (or a `customHover`'s). */
export declare function both<E>(a?: (e: E) => void, b?: (e: E) => void): ((e: E) => void) | undefined;
