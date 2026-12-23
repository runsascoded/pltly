/**
 * `o` without its `undefined` values, so `{ ...dflt, ...defined(o) }` keeps `dflt`'s there. plotly's `coerce`
 * treats an `undefined` attribute as unset (and its templates fill those in), so callers writing
 * `size: narrow ? 10 : undefined` get the default, not `undefined`.
 */
export function defined<T extends object>(o: T | undefined): T {
  const out: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(o ?? {})) if (v !== undefined) out[k] = v
  return out as T
}
