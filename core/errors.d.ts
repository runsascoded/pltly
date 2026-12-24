/** `e` as an `Error` (a thrown string or other value becomes its message). */
export declare const toError: (e: unknown) => Error;
export interface ErrorReporter {
    report(e: unknown, onError: (error: Error) => void): void;
    /** The plot drew. */
    clear(): void;
}
/**
 * Hands a plot's failures to `onError`, but not one like the last it handed on (same name and message) until
 * `clear()`, when the plot draws. An `onError` that re-renders the app, with new `data` / `layout` objects, retries
 * the plot, and would otherwise report (and re-render) without end.
 */
export declare function errorReporter(): ErrorReporter;
