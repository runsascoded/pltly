# React-driven dispatch: "1 paint per logical action"

## Problem

Pltly's pre-existing architecture dispatched Plotly mutations from
**multiple independent `useEffect`s** on the same trigger (`activeTrace`
change from a legend hover/click):

1. `applyFadeSolo` effect → `Plotly.restyle({visible})` + `Plotly.relayout({yaxis.autorange:true})`
2. `linkedTraces` effect → `Plotly.update(linked-trace-data)`
3. Main effect re-firing (because `activeTrace` change cascaded through
   `raiseActiveTrace` / `afterRender` deps) → `Plotly.react(plotData)`

Each was a separate Plotly mutation. Even with synchronous dispatch in
the same React commit, Plotly's internal pipeline (~25–50 ms of sync
work per call, plus its own scheduling) produced separate paints, with
visible intermediate frames such as:

- "Bars hidden but y-axis still at the all-traces stack max, so the
  remaining bar looks tiny in a too-tall axis" — then the relayout
  recomputes and bars snap to scale.
- "12mo avg line still at the previous active trace's average" — then
  the linked-traces dispatch updates it.

The user-facing impression is a brief but visible flicker on every
legend hover. Captured in `hudcostreets/path` MP4 frames.

Adding new features to this surface tended to *introduce* more
flickers by default — every new `useEffect` watching `activeTrace`
became another dispatch site.

## Architecture (this change)

**Treat the chart's state as derived from props/state, and let one
`Plotly.react` call apply it.** Same model React itself uses for the
DOM. Concretely:

- `linkedData` (was `initialLinked`) **depends on `activeTrace`** — the
  active-trace-specific linked traces are part of the React-state data
  that flows into `plotData`.
- A new `dataWithSoloVisibility` memo **bakes per-trace `visible`** for
  `soloMode: 'hide'` directly into the data passed to Plotly.
- `mergedLayout` is **conditionally extended** with
  `yaxis: { autorange: true, range: undefined }` when
  `soloMode === 'hide'` + `activeTrace` is set, so the visible-only data
  is fit instead of the consumer's all-traces pinned range.
- `plotData = [...dataWithSoloVisibility, ...linkedData]` is the single
  source of truth.
- The main `useEffect` calls `Plotly.react(div, plotData, mergedLayout)`
  whenever any of its deps change. **This is the single dispatch site
  for `activeTrace`-driven changes.**
- `applyFadeSolo`'s **hide branch is a no-op** — visibility is now part
  of `plotData`, so the `afterRender` reapply has nothing to do.
- The **separate `linkedTraces` `useEffect` is removed** — linked-trace
  updates flow through `plotData` and react instead of a side-channel
  `Plotly.update`.

## Invariant + test

> A single user gesture (legend hover / click / outside-click unpin) on
> a `soloMode: 'hide'` plot produces **exactly one** Plotly mutation.

Enforced by `e2e/hide-mode-render-count.spec.ts`. It counts
`Plotly.react` dispatches via an in-source opt-in hook
(`window.__PLTLY_TEST__ = true` → `window.__pltlyReacts++` inside the
main effect). Zero overhead in production unless the flag is set.

External `Plotly.update` spies (monkey-patching `host._Plotly.update`
from a test) are **unreliable** here: Vite's dev pipeline returns
per-import module-namespace wrappers that are not reference-equal
across `<Plot>` instances. The in-source counter sidesteps this and is
a smaller-surface contract anyway.

## `soloMode: 'fade'`

Fade mode deliberately stays on `applyFadeSolo`'s restyle path, and doesn't fold styles into `plotData`: a hover in fade mode issues **0 `Plotly.react`** (`47af36b`, `e2e/fade-mode-render-count.spec.ts`). `activeStyle` / `inactiveStyle` go through the same restyle path.

**Fade + `linkedTraces`** is where the two paths meet. The linked trace changes per `activeTrace`, so a hover needs a `Plotly.react` *and* the fade. They used to be two dispatches: the `activeTrace` effect's `Plotly.restyle`, then the main effect's `Plotly.react`. The restyle draws synchronously, but `Plotly.react` sometimes finishes drawing asynchronously (plotly's internal `syncOrAsync` sequence), so a frame could paint with the fade applied and the linked avg line not yet moved. That's the "12mo avg line lags" flicker, reproduced in **11/30** runs of `e2e/fade-linked-atomic.spec.ts` (fixture `fade-linked`).

Fix: when this commit's `plotData` differs from the last one handed to `Plotly.react` (`reactedPlotDataRef`, set synchronously in the main effect), the `activeTrace` effect skips its restyle. The main effect then calls `applyFadeSolo(plotData)` in **in-place mode** just before `Plotly.react`: the same target computation (including shadow-trace matching and `_pltlyOrigs` bookkeeping), but written into the trace objects via `writeDotPath` instead of dispatched as a restyle. One react draws the fade and the linked-line move together: **30/30** after the fix.

The test records trace opacity after every DOM mutation (via `MutationRecord.oldValue`, so transient states within one task count) plus the (opacity, avg-line-moved) pair painted per rAF frame, and asserts exactly `[before, after]`. Run it with `--repeat-each` when touching this path, since the failure is timing-dependent.

Side effects of the in-place pre-apply, which runs before *every* fade-mode react:
- A consumer data change while a solo is pinned no longer paints un-faded and then re-fades via `afterRender`. The fade rides the react. (`afterRender`'s `applyFadeSolo()` still runs; it restyles to identical values, which is a no-op visually.)
- Plain fade hover (no `plotData` change) is unchanged: restyle only, **0 `Plotly.react`**.

### Fixed: restyle mutated the consumer's trace objects

`applyFadeSolo`'s restyles (and the in-place pre-react fade) wrote attrs and `_pltlyOrigs` into `gd.data[i]`, and those were the **consumer's own `data` objects** (plotly stores the refs it's given), so fade state leaked into any other `<Plot>` sharing them. It was latent on the plotly backend alone (never seen painting wrongly), then became a hard crash once an svg-backend sibling shared the objects (`svg-interact.html` renders both backends from one `data`): the svg schema rejected the leaked `_pltlyOrigs`, the render threw, and React unmounted the page. That's exactly the chart-by-chart migration shape.

Fix: `<Plot>` copies traces once per `data` identity (`ownTrace`: plain objects recursively, arrays by ref), so restyles mutate pltly's objects. The copy is memoized on `data`, so `plotData` refs stay stable across hovers and the in-place pre-react fade above still holds (`fade-linked-atomic` 30/30 after the change). Guarded by `e2e/shared-trace-objects.spec.ts`: consumer data JSON unchanged after a hover on either backend, and an svg plot hovered after its plotly sibling renders its own fade. Both failed before the fix.
