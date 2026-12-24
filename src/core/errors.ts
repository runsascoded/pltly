/** `e` as an `Error` (a thrown string or other value becomes its message). */
export const toError = (e: unknown): Error => e instanceof Error ? e : new Error(String(e))

export interface ErrorReporter {
  report(e: unknown, onError: (error: Error) => void): void
  /** The plot drew. */
  clear(): void
}

/**
 * Hands a plot's failures to `onError`, but not one like the last it handed on (same name and message) until
 * `clear()`, when the plot draws. An `onError` that re-renders the app, with new `data` / `layout` objects, retries
 * the plot, and would otherwise report (and re-render) without end.
 */
export function errorReporter(): ErrorReporter {
  let last: string | null = null
  return {
    report(e: unknown, onError: (error: Error) => void) {
      const error = toError(e)
      const id = `${error.name}: ${error.message}`
      if (id === last) return
      last = id
      onError(error)
    },
    clear() { last = null },
  }
}
