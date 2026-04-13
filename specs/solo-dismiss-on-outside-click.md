# Dismiss `useSoloTrace` solo state on outside click

## Problem

`usePlotlyHoverDismiss` already dismisses Plotly **hover tooltips**
when the user clicks outside the plot area (mouseup → clear
`.hoverlayer`). But the **solo / pin state** owned by `useSoloTrace`
(inside `<Plot>`) only resets on:

- Click the same legend item again (toggle off)
- Double-click the legend
- An external call to `resetSolo()`

There's no built-in path to clear it from a generic outside click.

Consumer-app workflow: a user clicks a legend item to solo a trace,
then clicks somewhere off the plot to "dismiss everything". They
expect the plot to come back to baseline (matching how the hover
tooltip disappears). Instead, the soloed state sticks — `styledData`
keeps fading non-active traces on every render — and there's no way
for the consumer app to clear it without knowing pltly's internals.

This was discovered while validating the fix from
`solo-unsolo-opacity-leak.md`. The opacity-emit-on-reset fix works
*if* the consumer can get `activeTrace` back to `null`, but with the
built-in legend path the consumer has no handle on `useSoloTrace`'s
state.

## Repro (in nj-crashes / `CrashPlot`)

1. Open `/c/bergen/alpine`.
2. Click "Prop. Damage" legend item → fades to PD-only.
3. Click the empty page margin.
4. Expected: full plot back. Actual: PD bars at full opacity, others
   stuck at `0.3`.

The consuming app *does* clear its own React `activeTrace` state on
outside click (via a `ResetSoloContext`), but that React state isn't
the source of truth — pltly's `useSoloTrace.soloTrace` is, and
nothing clears it.

## Proposed fix

Mirror `usePlotlyHoverDismiss`: add a document-level mouseup listener
inside `useSoloTrace` (or inside `<Plot>` when wiring `useSoloTrace`)
that calls `resetSolo()` when the click target is outside the plot
**and** outside the legend.

Sketch:

```ts
// inside useSoloTrace, after the existing useEffects:
useEffect(() => {
  if (disableSoloDismiss) return
  const handler = (e: MouseEvent) => {
    const target = e.target as Element | null
    if (!target) return
    if (target.closest('.js-plotly-plot')) return  // inside any plot
    if (target.closest('button, a, select, input, label, summary')) return
    resetSolo()
  }
  document.addEventListener('mouseup', handler)
  return () => document.removeEventListener('mouseup', handler)
}, [disableSoloDismiss, resetSolo])
```

Add a `disableSoloDismiss?: boolean` prop on `<Plot>` (default false,
matching `disableHoverDismiss`'s pattern). Plumb it down to
`useSoloTrace`.

Alternatively / additionally: take a `resetKey?: unknown` prop on
`<Plot>` so consumers can fire reset from their own context (when
`resetKey` changes, call `resetSolo()`). This composes with whatever
global "click to dismiss" UX the app has, without requiring pltly to
match the app's exact rules. Could implement just this and skip the
direct outside-click listener — that pushes the policy choice to the
app.

## Implementation

Went with the document-level listener (option 1). Rationale:

- Mirrors `usePlotlyHoverDismiss` exactly (same event names, same skip
  rules), so solo and hover dismiss now have consistent UX. That's
  the consistency the spec called for.
- App-policy concerns are handled by `disableSoloDismiss` — apps that
  want custom rules opt out and wire their own `userOnResetSolo`.
- A `resetKey`-style prop would still leave the default broken (apps
  have to opt *in* to the fix), whereas this fixes the default.

Replaces the previous container-level click handler. The new handler
lives at document level and skips clicks on `.legend .traces` (legend
items) and `.trace` (data points), matching the prior skip rules.

## Validation

Same as `solo-unsolo-opacity-leak.md` (now in `done/`):

```js
const gd = document.querySelectorAll('.js-plotly-plot')[3]
gd.data.filter(t => t.type === 'bar').map(t => t.opacity)
// After solo-PD then click outside:
//   Currently: [0.3, 0.3, undefined]  (Fatal/Injury stuck)
//   Post-fix:  [1, 1, 1]
```

## Out of scope

- Touch / mobile dismiss semantics (whatever rule applies for hover
  dismiss should apply here too — keep them consistent).
- `useTraceHighlight` (custom-legend path) — that already exposes
  `clearPin()` / `resetSolo()` for explicit external use.
