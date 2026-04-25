# Declarative active/inactive trace styling

## Problem

Pltly's built-in highlight (via `applyFadeSolo`) only supports **opacity-
based fade**: on `activeTrace` change it does `Plotly.restyle({opacity:
…}, [indices])` to dim non-active traces. That's the right primitive for
many plots, but consumers want richer effects:

| Consumer | Wants on active trace | Wants on others |
|----------|-----------------------|-----------------|
| `path` `MonthlyPlots` | `width: 0.25` (thinner bars), `zorder: 100`, text labels | `opacity: 0.3`, `zorder: 1` |
| `crashes` `FBM` | `width: 0.25`, `zorder: 100`, bold text labels | `opacity: 0.3` |
| `crashes` `YTD` | `line.width: 5` | `line.color: greyed`, `line.width: 1` |

Today's workaround in all three: `disableLegendHover` +
`disableSoloTrace` on `<Plot>`, then build the highlight into the
`data` prop yourself via something like `highlightTraces(data,
activeTrace)`, dispatched on `onActiveTraceChange`.

This works for small data (path's monthly, ~3K points total) but **does
not scale**. Every hover changes the `data` prop identity → React
re-renders → pltly calls `Plotly.react()` with a fresh data array →
Plotly does a full layout/redraw cycle. For YTD's 51 traces × ~365
daily points (~18K points), `Plotly.react` is ~200ms; for any
real-time hover responsiveness it has to be near zero.

A `Plotly.restyle({line.width: 5}, [activeIdx])` + `restyle({line.width:
1, line.color: …}, [otherIdxs])` round-trip is **microseconds** —
attribute mutation only, no layout pass. The bottleneck is purely the
`Plotly.react` call that the data-prop pattern forces.

Pltly already does the fast-path for opacity. We just need to
generalize.

## Proposed API

Two new props on `<Plot>` describing per-trace active/inactive styling
imperatively. Pltly applies them via `Plotly.restyle` (grouped by
distinct value, like the bar-trace-paint workaround already in place
for `applyFadeSolo`), and reapplies in `afterRender` so a subsequent
`Plotly.react` (data prop change) doesn't reset them.

```ts
type StyleOverride = {
  opacity?: number
  line?: { color?: string; width?: number; dash?: string }
  marker?: { color?: string; opacity?: number; size?: number }
  // ...whatever Plotly attrs make sense
} | null  // null = no override (use base data values)

interface PlotProps {
  // ...existing...

  /** Style applied to the active (hovered or pinned) trace. Receives the
   *  trace and its index; returns Plotly attribute overrides (or null
   *  for none). When omitted, no active-side override is applied. */
  activeStyle?: (trace: Data, i: number) => StyleOverride

  /** Style applied to inactive traces while *some* trace is active.
   *  When no trace is active, neither this nor `activeStyle` runs. */
  inactiveStyle?: (trace: Data, i: number) => StyleOverride
}
```

When both are absent, current behavior is preserved (opacity-fade for
inactive, nothing for active). When `disableLegendHover` and
`disableSoloTrace` are both set, neither runs (consumer is fully owning
behavior).

### Defaults

When `inactiveStyle` is omitted but the existing fade is enabled:
- pltly synthesizes `() => ({ opacity: fadeOpacity })` (matching today's
  behavior).

When `activeStyle` is omitted: no override, active trace renders at its
data values. Today's "bold legend text" behavior continues to apply
independently.

## Internals

`applyFadeSolo` extends to:

1. For each trace, compute `target = isActive ? activeStyle?.(t, i) :
   inactiveStyle?.(t, i)` (synthesizing the opacity default per above).
2. Group indices by the resulting attribute-bag (stringified key).
3. Per group, issue one scalar `Plotly.restyle({attr: val}, [idxs])`
   per attribute. Same grouping/scalar pattern as the bar-trace
   opacity fix — no array-form restyles.
4. Track which attributes the consumer touched (per trace) so the
   "reset on activeTrace=null" path knows what to restore.

Reset:
- For each trace previously overridden, `Plotly.restyle({attr:
  data[i].<attr>}, [i])` (back to the data value, scalar form).

The reapply-in-afterRender machinery (already in place after `ee4dd04`)
runs the same logic, so a `Plotly.react` triggered by an unrelated
data change (mode toggle, year filter) re-installs the overrides.

## Migration

### `path/www/src/MonthlyPlots.tsx`

Drop `highlightTraces` + `disableLegendHover` + `disableSoloTrace`:

```tsx
<Plot
  data={plotData}            // base, no activeYear baked in
  onActiveTraceChange={setActiveYear}
  activeStyle={(t) => ({
    width: 0.25,
    zorder: 100,
    text: (t.y as number[])?.map(v => v > 0 ? `<b>${Math.round(v / 1000)}k</b>` : ''),
    textposition: 'outside',
    textfont: { color: dark ? '#e4e4e4' : '#333', size: 11 },
    textangle: 0,
    constraintext: 'none',
    cliponaxis: false,
  })}
  inactiveStyle={() => ({ opacity: 0.3, zorder: 1 })}
  // ...
/>
```

`plotData` becomes stable across hover (no `activeYear` dep on its
`useMemo`). `Plotly.react` only fires when the underlying data
actually changes (year filter, day-type toggle, etc.).

### `crashes/www/src/njsp/FatalitiesByMonthBarsPlot.tsx`

Currently uses the `disableFade` + bake-into-data workaround (commit
`b7c56a27a5f`). After this lands, can revert to:

```tsx
<PlotWrapper
  data={data}              // no opacity:0.3 / zorder:1 baked in
  onActiveTrace={setActiveTrace}
  activeStyle={(t) => ({ width: 0.25, zorder: 100, text: …, textposition: 'outside', … })}
  inactiveStyle={() => ({ opacity: 0.3 })}
/>
```

### `crashes/www/src/njsp/YtdDeathsPlot.tsx`

The big win. Currently rebuilds 51 × ~365 traces on every hover
because `activeYear` is in the heavy `useMemo`'s deps; this is a
~200ms hover lag plus visible "ghost" trail. After this lands:

```tsx
<PlotWrapper
  data={baseTraces}                                  // stable
  onActiveTrace={setActiveTrace}
  activeStyle={() => ({ line: { width: 5 } })}
  inactiveStyle={(t) => {
    const meta = t.meta as { _baseColor: string }
    const role = (t.meta as any)._role
    return role === 'future'
      ? { line: { color: fadeColor(meta._baseColor, { opacity: greyOpacity * effectiveFadeOpacity }), width: 1 } }
      : { line: { color: fadeColor(meta._baseColor, { opacity: greyOpacity }), width: 1 } }
  }}
/>
```

Heavy `useMemo` no longer takes `activeYear` as a dep → no full
trace rebuild on hover. `Plotly.restyle` for line.width/line.color
runs in microseconds. Pin distinction (bold legend text, persistent
override) is preserved through pltly's existing `soloTrace` state.

## Implementation order

1. Plumb `activeStyle` / `inactiveStyle` props through `<Plot>`. Type
   them as `(trace: Data, i: number) => StyleOverride | null`.
2. Extend `applyFadeSolo` to compute the merged restyle payload per
   index, group by stringified value-bag, issue grouped scalar
   `Plotly.restyle` calls.
3. Bookkeeping: track per-trace which attrs are currently overridden
   so the reset path can restore precisely those (without nuking
   user-set styles in `data`).
4. Verify in `path/www/src/MonthlyPlots.tsx` (smallest data, easiest
   to reason about). Then `crashes` FBM. Then `crashes` YTD.
5. After all three are migrated, remove the now-vestigial
   `highlightTraces` helper from `path` and the
   `disableFade`/`disableSolo` workaround from `crashes` FBM.

## Non-goals

- Animated transitions between active/inactive states. Plotly's
  transitions are heavy; static restyle is fine.
- Active-style for legend text (already covered by `boldWeight`).
- Cross-plot brushing (already supported via `externalActiveTrace` /
  `soloTrace` controlled mode); this spec is purely intra-plot.

## Tests

- Unit-ish: render a `<Plot>` with `activeStyle: () => ({ line: {
  width: 5 } })`, fire `mouseover` on a legend item, assert the
  matching `<g class="trace">`'s `<path class="js-line">` has
  `stroke-width: 5px`.
- Idempotency: trigger a `Plotly.react` (e.g. mode toggle) while
  pinned; verify pin styles re-apply after the redraw.
- Reset: clear active, verify restored stroke / opacity match the
  base data values, not the overrides.
- Bar-paint regression: hover a legend on a bar plot with
  `inactiveStyle: () => ({ opacity: 0.3 })`; verify SVG bars repaint
  at 0.3 (the existing scalar-restyle grouping handles this — keep
  the bar-paint test).

## Open questions

- Should `activeStyle`/`inactiveStyle` also fire for `previewTrace`
  (the hover-over-other while pinned)? Probably no — `previewTrace`
  is the "click-to-switch signal" and shouldn't change visualization.
  Bold text already handles it.
- Function vs object form: function gives flexibility (lookup by
  trace name / index, derive from trace data), but most consumers
  return the same object regardless. Could support both:
  `activeStyle?: StyleOverride | ((trace, i) => StyleOverride)`.
- `data-pltly-keep-pin`-style attributes on traces themselves to
  opt-out per-trace? Probably YAGNI until a consumer asks.

## Implementation notes

- Settled on **function-only** form (`StyleFn = (trace, i) => StyleOverride`)
  for now; the open question about supporting an object form is deferred
  until a consumer asks. `previewTrace` does NOT fire styles (matches the
  open-question recommendation).
- `applyFadeSolo` split internally into:
  - `'hide'` mode: untouched fast path (single `visible` attr).
  - `'fade'` mode: arbitrary attrs via `activeStyle` / `inactiveStyle`.
    When `inactiveStyle` is omitted, synthesizes `() => ({ opacity: fop ?? 0.3 })`,
    preserving today's behavior. When `activeStyle` is omitted, no override
    is applied to the active trace (any previously-overridden attrs are
    restored from per-trace `_pltlyOrigs` snapshot).
- **Bookkeeping**: originals are stashed on the trace object itself
  (`trace._pltlyOrigs[attr] = original`). When `Plotly.react` swaps in
  fresh trace objects, `_pltlyOrigs` is gone and bookkeeping naturally
  resets against the new baseline — no separate "data identity changed"
  detection needed.
- **Restyle batching**: nested style objects flattened to dot-paths
  (`{ line: { width: 5 } }` → `{ 'line.width': 5 }`); grouped by
  (attr, JSON-stringified value) and issued as scalar
  `Plotly.restyle({attr: val}, [idxs])` calls (preserves bar-trace
  SVG repaint workaround). Array-typed values are wrapped (`[value]`)
  to bypass Plotly's array-form fan-out.
- **Demo + Playwright**: rather than jsdom-stubbing Plotly, added
  `demo/` (Vite app aliased to in-tree `src/`) plus `e2e/` Playwright
  spec that drives the real browser — covers all four cases from the
  Tests section (line emphasis, mouse-out reset, bar-trace SVG opacity
  regression, default fade). `pnpm demo` runs the app at port 5274;
  `pnpm e2e` boots the dev server and runs the suite. CI gains a new
  `e2e` job using the official Playwright Docker image.
- Cross-repo migration (`path` `MonthlyPlots`, `crashes` FBM/YTD) is
  a follow-up in those repos once a pltly version with this lands.
