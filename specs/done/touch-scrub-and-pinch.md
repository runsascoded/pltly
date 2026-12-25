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

## pltly's review (2026-12-25)

Taken on, with these changes:

- **awair status:** step 1 of awair's adoption is done. awair is on dist `37108ca` with the controlled `xRange` (`c24492f`), and its e2e confirmed the stale-pan bug.
- **Scope adds wheel zoom.** awair's desktop zoom is ctrl+wheel through plotly's `config.scrollZoom`, which the SVG backend rejects, so step 2 needs it.
  - The SVG backend takes `scrollZoom: true`, with plotly's math (`dragbox#zoomWheel`): a factor of `exp(clamp(deltaY, ±20) / 200)` about the pointer, on the hovered panel's axes without `fixedrange`, whatever the `dragmode`.
  - It previews each step, then emits one `onRelayout` / `onXRangeChange` 50 ms after the last wheel event, as plotly's `REDRAWDELAY`.
  - Gating it behind a modifier stays the app's job (awair's wheel interceptor).
- **The mobile fix steps aside.** On touch-primary devices, `<SvgBackend>` merges `autoMobileLayout`: `dragmode: false` and `fixedrange` on both axes. That already makes `config.touchDrag` do nothing on phones unless `disableMobileFix`, and would block pinch. With `touch: 'drag'` or `'scrub'`, `<SvgBackend>` leaves the fix's layout out: the app has opted into touch gestures, and the fix exists only to keep touch scrolling.
- **Pinch details:**
  - It moves x only.
  - It reads the fingers' horizontal spacing; when that's under 24 px (fingers stacked vertically), it pans only.
  - It ends when either finger lifts. A finger left down doesn't then scrub.
  - Scrub mode doesn't move ranges with one finger, whatever `dragmode` says; `dragmode` still governs the mouse.
- **Double tap:** two taps on the plot within 300 ms, each within the tap threshold of the other, run the double-click reset. With `touch-action: pan-y` the browser's double-tap zoom is off over the plot, but browsers differ on whether a touch double tap fires `dblclick`, so pltly detects it itself, and ignores a `dblclick` that follows its own.
- **Tests:**
  - Playwright has no multi-touch API, so the two-finger tests send Chrome DevTools Protocol `Input.dispatchTouchEvent` events with two touch points, which are Chromium-only.
  - Emulation doesn't apply `touch-action` exactly as a phone does, so a check on a real phone remains.

## Progress

- [x] Phase 1, wheel zoom: `config.scrollZoom: true` on the SVG backend ([svg-backend.md](../svg-backend.md), "Wheel zoom").
- [x] Phase 2, `config.touch`: scrub, two-finger pan and pinch, double tap, and the mobile fix stepping aside ([svg-backend.md](../svg-backend.md), "Touch scrub and pinch").

## Outcome

As reviewed above, with these specifics:

- **API:** `config.touch: 'scroll' | 'drag' | 'scrub'` on `<SvgBackend>` (`touch` on `<SvgPlot>`, type `TouchMode` from `pltly/svg`'s `pan.ts`). `touchDrag: true` still works, as `'drag'`. `config.scrollZoom: true` is accepted; other values than booleans (plotly's `'cartesian'` etc.) throw `UnsupportedFeatureError`, as does an unknown `touch`. Through `<Plot backend={SvgBackend}>`, `config` is typed as plotly's, so `touch` takes a cast there (as `touchDrag` did); `<SvgBackend>` itself types it.
- **Scrub:** a one-finger drag that starts mostly sideways moves the hover and fires `onHover` (only when the hovered point changes, as with the mouse); the hover stays after lift. One that starts mostly vertical is the browser's: the page scrolls, and its `pointercancel` clears any hover.
- **Pinch / two-finger pan:** x only (none when x is `fixedrange`), whatever the `dragmode`. Kept and reported when either finger lifts; a `pointercancel` (the browser took the gesture) drops it.
- **Double tap:** resets the axes a drag, the wheel or a pinch moves. Chrome does fire `dblclick` after a touch double tap (the negative control saw a second reset), and pltly ignores one within 500 ms of its own.
- **Tests:** Desktop Chrome with `hasTouch` (Chromium's touch emulation, which reports `(hover: none)`), not Pixel 7's profile: the fixture's width and the touch points are what matter. CDP `Input.dispatchTouchEvent` drives one and two fingers.
- **For awair:** set `config: { touch: 'scrub', scrollZoom: true }` on the SVG backend, keep the ⌘ / ctrl gate in its own `wheel` listener (capture phase, `stopPropagation` when the modifier is up), and drop any `disableMobileFix` it set for touch. A check on a real phone remains (emulation vs. a phone's `touch-action` handling).
