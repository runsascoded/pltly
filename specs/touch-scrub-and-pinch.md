# Touch gestures: one-finger scrub, two-finger pan and pinch

Status: proposed 2026-12-25, from the `~/c/awair` session. SVG backend only.

## Why

On a phone, awair's dashboard (air.rbw.sh) gets used for reading values: drag a finger along the line to see readings, especially the latest. Today a one-finger drag pans the x range instead, even past the latest reading into empty "future". awair is on pltly `0ab01c4` with the plotly backend and sets `dragmode: 'pan'`, which overrides `<Plot>`'s touch-primary `dragmode: false`.

Neither backend offers what phones want:

- plotly: touch drags pan or zoom wherever `dragmode` allows, and its `touchstart` `preventDefault` can't be changed without forking.
- SVG backend: a swipe scrolls the page, or with `touchDrag` pans or zooms like plotly. There's no scrub and no pinch ("Not yet: … pinch", `svg-backend.md`).

## Gestures

The model chart and stock apps use, opted into per plot:

- **One finger, mostly horizontal: scrub.** The hover follows the finger (`onHover` and `customHover` with the nearest x), with no pan and no page scroll. On lift the hover stays where it was, and the existing outside-touch dismissal clears it.
- **One finger, mostly vertical: the page scrolls.** The plot sets `touch-action: pan-y`, so the browser keeps vertical swipes, and the direction is decided by the browser, not by us.
- **Two fingers: pan and pinch x.** The midpoint's movement pans; the change in finger spacing zooms, anchored at the midpoint. Previews during the gesture, then one `onXRangeChange` (controlled) or `onRelayout` at the end, as a mouse drag does. y is untouched, at least at first.
- **Double tap:** what a double-click does (`config.doubleClick`).

`touch-action: pan-y` also stops the browser's own pinch-zoom over the plot. That's the price of taking two-finger gestures, limited to the plot's area.

## API

One option replacing the `touchDrag` boolean: `config.touch: 'scroll' | 'drag' | 'scrub'`.

- `'scroll'` is the default and today's behavior.
- `'drag'` is today's `touchDrag: true`. `touchDrag` stays as an alias for a while.
- `'scrub'` is the gestures above.

pltly doesn't need to know about "the future". With the controlled `xRange`, the app clamps whatever range it's asked for. awair keeps the end at or before the latest reading while in Latest mode.

## Tests

Playwright with `devices['Pixel 7']`, on a scrub fixture:

- One-finger horizontal drag: the hover tracks x, the range doesn't change, and the page doesn't scroll.
- Vertical swipe: the page scrolls, with no hover.
- Two-finger spread: the x range shrinks around the midpoint, with exactly one `onXRangeChange` at the end.
- Two-finger parallel move: x pans by the midpoint's movement.
- Tap off the plot: the hover clears.

## Adoption in awair (its own session, after this lands)

1. Bump pltly and move to the controlled `xRange`. That drops the relayout echo guard (`useLatestMode.ts`) and clamps the future.
2. Switch the chart to the SVG backend: `svg-backend.md`'s migration #7, which also retires the plotly fork's `factory` entry.
3. `config.touch: 'scrub'` on coarse pointers. A header readout above the chart shows the latest values and follows the scrub, in place of the floating tooltip on phones.
