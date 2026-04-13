# Clear faded opacity when solo state is reset

## Problem

When a trace is click-soloed (via the built-in Plotly legend path, with
`useSoloTrace` managing state inside `<Plot>`), `Plot.styledData`
returns a data array where non-active traces have `{ opacity: 0.3 }`
merged in (see `src/react/Plot.tsx` ~L291). `Plotly.react` writes
that opacity into Plotly's `_fullData`.

When the user un-solos (click same LI again, double-click, or call
`resetSolo`), `activeTrace` becomes `null`, so `styledData` short-
circuits at `if (!activeTrace) return data` (L276) and passes `data`
through unchanged — **without** an explicit `opacity: 1` on the
previously-faded traces. `Plotly.react` then doesn't revert the
`_fullData.opacity` (undefined in the new data ≠ reset), so those
traces remain rendered at `opacity: 0.3` forever.

Reproduces in consuming apps: **click PD legend item → solo → click
PD again or click empty page → soloTrace null, `visible` reverts to
`true`, but `opacity` stays `0.3` on the other traces.**

## Workaround (downstream, in nj-crashes `CrashPlot`)

Thread a `resetCount` from our app context into the `<PlotWrapper>`
`key`, remounting the whole Plot on any global reset. Works but
heavy-handed — a full remount per reset, and doesn't help anyone
else hitting the same bug.

## Proposed fix

In `Plot.styledData` (around `src/react/Plot.tsx:273-294`), replace
the early-return with an explicit opacity-reset pass:

```ts
const styledData = useMemo(() => {
    if (highlight) return highlight.fadeTraces(data)
    if (disableLegendHover && disableSoloTrace) return data
    if (!activeTrace) {
        // Explicit opacity: 1 reset — Plotly.react doesn't revert
        // `_fullData.opacity` when the new data leaves it undefined.
        return data.map(trace => ({ ...trace, opacity: 1 } as Data))
    }
    return data.map(trace => { /* existing fade logic */ })
}, [data, highlight, activeTrace, disableLegendHover, disableSoloTrace, soloMode, fadeOpacity])
```

Same treatment likely needed when `highlight?.fadeTraces(data)`
returns "no active" — `useTraceHighlight.fadeTraces` already bails
with `if (!activeTrace) return data`, which has the identical leak.
Apply the same opacity-reset there (`src/react/useTraceHighlight.ts`
~L119).

Optional: preserve user-specified `opacity` on traces (i.e. if the
consumer passed `opacity: 0.5`, don't clobber with `1`). Check if
trace has an existing opacity and skip the override — or only set
`opacity: 1` when the trace WAS previously faded. The latter requires
tracking which traces were modified, which is more complex than
just always setting `1`. Start with the simple version and only
add the preservation logic if a consumer complains.

## Implementation notes

The fix also covers `line.width`: the active trace gets widened (by
`<Plot>`'s highlight styling), and that suffers the same leak on
reset — the widened width stays stuck. Reset emits `line.width =
(user value) ?? 2` alongside `opacity = (user value) ?? 1`.

User values are preserved via `?? fallback` — consumers that passed
their own `opacity` or `line.width` get them back untouched on reset.

`useTraceHighlight.fadeTraces` only needs the opacity reset (it
doesn't widen line.width; only `<Plot>`'s internal highlight path does).

## Validation

Consumer (`nj-crashes` `CrashPlot`) currently uses built-in Plotly
legend + `<Plot>` with `disableFade={true}` (→ `disableLegendHover`)
and `boldWeight="normal"`. Click-soloing via the Plotly legend then
clicking empty page should leave all traces at full opacity.

Repro snippet (run in the plot's browser DevTools console after
click-solo and click-away reset):

```js
const gd = document.querySelectorAll('.js-plotly-plot')[3]
gd.data.filter(t => t.type === 'bar').map(t => t.opacity)
// Currently: [0.3, 0.3, 1] (solo'd trace at 1, others stuck)
// Post-fix:  [1, 1, 1]
```

## Out of scope

- Upstream Plotly behavior change (making `Plotly.react` revert to
  default when an attr is undefined in new data). That's the root
  cause but changing Plotly is a much bigger ask.
- Refactoring `nj-crashes` to use `highlight` + `useTraceHighlight`
  with a custom legend. The fix here keeps the simple built-in
  legend path working.
