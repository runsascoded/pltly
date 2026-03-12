# `onAfterPlot` misses first fire due to event binding order

## Bug

In `Plot.tsx`, the `plotly_afterplot` event listener is bound inside `bindEvents`, which is called AFTER `Plotly.react()` resolves:

```ts
P.react(plotDivRef.current, styledData, mergedLayout, mergedConfig).then(() => {
  if (!initializedRef.current) {
    initializedRef.current = true
    bindEvents(plotDivRef.current!)  // binds plotly_afterplot here
    afterRender(true)                // calls onInitialized here
  }
})
```

But `plotly_afterplot` fires during `Plotly.react()` execution, before the `.then()` callback. So the first `plotly_afterplot` is missed, and the listener only catches subsequent renders.

This means `onAfterPlot` never fires if the component only renders once (common for static charts, or on initial load before any user interaction triggers a re-render).

## Impact

Consumers using `onAfterPlot` for setup tasks (e.g. attaching event listeners, signaling readiness) don't get called on the first render. Workaround: duplicate the logic in `onInitialized`.

## Fix

Either:

1. **Bind events before `Plotly.react()`** — call `bindEvents(plotDiv)` before `P.react(...)`. Plotly's `.on()` works on the div even before rendering.

2. **Call `onAfterPlot` manually after binding** — in `afterRender`, call `onAfterPlot?.()` alongside `onInitialized`/`onUpdate`. This ensures it fires even if the Plotly event was missed.

3. **Both** — bind early so subsequent `plotly_afterplot` events are caught, and also call manually on init as a safety net.

Option 2 is simplest and matches how `onInitialized`/`onUpdate` already work:

```ts
const afterRender = useCallback((isInit: boolean) => {
  // ... existing logic ...
  onAfterPlot?.()  // always call after render
  if (isInit) userOnInit?.()
  else userOnUpdate?.()
}, [...deps, onAfterPlot])
```

## Verification
- E2E test: `onAfterPlot` callback fires on first render (not just on re-renders)
- Existing `onInitialized`/`onUpdate` behavior unchanged
