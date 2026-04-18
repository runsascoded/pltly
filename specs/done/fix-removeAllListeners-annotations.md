# Fix `removeAllListeners` wiping Plotly's internal annotation handlers

## Problem

`Plot.tsx`'s `bindEvents` calls `el.removeAllListeners?.(evt)` for a
list of Plotly event names before re-attaching pltly's own handlers:

```js
for (const evt of [
    'plotly_legendclick', 'plotly_legenddoubleclick', 'plotly_relayout',
    'plotly_doubleclick', 'plotly_hover', 'plotly_unhover',
    'plotly_click', 'plotly_clickannotation', 'plotly_afterplot',
]) {
    el.removeAllListeners?.(evt)
}
```

This removes ALL listeners for each event — including ones Plotly
itself registered internally. For `plotly_clickannotation`, Plotly
sets up an internal handler during `Plotly.react()` when it encounters
annotations with `captureevents: true`. By wiping it, pltly prevents
the event from ever firing, even when pltly re-registers its own
`onClickAnnotation` handler afterward — because the internal Plotly
handler that translates DOM clicks on the annotation capture-rect into
`plotly_clickannotation` emissions is gone.

Result: `onClickAnnotation` prop on `<Plot>` is a no-op.

## Proposal

Track pltly's own handlers and remove only those, instead of using
`removeAllListeners`:

```ts
// In bindEvents:
const handlers = new Map<string, Function>()

function bindHandler(evt: string, fn: Function) {
    // Remove previous pltly handler for this event (if any)
    const prev = handlers.get(evt)
    if (prev) el.removeListener?.(evt, prev)
    el.on?.(evt, fn)
    handlers.set(evt, fn)
}

bindHandler('plotly_legendclick', legendClickHandler)
bindHandler('plotly_clickannotation', onClickAnnotation)
// etc.
```

If Plotly's event emitter doesn't support `removeListener` by reference,
an alternative is to wrap each pltly handler in a tagged wrapper and
filter on the tag:

```ts
function pltlyHandler(fn: Function) {
    const wrapped = (...args: any[]) => fn(...args)
    ;(wrapped as any).__pltly = true
    return wrapped
}

// In cleanup:
const listeners = el.listeners?.(evt) || []
for (const l of listeners) {
    if ((l as any).__pltly) el.removeListener?.(evt, l)
}
```

### Also applies to future events

When `plotly_hoverannotation` / `plotly_unhoverannotation` land in
plotly.js, the same pattern applies — pltly must not wipe Plotly's
internal hover handlers.

## Test plan

1. Render `<Plot>` with annotation `captureevents: true` and
   `onClickAnnotation` handler
2. Simulate click on the annotation capture rect
3. Assert handler fires
4. Re-render with updated props (triggers `bindEvents` re-run)
5. Assert handler still fires after re-bind (no internal handler loss)
6. Render without `onClickAnnotation` → assert Plotly's internal
   handler still works (event emits, just nobody listens)

## Related

- plotly.js spec: `annotation-hover-event.md` (adds hover events)
- pltly spec: `legend-row-layout.md` (where this was discovered)

## Implementation notes

Used the first approach: a `Map<string, Function>` ref (`pltlyHandlersRef`)
tracks every handler pltly binds. On re-bind, each previous handler is
removed by reference via `el.removeListener(evt, fn)`, then the map is
cleared and fresh handlers are bound via a `bind(evt, fn)` helper.

Plotly's event emitter supports `removeListener` (it's Node's
`EventEmitter` API, bound from `plotObj._ev`). Additionally, Plotly
already separates internal handlers onto `_internalEv`, so
`removeAllListeners` on `_ev` wouldn't actually break internal emission
— but it would wipe any user-added handlers outside pltly, which is
still undesirable. The ref-tracked approach is strictly better.
