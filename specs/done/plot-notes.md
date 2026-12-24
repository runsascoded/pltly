# Plot notes: shaded x-ranges and markers, with their text below the plot

**Status (2026-12-24): done**, except the show-notes toggle (with [`plot-kit.md`](../plot-kit.md)'s other toggles). From an audit run by the crashes session. What was built, and how it answers the open questions: [As built](#as-built).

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
| The show-notes toggle: `?A` codec, `a` hotkey, button, with the other plot toggles ([`plot-kit.md`](../plot-kit.md)). | `pltly/core` (codec), `pltly/react` (toggle) |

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

## As built

| Piece | Where | Notes |
|---|---|---|
| `PlotNote<T = object>` = (`RangeNote` \| `PointNote`) & `T`; `NoteBase { id, title, body?, severity?, refs?, marker? }` | `core/notes.ts` | `marker: { xshift?, y?, xanchor? }` moves one note's marker (crashes' `icon_offset`). x: a number (a year, or any axis value) or a date string (`YYYY`, `YYYY-MM`, `YYYY-MM-DD`, or with a time of day) |
| `noteCovers`, `notesAt(notes, x)`, `inAnyNote(notes, x)` | `core/notes.ts` | A string x is a span (its year, month or day), so `'2023-10'` is in a note from `'2023-09-16'`; a number is a year against string notes. An instant (a time of day) is a point |
| `noteDates(note)` | `core/notes.ts` | `2013–2018`, `Feb '14 – Dec '14`, `Aug 31 – Oct 29, 2023`, `Jan 13, 2024 – Feb 2, 2025`, `Mar '20` |
| `NOTE_GLYPHS`, `NOTE_COLORS` (`light` / `dark`), `noteColors(severity, dark, overrides)`, `noteName(id)` / `noteIdOf(name)` | `core/notes.ts` | A note's shapes and marker are named `pltly-note:<id>`, which is how `useNotes` knows its events |
| `noteLayers(notes, { period?, marker?, number?, hovertext?, xRange?, dark?, colors? })` → `{ shapes, annotations }` | `plotly/notes.ts` | The spec's `edges` is `period`: `'year'` (a band from y−½ to y+½), `'month'` / `'day'` (a date axis with a point at each period's start: a band from midpoint to midpoint, and a date finer than the period falls in proportion within its slot, as ctbk's `dayX`), or none (x's as they are, on any axis). Glyph markers sit at a band's top right, numbers boxed at its center; a point note's marker centers on its line |
| `withNotes(layout, notes, opts)` | `plotly/notes.ts` | Bands before the layout's own shapes, markers after its annotations, clipped to `layout.xaxis.range` |
| `noteHoverTrace(notes, xs, opts)` | `plotly/notes.ts` | `null` when no note covers any of `xs` |
| `useNotes(notes, { previewOnMarker?, previewOnPoint?, closeDelay? })` → `{ previewed, pinned, isOpen, isPinned, preview, endPreview, togglePin, pinAll, handlers }` | `react/useNotes.ts` (`pltly/react` and `pltly/react/svg`) | `handlers`: `onHoverAnnotation`, `onUnhoverAnnotation`, `onClickAnnotation`, `onHover`, `onUnhover`, for either backend's `<Plot>`. Events for other annotations are ignored |
| `<PlotNotes state number? summary? empty? renderBody? dark? colors?>` | `react/PlotNotes.tsx` | The spec's `numbered?` is `number`, the same function `noteLayers` takes. Not built on `tk-tooltip`: the list is plain sections, which pin through `useNotes` |

The open questions:

- **`body`**: plain text, with a blank line between paragraphs, and `refs` as links after it. `renderBody` renders it some other way (the app's Markdown, or a `ReactNode` it keeps in `T`). This keeps notes plain JSON (crashes loads `/annotations.json`), and pltly needs no Markdown dependency.
- **Hovering a marker opens the note below** (`previewOnMarker: false`: only its hover text, as path has it). So does hovering a point the note covers (`previewOnPoint: false` turns it off). A hovered note closes 150 ms (`closeDelay`) after the pointer leaves, so moving across a stacked bar's segments doesn't flicker it. Hovering a note's own section keeps it open. Clicking a marker or a section's header pins it; clicking again unpins it, and it stays open while the pointer is still over it.
- **Colors**: pltly's per severity, in light and dark sets (crashes' hues; light ink darker, dark ink lighter), overridable per severity (`colors`). Plotly's shapes need concrete colors, so they aren't CSS variables. `<PlotNotes>` picks the set from `useTheme` unless `dark` is given, and has class names for the app's CSS (`pltly-notes-summary`, `pltly-note`, `pltly-note-<severity>`, `pltly-note-pinned`, `pltly-note-header`, `pltly-note-marker`, `pltly-note-title`, `pltly-note-dates`, `pltly-note-body`, `pltly-note-refs`).

Found while building it:

- Unpinning from a note's header used to leave it open on the SVG backend after the pointer left. Unpinning re-rendered the header, React fired another `mouseenter` after the pointer had left, and the section never saw a `mouseleave`. `togglePin` now previews the note in the same update that unpins it. The marker test in `e2e/notes.spec.ts` fails without this.
- `withNotes`' layout type is `L extends object`, not the shape it reads. A literal with none of `shapes` / `annotations` / `xaxis` (`{ height: 300 }`) failed TypeScript's weak-type check, and inference fell back to the constraint. `test/no-plotly` caught it.
- `ms2DateTime` moved from `svg/pan.ts` to `core/dates.ts`, for `noteLayers`' date outputs (`svg/pan.ts` re-exports it).

Not built: the show-notes toggle (`?A`, the `a` hotkey, a button), which goes with [`plot-kit.md`](../plot-kit.md)'s toggles.

Tests: `src/core/notes.test.ts`, `src/plotly/notes.test.ts` (expected band edges computed separately), `src/plotly/backend-types.test.ts` (`noteLayers` and `noteHoverTrace` output fits both backends' types; the SVG schema takes all of it), `test/no-plotly` (the helpers from the plotly-free entries), and `e2e/notes.spec.ts` (both backends: a marker's hover opens its note and click pins it; a covered bar opens it; numbered markers match the list's rows, and the summary line opens them all; the unified hover box's note line). Demo: `demo/notes.html` (`?case=years|months|days`, `?backend=plotly|svg`).

[`page-annotations.md`]: https://github.com/hudcostreets/nj-crashes/blob/main/specs/page-annotations.md
