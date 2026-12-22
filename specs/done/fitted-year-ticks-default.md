# Fitted ticks by default on year and date axes

From the crashes session (`~/c/hccs/crashes`), 2026-12-21. Done 2026-12-22: see [What `<Plot>` does](#what-plot-does) and the **Done** notes under each edge case.

## Problem

Year labels crowd on phones on every year axis in crashes: each app passed every year as `tickvals`, as `'yy` at -45°. pltly's `yearTicks` (from [`plot-kit.md`](../plot-kit.md)) fixes that, but only where an app calls it, sizes it with `usePlotAreaWidth`, and remembers `tickmode: 'array'` and `tickangle: 0`. Applying it to crashes' four charts took a site-local wrapper and two workarounds (below). Every app with a year axis will repeat that.

`<Plot>` should do it: on year and date axes whose ticks the app hasn't set, label as many years (or months) as fit the plot area's width, unrotated.

## What crashes did

Branch `pltly-bump` (`~/c/hccs/crashes/wt/pltly-bump`), commits `c649378d37` (pltly `47af36b` → `6c024e4`) and `bcbac64ee0` (the ticks). `www/src/lib/yearAxis.ts` wraps `yearTicks`:

```ts
yearAxis(first, last, width, { span, dates, hoverTitle })
// → { tickmode: 'array', tickangle: 0, tickvals, ticktext, unifiedhovertitle: { text: hoverTitle } }
```

with `width` from `usePlotAreaWidthOf(el)`, a wrapper around `usePlotAreaWidth` (see [Edge cases](#edge-cases)).

| Chart (`www/src/…`) | Axis | Notes |
|---|---|---|
| `njsp/FatalitiesPerYearPlot.tsx`, By Year | linear, years 2001–now | explicit `range: [first - 0.5, last + 0.5]`; plot remounts (`key`) on legend hover |
| same, By Month, ranges over 8 years | `type: 'date'`, one bar per month at the 1st | ticks on Jan 1 (`dates: true`), `span` = months shown / 12, hover title `%{x\|%b '%y}`. Ranges up to 8 years keep rotated "Jan '24" ticks every 3 or 6 months |
| `njsp/HomicidesComparisonPlot.tsx` | linear, autorange | `yaxis2` overlaying `y`; x `domain: [0, 0.94]` |
| `njdot/CrashPlot.tsx`, year granularity | linear, explicit `range` | horizontal legend below at `legend.y: -0.08`. Monthly granularity keeps plotly's auto date ticks |
| `routes/HarmonizationPage.tsx` | linear, autorange | years from the data (may skip years) |

At 330px of plot area (a phone), 2001–2026 gets every 5th year; at ~700px every 2nd; from ~750px every year. Options used: `span` only on the date axis; no `measure` / `minSpacing` / `gap`.

## What `<Plot>` does

Done on both backends (`fitTicks` prop, default on; `src/react/useFittedTicks.ts`, with the choice in `src/plotly/fit-ticks.ts`):

- **Applies** to the x axis (not y) when the app hasn't set its `tickvals`, `tickmode`, `dtick` or `nticks`, and either (`xAxisFit`):
  - its x values (visible traces on `xaxis: 'x'`) are all integers in 1800–2200, numbers or numeric strings, on an axis whose `type` is unset, `'-'` or `'linear'`. Years from the axis' `range` if it sets one, else the data's extent, padded half a bar each side when there are bars;
  - or it's a date axis (`type: 'date'`, or every x value is a date string or `Date`) spanning two months or more. Shorter ones keep plotly's ticks (days, hours). Horizontal bars are skipped: their x values aren't positions.
- **Ladder**: years as `yearTicks` (every 1, 2, 5, 10, 20, 25, 50). Dates use `monthTicks`: month starts every 1, 2, 3 or 6 months ("Jan '24 Apr Jul Oct", with the year on Januaries and the first tick), then Jan 1s every 1, 2, 5 … years, labelled as `yearTicks` does.
- **Sets** `tickmode: 'array'`, `tickangle: 0`, `tickvals` and `ticktext`, and on date axes a `hoverformat` as coarse as the data (`%Y`, `%b %Y`, `%b %-d, %Y`, or with `%H:%M`). Each one only where the app left it unset, so an app's `tickangle` or `hoverformat` stays. Also `xaxis.uirevision` (the data's extent), unless the layout or axis sets a `uirevision` (see [Zoomable axes](#zoomable-axes)).
- **Width**: the plot area as drawn (`usePlotAreaWidth` on `<Plot>`'s container, measured only when an axis is fitted). Before the first draw it guesses the container's width less the margins (plotly's 80px each side, unless set) across the axis' `domain`.
- **Opt out**: `<Plot fitTicks={false}>`, or set ticks yourself.
- `fittedXTicks(data, xaxis, width)` is the same choice as a function, and `xAxisFit` + `fitXTicks(fit, width, range?)` the two steps (`pltly/plotly`, and the root entry).

Apps then drop their `tickvals` / `ticktext` / `tickangle` (and crashes its `unifiedhovertitle`) to get it; crashes' `yearAxis` wrapper goes away. `demo/fit-ticks.html` shows years, months, three decades of months and 120 days, at any width, fitted or not, fixed or zoomable or pannable, on both backends.

## Edge cases

### Plotly's hover title on thinned array ticks

With `tickmode: 'array'`, plotly labels hovered x values with `axes.tickText(…, 'hover')`, which returns the matching `ticktext` when the value is a tickval and formats the value otherwise. Once ticks are thinned, the unified hover box is titled "'14" over a ticked year and "2015" over an unticked one. crashes sets `unifiedhovertitle: { text: '%{x}' }` (the year, every x). On its date axis the Jan 1 ticks coincide with January's bars, so January's hover title would turn from "Jan '14" (`hoverformat`) into "'14": there it's `%{x|%b '%y}`. The default should set `unifiedhovertitle` from the axis' `hoverformat` (or plain `%{x}`) whenever it thins array ticks.

- `unifiedhovertitle` is plotly ≥ 3.1 (crashes' fork, 3.3.1, has it) and isn't in `@types/plotly.js` 2.x, so it needs a cast.
- It covers `hovermode: 'x unified'` only. `hovermode: 'x'`'s label on the axis goes through the same `tickText` path; `labelalias` doesn't help (it applies to hover labels too). Open question: worth handling, or document that non-unified hover shows "'14" / "2015"?

**Done, differently**: `tickText` matches a hovered value to an array tick within 1/10000 of the axis' range (the SVG backend's `hoverLabelText` copies it). Fitted tickvals sit `TICK_NUDGE` (1/5000 of the range: 0.1px on a 500px axis) after the values they label, so no hovered value matches, and hover labels format the value with the axis' `hoverformat`: "2014", "Feb 2024". That covers every hover mode, and plotly 2.x, which has no `unifiedhovertitle` (the demo and e2e run stock 2.35.3). An exact-tick control in `src/svg/hover.test.ts` shows the title turning into "Jul" without the nudge. Zoomed out past twice the range, hovered values would match the ticks again, but ticks re-fit after every zoom. The SVG backend also supports `xaxis.unifiedhovertitle` now (schema, `HoverAxis.unifiedHoverTitle`, `layoutUnified`: a template over the raw `%{x}`, as plotly ≥3.1 renders it), for apps that set it; the default doesn't need it.

### `usePlotAreaWidth` misses plots that mount late

Its effect depends only on `[ref]`, so it measures whatever `ref.current` holds on mount. Three of crashes' four charts render a "Loading…" state first, and the plot (and the element the ref is on) mounts later: the hook never re-runs and keeps its window-width guess. crashes holds the element in state (`ref={setEl}`) and passes `useMemo(() => ({ current: el }), [el])`. Accepting `HTMLElement | null` would fix this for apps; measuring inside `<Plot>` makes it moot for the default.

**Done** (`7c4d31c`): it takes a ref or an element, and looks the ref's element up again after each render. e2e: `plot-kit.html?late=300` on both backends. crashes' `usePlotAreaWidthOf` wrapper can go.

### `yearTicks` throws on an empty range

`yearTicks(2026, 2025, w)`: every step's `start` is ≥ `n` (0), so `fitTicks` gets no options and throws `'fitTicks: no options'`. crashes hit it: NJDOT's chart ends at 2025, and the page's year filter can be set to 2026 alone. It should return no ticks.

**Done** (`6aa437f`): no ticks. `monthTicks` does the same, and the default leaves such an axis to plotly.

### Initial width guess

Before the first draw `usePlotAreaWidth` guesses the window's width less 60–120px. In a narrower column (crashes' `/harmonization` is 980px max) the first draw is denser than fits, then redraws once measured. Measuring after `<Plot>`'s first `Plotly.react`, before showing it, or guessing from the container's width less the margins, would avoid the second draw.

**Done**: the default guesses from the container (a layout effect, before either backend first draws) less the layout's left and right margins, across the axis' `domain`. Automargins can still move the plot area afterward, which redraws once.

### Stability

Fitted labels change the axis' height (unrotated labels need less bottom margin than -45° ones), not the plot area's width, so this should settle in one pass, as [`plot-kit.md`](../plot-kit.md) says. One exception to check: with `xaxis.automargin`, the first or last label overhanging the plot area can push the left or right margin, changing the width by a few px; at a step threshold that could alternate. Not observed (crashes' changes are still awaiting review in Chrome); hysteresis, or ignoring changes of a few px, would rule it out.

**Done**: plot area width changes under 6px keep the ticks (hysteresis). Ticks that come out the same keep the layout object, so a resize that doesn't change them doesn't redraw.

### Zoomable axes

crashes' axes are `fixedrange`, except `/harmonization`'s, which a desktop drag can zoom. Ticks fitted to the full range don't re-fit on zoom: zoomed into five years of a phone-width axis labeled every 5th year, one label shows. The default should recompute on `plotly_relayout` range changes, or skip axes that aren't `fixedrange`.

**Done**: `plotly_relayout` updates (plotly's, and the SVG backend's pan, which sends the same keys) re-fit the ticks to `xaxis.range[0]` / `[1]` / `xaxis.range`, and `xaxis.autorange: true` (a double-click) goes back. The app's `onRelayout` still gets every update. On plotly, the new ticks redraw through `Plotly.react`, which, without a `uirevision`, resets the zoom. So the default sets `xaxis.uirevision` to the data's extent (unless the app sets one): a zoom lasts until the data's years change. Without it, the e2e zoom and pan tests fail. The SVG backend keeps a pan until the axis' `range` or `uirevision` changes, which re-fitting doesn't. e2e: `fit-ticks.spec.ts` zooms on plotly ('02 '04 … → '09 '10 … '14, the range kept, a double-click back), and pans past the data's end on both backends ('14 … '26 '28 … '38).

### Smaller notes

- `tickangle: 0` has to be explicit: with `'auto'`, plotly can still rotate labels that its own overlap estimate thinks collide.
- Legends placed below the axis in paper coordinates (`legend.y: -0.08` in `CrashPlot`, `-0.18` on `/harmonization`) sit at a different distance from the now-shorter tick labels. `legendBelow` handles this for apps that use it.
- Years missing from the data (`/harmonization`'s keys, towns' homicide rows) are fine: ticks are positions on a linear axis.
- On a date axis, a Jan 1 tick sits on the year boundary, not the year's middle. That matches plotly's own year ticks; `span` (years shown, as a fraction) is all `yearTicks` needed.
- Dual-axis plots: `usePlotAreaWidth` measures the `xy` subplot, which honors `xaxis.domain` (crashes' homicides chart, `[0, 0.94]`), so overlaying `yaxis2` doesn't affect it.
- `narrowYearTicks` (deprecated) could be removed once apps move over; crashes never used it. Not removed here.
- y axes aren't fitted: none of the consumers have year or date y axes.
- `hourTicks` axes (categorical hours, path and hbt) aren't detected: an hour axis is indistinguishable from any small-integer axis. Apps keep calling `hourTicks`.

## Bundle

crashes' main chunk after the bump plus the ticks: 2,813 → 2,821 KB minified (663.0 → 666.3 KB gzipped). No SVG renderer in it: none of `pltly/svg`'s error strings (`pltly/svg: …`) are in the output, only the selector strings shared hooks use (`.pltly-plot-bg`, `.pltly-legend-item`, `.pltly-svg`). So the `pltly/react/svg` split works for crashes.

## Consumers to notify

- crashes (`~/c/hccs/crashes/www`): drop `src/lib/yearAxis.ts` and the four call sites' tick settings once this ships.
- path, hbt: they call `yearTicks` / `hourTicks` from the plot kit; `hourTicks` is the same pattern for hour axes, and could get the same default.
