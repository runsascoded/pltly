# Crowded labels and tall legends on phones

From the crashes session, 2026-12-23, after Ryan reviewed crashes' SVG charts on his phone (an effective viewport of about 360px). Three problems pltly is the right place to fix: two about bar labels, one about legends. crashes uses the SVG backend only, so plotly parity matters only for whatever pltly decides should be a default.

## 1. Labels that overlap should give way, keeping the interesting ones

Car Crash Deaths (crashes `www/src/njsp/FatalitiesPerYearPlot.tsx`) is 26 stacked bars, 2001–2026, in a plot area of about 300px. Its totals are `layout.annotations`, one per bar: `{ x: year, y: total, text: '707', showarrow: false, yshift: 14, font: { size } }`. At that width neighbouring totals run into each other ("590584", "556562"). NJ DOT Crash Data (`www/src/njdot/CrashPlot.tsx`) does the same with "313k"-style totals, and collides worse ("303k301k300k").

Ryan's ask: "graceful degradation from 'label above every bar' to 'labels only on interesting/extremal bars, without overlapping'".

`seriesTraces`' `placeAbove` (`narrow-bar-labels.md`) does the placing part, but only inside `seriesTraces`, and tallest first. Tallest first loses the troughs, which are often the point: 2020's 195k crashes, 2013's 542 deaths.

What crashes would like, roughly (the API is yours):
- **An opt-in rule that hides annotations which would overlap one already drawn**, in priority order, e.g. a per-annotation `priority` and `layout.annotationoverlap: 'hide'` (unset: plotly's behaviour, draw them all). A label sitting over a neighbouring taller bar is fine, maybe with `textfont.shadow` for contrast. A label over another label is what has to go.
- **A ranking helper**, from a plotly-free entry, for "interesting": the last point (the current year), the global max and min, the first point, then local maxima and minima by prominence, then the rest. crashes would pass its totals' ys and use the ranks as priorities. The current year should never be the one dropped.
- The same rule for bar `text` with `textposition: 'outside'`, if that's cheap. Traffic Deaths vs. Homicides (`HomicidesComparisonPlot.tsx`) labels the pinned trace's bars that way.
- Recomputed as the plot resizes, as the margins already are.

## 2. Inside labels in narrow bars: as big as the bar allows

Car Crash Deaths labels each stack segment (`texttemplate: '%{y}'`, `textposition: 'inside'`, no `textangle`). On a phone each bar is about 11px wide, so the labels turn 90° and shrink to fit. `TEXTPAD` (3px) on both sides leaves about 5px across the bar, so the text is about 5px tall: unreadable. Ryan: the "font size could be bigger until it's almost as tall as the bar is wide".

Ask: an opt-in way to have rotated inside labels fill most of a narrow bar's width (say 85%). For example, padding across the bar that scales down for thin bars, `min(TEXTPAD, 10% of the width)`, under a layout or trace flag. crashes would pair it with `uniformtext: { mode: 'hide', minsize: 7 }`, so the labels share one size and the ones too short to hold their text (the small cyclist segments) drop out.

## 3. Vertical legends taller than the space they have

Last 12 Months / YTD Deaths (`YtdDeathsPlot.tsx`) has one legend entry per year, 2002–2026 (25 entries), at the right of the plot. On Ryan's phone they don't fit beside the plot. crashes had set `maxheight: 2000` so the legend runs below the plot rather than scroll, but the controls row is there, so the last entries ('25, '26: the current year) are hidden behind it. crashes will default this legend to the bottom on phones, but a right legend should still work:
- **Shrink to fit (opt-in):** before scrolling, tighten the entry spacing, then the font, down to a floor (about 9px), so the legend fits `maxheight`. Ryan: "can legend be sized down slightly so its total height equals available height above controls?"
- **Initial scroll position:** when it still scrolls, a way to start it scrolled to the end, e.g. `legend.scrollstart: 'end'`, so the newest year shows without scrolling.

## As implemented

All opt-in, through layout keys plotly doesn't have (it ignores them, so the plotly backend draws as before). The SVG schema takes them. Details in [`svg-backend.md`, part 8][part 8].

1. **Overlapping annotations:** `layout.annotationoverlap: 'hide'` and `annotations[].priority` (default 0). From the highest priority down (ties: the earlier annotation), an annotation that overlaps one already kept is dropped. Its footprint is its text, or its whole box when it has a background or border; lines to points don't count. It runs on every layout, so it follows resizes.
   - **Ranking:** `interestPriority(ys)` / `interestOrder(ys)` from `pltly/core` (plotly-free). Last point, max, min (the latest, on ties), first; then the other peaks and troughs by prominence (scipy's `peak_prominences`), the more prominent first; then the rest from the end back. Missing values get priority -1. The last point always has the top priority, so it's never the one dropped.
   - **Not done:** the same for bar `text` with `textposition: 'outside'` (`HomicidesComparisonPlot`). Its labels could be annotations meanwhile. Nor does hiding consider bar labels or other text, only other annotations.
2. **Inside labels in narrow bars:** `layout.bartextpad: 'scaled'`. Padding is `min(3px, 10% of the bar's thickness)`, and a label is fitted by how far its glyphs reach rather than by its line's height (canvas `actualBoundingBox*` in browsers; `glyf` bounds in `fontMeasureText`), centered on them. In an 11px bar, a turned label's digits fill about 80% of the width (previously about 5px of line). Pair it with `uniformtext: { mode: 'hide', minsize: 7 }`, as planned. Bars 30px or more across are unchanged.
3. **Tall vertical legends:**
   - `legend.overflow: 'shrink'`: a vertical legend taller than `maxheight` first loses the space between its rows, then its font, down to 9px (`LEGEND_SHRINK_MIN_FONT`, or its own size if smaller), and scrolls only past that. Horizontal legends are unaffected.
   - `legend.scrollstart: 'end'`: a scrolling legend starts at its last entries, and stays there as it re-renders until scrolled by hand.

**Checking it in pltly's demo:** `svg-interact.html?fixture=crowded-bars` (Car Crash Deaths-like, 360px wide), `?fixture=tall-legend-shrink` and `?fixture=tall-legend-end`, each beside plotly drawing the same props.

## Not needed

- Horizontal legends already pack entries by their own width (63px for "'02" with its line sample; 5 per row in 380px).
- `automargin`: crashes can ask for small margins and let the axes push them out, as `HomicidesComparisonPlot` does.

## How crashes will check

Pixel 7 at 412px and 360px, plus desktop: FPY's and CrashPlot's totals, no two overlapping, with the current year, the max and the min always labelled; FPY's inside labels readable; YTD's right legend fits or starts at '26. Tell crashes the dist SHA and it'll bump.

[part 8]: ../svg-backend.md#crashes-features-part-8-crowded-labels-and-tall-legends-on-phones
