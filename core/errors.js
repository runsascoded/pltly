/** `e` as an `Error` (a thrown string or other value becomes its message). */
export const toError = (e) => e instanceof Error ? e : new Error(String(e));
/**
 * Hands a plot's failures to `onError`, but not one like the last it handed on (same name and message) until
 * `clear()`, when the plot draws. An `onError` that re-renders the app, with new `data` / `layout` objects, retries
 * the plot, and would otherwise report (and re-render) without end.
 */
export function errorReporter() {
    let last = null;
    return {
        report(e, onError) {
            const error = toError(e);
            const id = `${error.name}: ${error.message}`;
            if (id === last)
                return;
            last = id;
            onError(error);
        },
        clear() { last = null; },
    };
}
