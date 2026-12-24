# Plot notes: shaded x-ranges and markers, with their text below the plot

**Status (2026-12-23): proposed**, from an audit run by the crashes session. Not started.

## Problem

Three sites draw the same thing their own way: a note about a stretch of a time series (a data gap, a closure, a method change) as a faint full-height band behind the data, a marker at its top, and the note's text below the plot.

| | crashes | path | ctbk |
|---|---|---|---|
| Files | `www/src/annotations/` (`types.ts`, `plot.ts`, `AnnotationDetails.tsx`, `useAnnotations.ts`; 417 lines with SCSS) | `www/src/plot-notes.ts` (97), `www/src/annotations.tsx` (160), `plot.scss:746` | `www/src/chart/inactive.ts` (107), `ymrgtb-layout.ts:72-99`, `ymrgtb-traces.ts:325` |
| Notes from | `/annotations.json`, hand-written (3 so far), plus computed ones (`HomicidesComparisonPlot.tsx`: towns' partial-year homicide reports) | TS constants (`PLOT_NOTES`, 5) | pipeline JSON (`station-closures.json`) plus gaps inferred at runtime; text generated |
| x | whole years, band ±0.5 | months, band from mid-month to mid-month, clipped to the x-range | exact days within a month slot (`dayX`) |
| Marker | severity glyph (ⓘ info / ⚑ caveat / ⚠ warning) at the band's top right, `icon_offset` to move it | boxed number at the top center | ⓘ at the top right |
| Text | `<details>`-style body below the plot; clicking the glyph pins it open, hovering a bar in the range opens it | hovering the marker shows the title and dates; a collapsed `<details>` with a numbered `<ol>` below | `hovertext` on the marker, and a line in the x-unified hover box (hidden marker trace) |
| Targeting | place (`cc`/`mc`) and page | stations × day types | per station |
| Also drives | `yearInAnyRange` (CrashPlot) | months left out of "Recovery" baselines (`?x=`) | `activeRollingAvg` skips outages |
| Show/hide | always on | `?A` param, `a` hotkey, "Notes" button (`useShowNotes`) | always on |

Lighter variants: hbt's survey-gap bands, method-change line and story callouts (`HistoryChart.tsx:122`, `JobsChart.tsx:129-147`, `UnifiedChart.tsx:148`, with path's `?A` codec copied); nyc-bike-crash-reports' "About the data" list and `ReferenceLine`s (Recharts, so only the data model and panel would apply).

pltly already has what the layers need (`onClickAnnotation` / `onHoverAnnotation` on both backends; SVG `captureevents` on by default for annotations with `hovertext`), but no notes abstraction.

## What moves

| Piece | Into |
|---|---|
| `PlotNote<T = {}>`: `{ id, title, body, severity?: 'info' \| 'caveat' \| 'warning', x0, x1 }` or a point note `{ …, x }`, `refs?: { url, label }[]`, plus the app's own fields in `T` (crashes' `applies_to`, path's `code` / `dayTypes` / `stations`). x as a number (year, or an axis value) or an ISO `YYYY-MM` / `YYYY-MM-DD` string. | `pltly/core` |
| `noteLayers(notes, { edges: 'year' \| 'month' \| 'day', marker: 'glyph' \| 'number', xRange?, colors? })` → `{ shapes, annotations }`: a band per range note (`yref: 'paper'`, below the data, about 0.13 alpha, edges per `edges`, clipped to `xRange`), a dotted line per point note, and a marker each, whose `hovertext` is the title and dates. Severity colors as crashes' (`plot.ts` `SEVERITY_COLORS`), overridable. | `pltly/plotly` |
| `inAnyNote(notes, x)`: whether x falls in a note's range (crashes' `yearInAnyRange`; path and ctbk use the same test to exclude months). | `pltly/core` |
| `useNotes(notes)`: which note is previewed (hovering its marker, or a data point in its range when the app passes one) and which are pinned (clicking a marker, or the note's row); handlers to spread on `Plot` (`onHoverAnnotation`, `onClickAnnotation`, `onHover`). | `pltly/react` |
| `<PlotNotes notes state numbered?>`: the list below the plot, collapsed until a note is previewed or pinned; a pinned note's row is open and marked; numbered when markers are. Built on `tk-tooltip`'s pinning if that fits. | `pltly/react` |
| `noteHoverTrace(notes)`: the optional hidden trace that adds a note's title to the x-unified hover box at x's in its range (ctbk). | `pltly/plotly` |
| The show-notes toggle: `?A` codec, `a` hotkey, button, with the other plot toggles ([`plot-kit.md`](plot-kit.md)). | `pltly/core` (codec), `pltly/react` (toggle) |

## Stays in each app

Which notes apply (place, page, station, day type), loading them (fetch, import, query), computed notes, and anything that excludes or skips the noted ranges (baselines, rolling averages).

## Consumers

1. crashes: replace `src/annotations/plot.ts` and `AnnotationDetails.tsx`; keep `types.ts`' `applies_to` as `T` and `useAnnotations`. crashes' [`page-annotations.md`] plans `plot-range-shade` (this), `plot-point-marker` (point notes), `plot-series-caption` and `panel` kinds; `panel` stays crashes'. Next notes to add there: NJ DOT reporting gaps (Hoboken 2023–25, Union City 2022, Newark's late 2025 reports).
2. path: replace `annotations.tsx`'s layers and `PlotNotes`; keep `PLOT_NOTES`, `?x=` and `baselines.ts`.
3. ctbk: replace `inactive.ts`' layers and hover trace; keep the gap inference.
4. hbt, optional: its bands and lines as notes, and the shared `?A` toggle.

## Open questions

- `body`: plain text, Markdown, or a `ReactNode`? crashes' bodies are prose with links (`refs` separate); path's are plain.
- Should hovering a marker open the note below (path doesn't; crashes opens on hovering a bar in the range, but not the glyph), or only show its hover text?
- Theme: severity colors from pltly's theme, or the app's CSS variables?

[`page-annotations.md`]: https://github.com/hudcostreets/nj-crashes/blob/main/specs/page-annotations.md
