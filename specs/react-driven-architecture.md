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

## What's *not* covered yet

- **`soloMode: 'fade'`** still uses `applyFadeSolo`'s style-attr
  restyle path. Consumers using `fade` with `linkedTraces` still get a
  separate `Plotly.update` per gesture and may flicker. Folding fade's
  per-trace style overrides into `plotData` is the natural extension —
  next session.
- **`activeStyle` / `inactiveStyle` callbacks** (consumed by fade
  branch) likewise rely on the restyle pipeline.

Path's `BridgeTunnel` uses `soloMode: 'hide'`, so it's covered.

## Performance

The argument against React-driven was "Plotly.react diffs are slower
than targeted restyle". In practice for this case:

- The prior architecture issued **3 Plotly mutations** per hover (~25–50
  ms each), totalling 75–150 ms of Plotly work — *plus* the flicker.
- The new architecture issues **1 `Plotly.react`** that diffs against
  `_fullData` and updates just what changed. Total Plotly work
  empirically comparable or better (less duplicate book-keeping —
  removed `_pltlyOrigs` tracking for hide mode, the `prevActiveRef`
  guard, etc.).

CIC-verified in `hudcostreets/path` (~180 monthly bars × 6 crossings +
1 linked trace): hover transitions are atomic and indistinguishable
from instant. No measurable lag.

Formal benchmark (synthetic Plot with N traces × M points, hover-LI
latency for restyle path vs react path) is queued as a follow-up but
not gating — the existing test fixture is real-world enough to
validate the architecture.

## Escape hatch

For consumers that genuinely need imperative restyle control (custom
animation timelines, frame-by-frame mutations), pltly continues to
expose `plotDiv._Plotly` after first react. The default `<Plot>` API
hides this and offers atomicity by construction; reaching for
`plotDiv._Plotly` is an explicit "I know what I'm doing" opt-in to
imperative territory.

## Migration notes

For consumers of pltly:

- No API changes. `<Plot>` accepts the same props.
- `linkedTraces` callbacks: previously called once with `null` active
  (memoized against `data`) plus dispatched separately on
  `activeTrace` change. Now called fresh on every render where
  `activeTrace` changes. If your callback was expensive, memoize it
  with `useCallback` and use the `_all` argument to detect data
  changes.
- The `prevActiveRef` no-op-reapply guard is gone (no longer needed —
  `Plotly.react` is itself idempotent against the same `plotData`).
