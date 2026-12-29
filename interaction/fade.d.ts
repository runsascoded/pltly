/**
 * Renderer-agnostic fade/solo targets: which traces are active/inactive for a given active trace
 * name, and the per-trace style overrides that follow. Both backends consume this: the plotly
 * backend (`Plot.tsx#applyFadeSolo`) dispatches the overrides via `Plotly.restyle` (or writes them
 * into the traces of a pending `Plotly.react`), and the SVG backend merges them into the data it
 * lays out, declaratively.
 */
/** Attribute overrides for active/inactive trace styling. Nested objects (e.g.
 *  `{ line: { width: 5 } }`) and dot-path keys (`{ 'line.width': 5 }`, as `Plotly.restyle` takes
 *  them) are equivalent; `null`/`undefined` means no override. */
export type StyleOverride = Record<string, any> | null | undefined;
export type StyleFn = (trace: any, i: number) => StyleOverride;
/** Default opacity for inactive traces when neither `inactiveStyle` nor `fadeOpacity` is given. */
export declare const DEFAULT_FADE_OPACITY = 0.3;
export interface FadeOptions {
    /** `'hide'` mode never styles traces (visibility is handled by `soloVisibility`). */
    soloMode?: 'fade' | 'hide';
    fadeOpacity?: number;
    activeStyle?: StyleFn;
    inactiveStyle?: StyleFn;
}
/** The trace fields fade matching reads. */
export interface FadeTrace {
    name?: string;
    showlegend?: boolean;
    legendgroup?: string;
    hoverinfo?: string;
    line?: {
        color?: unknown;
    };
    marker?: {
        color?: unknown;
    };
    visible?: unknown;
    yaxis?: string;
}
/** Per-trace role while `active` is set: `null` when nothing is active. */
export type TraceActivity = 'active' | 'inactive' | 'exempt';
/** What's highlighted: a trace (by name, with its shadows), every trace in a `legendgroup` (a legend item's group
 *  hover, `legend.swatch.hover: 'group'`), or nothing */
export type ActiveSelection = string | {
    group: string;
} | null;
/**
 * Whether each trace counts as active for `active` (a trace name, or a `legendgroup`: its traces, shadows included).
 *
 * `showlegend:false` "shadow" traces (restart-segment lines, dashed gap bridges, faded "future"
 * segments, lightened rolling-avg overlays, etc.) follow their visible sibling instead of being
 * skipped: matching is primarily by `legendgroup`. `line.color`/`marker.color` only disambiguates
 * when a single group holds >1 visible member (e.g. tomat's `losses` group with TL (red) + VL
 * (orange), where each metric's restart shadows share its color). When a group has exactly one
 * visible member, color is IGNORED, so a shadow deliberately tinted differently from its sibling
 * (crashes' `lightenColor` 12mo overlay / `fadeColor` future segment) still matches. See
 * crashes/specs/legendgroup-shadow-fade.md for the contract both consumers signed off on.
 *
 * `showlegend:false` traces with `hoverinfo: 'skip'` are `'exempt'` — the caller-managed-opacity
 * convention for ±σ band edges, where the app drives its own restyles. (`hoverinfo: 'none'` is
 * NOT exempt.)
 */
export declare function traceActivity(traces: readonly FadeTrace[], active: ActiveSelection): (TraceActivity | null)[];
/**
 * Per-trace style overrides for `active` (index-aligned with `traces`; `null`/`undefined` = no
 * override). Active traces get `activeStyle`; inactive ones `inactiveStyle`, defaulting to
 * `{ opacity: fadeOpacity ?? 0.3 }`. Nothing is styled when no trace is active, for exempt
 * traces, or in `'hide'` mode.
 */
export declare function fadeTargets(traces: readonly FadeTrace[], active: ActiveSelection, opts?: FadeOptions): StyleOverride[];
/**
 * `soloMode: 'hide'`: every legend-visible trace except `active` becomes `visible: 'legendonly'`
 * (`showlegend:false` traces are left alone). Returns `traces` itself when nothing is active.
 */
export declare function soloVisibility<T extends FadeTrace>(traces: readonly T[], active: string | null): readonly T[];
/** The y axes (`'y'`, `'y2'`, …) that `soloVisibility` leaves nothing on. They keep their range: with
 *  no data, autoranging would give them plotly's meaningless default. */
export declare function soloEmptiedYAxes(traces: readonly FadeTrace[], active: string | null): string[];
/** Flatten a nested style object (`{ line: { width: 5 } }`) to dot-paths (`{ 'line.width': 5 }`),
 *  as `Plotly.restyle` takes them. Arrays are leaf values. */
export declare function flattenStyle(obj: Record<string, any>, prefix?: string): Record<string, any>;
/** Deep-merge a style override into a trace (objects merged, everything else replaced), without
 *  mutating either. `null`/`undefined` override values delete the attribute (like a `restyle` to
 *  `null`, which resets to the default). Dot-path keys (`'line.width'`) address nested attributes. */
export declare function applyStyle<T extends object>(trace: T, style: StyleOverride): T;
