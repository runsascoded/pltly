# Invalidate stale trace names in highlight/solo state

## Problem

pltly maintains state outside Plotly — `useSoloTrace`, `useLegendHover`, `useTraceHighlight` — that tracks the active/hovered/pinned/soloed trace by **name (string)**. When a plot's structure changes (view-mode toggle, data source swap) and a previously-referenced name no longer exists in the new `traceNames`, the stored name becomes a dangling reference. This produces symptoms like:

- Stuck highlight on a trace that no longer exists
- Legend-label text pointing at gone traces
- Solo/pin state that can't be cleared because the referenced trace isn't rendered

This is pltly-specific. `react-plotly.js` didn't have this category of bug because it didn't track highlight state outside Plotly — that's a feature pltly adds.

Real example: `hccs/crashes`'s `YtdDeathsPlot` switching from "Faded" mode (2 traces per year) to "YTD" mode (1 trace per year) left stale pin/hover state referencing removed trace names.

## Initial proposal (rejected): `resetKey` prop

The first attempt was a `resetKey` prop on `<Plot>` that calls `Plotly.purge()` + resets solo state when the key value changes. See commit history (reverted).

Rejected because:

1. **It's just React `key` with worse ergonomics.** React's `key={viewMode}` already works — the downstream fix was one line. `resetKey` adds a prop for marginal discoverability gain and doesn't eliminate the need for the consumer to know when structure changes.
2. **It doesn't fire automatically.** Consumers still have to remember to pass it, so the bug class ("dev forgot to pass the key") is not eliminated — just renamed.
3. **"Drastic change" is weasly.** No precise definition of when `resetKey` is needed.
4. **Conflates two issues.** The stated symptoms were a mix of (a) pltly-internal state referencing gone traces and (b) claimed `Plotly.react()` ghost-trace bugs. (b) was likely misdiagnosed — `Plotly.react` diffing is the upstream contract and `react-plotly.js` relied on it without these issues.

## Actual fix: name-invalidation inside the hooks

When any stored trace name is not in the current `traceNames`, clear it. This is correctness, not a heuristic — a name-that-doesn't-exist is *always* wrong, there's no legitimate case for keeping it.

Applied in:
- `useLegendHover`: clear `hoverTrace` if not in `traceNames`
- `useSoloTrace`: clear `soloTrace` and `unsoloedTrace` if not in `traceNames`
- `useTraceHighlight`: clear `hoverTrace`, `soloTrace`, `pinnedTrace`, `unsoloedTrace` if not in `traceNames`

No user-facing API change. Fires automatically on every `traceNames` change.

## What's *not* fixed by this

If there are legitimate `Plotly.react()` ghost-trace / stale-shape / legendgroup issues, they're not addressed here (and may not actually exist — I'd want a repro that's *not* confounded by the pltly state bugs above before treating them as real). React's `key` prop remains the escape hatch for those if they surface: unmount + remount gives a truly fresh Plotly div.

## Files changed

| File | Change |
|------|--------|
| `src/react/useLegendHover.ts` | Invalidate `hoverTrace` when name disappears |
| `src/react/useSoloTrace.ts` | Invalidate `soloTrace`, `unsoloedTrace` when name disappears |
| `src/react/useTraceHighlight.ts` | Invalidate all tracked names when they disappear |
