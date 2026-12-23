/**
 * `o` without its `undefined` values, so `{ ...dflt, ...defined(o) }` keeps `dflt`'s there. plotly's `coerce`
 * treats an `undefined` attribute as unset (and its templates fill those in), so callers writing
 * `size: narrow ? 10 : undefined` get the default, not `undefined`.
 */
export declare function defined<T extends object>(o: T | undefined): T;
