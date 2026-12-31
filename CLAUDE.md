# pltly

Plotly.js toolkit — mobile support, themes, legend interactions, label placement, aggregation.

## Spec

See [specs/done/evolve-to-pltly.md](./specs/done/evolve-to-pltly.md) for the evolution plan from `@rdub/agg-plot`.

## Project Structure

```
src/
├── core/              # Framework-agnostic aggregation algorithms
│   ├── aggregate.ts     # Window aggregation (mean/stddev/min/max)
│   ├── rolling.ts       # Rolling average (O(n) two-pointer)
│   ├── windows.ts       # Window selection, validation
│   ├── gaps.ts          # Gap detection, segment splitting
│   ├── modes.ts         # Date vs linear mode wrappers
│   ├── flatten.ts       # Nested ↔ flat format conversion
│   ├── plot-modes.ts    # Plot / value / label / legend-click modes, label coverage (none / highs / all), what each offers, URL codecs
│   ├── series-icons.ts  # Plot mode icons, as shapes and SVG markup
│   ├── fmt.ts           # fmtNum, fmtPct (short labels)
│   ├── interest.ts      # interestOrder / interestPriority: which points most deserve a label (last, max, min, first, peaks)
│   ├── theme.ts         # PlotTheme, DARK_THEME, LIGHT_THEME (no plotly types; `plotly/theme.ts` re-exports)
│   ├── dates.ts         # Date axis values → wall-clock ms, as plotly reads them (both backends, and fitted ticks), and back (ms2DateTime)
│   ├── defined.ts       # defined: an object without its `undefined` values, for `{ ...dflt, ...defined(own) }` (plotly reads `undefined` as unset)
│   ├── errors.ts        # errorReporter: `onError` once per failure, until the plot draws (both backends)
│   ├── notes.ts         # PlotNote (a shaded x-range or a point, with text): which notes cover an x, their dates, severity colors
│   ├── means.ts         # MeanMode (all years, a trailing window, off), meanParam, meanLabel; positionMeans / trailingMeans, seriesMeans, meanLine (DOM-free: Workers' cards)
│   ├── table.ts         # figureTable: a chart's plotted numbers (a row per x value, a column per legend item, a part's own column (`meta.table.part`), a Total over stacked bars, display formats from its hovers, each column's traces); toCsv, csvFileName. `pltly/core/table`, its own entry (charts load it with `import()`; `pltly/core` exports its types)
│   ├── table-row.ts     # pointX / cellKey: a hovered point's row, apart from figureTable (the dock's hook reads events with it); `pltly/core` exports them
│   ├── x-range.ts       # A controlled x range (`xRange` / `onXRangeChange`, both backends): read from relayout updates, compared, set on a layout; its home (`homeXRange`: the layout's own `xaxis.range`, which a double-click goes back to)
│   ├── colorway.ts      # DEFAULT_COLORWAY: plotly's trace colors (both backends, pies)
│   ├── color.ts         # Color parse/mix/contrast (default grid color, bar opacity, text on a fill), contrastRatio / readableText (WCAG 4.5:1); internal, not exported from `pltly/core`
│   ├── measure.ts       # MeasureText; canvas text measurement (the SVG backend's layout, pies; both draw text `geometricPrecision`, as it's measured, so Linux's hinting doesn't widen it), cached, the cache cleared when fonts finish loading (`subscribeFonts`: a webfont after the first layout, and charts lay out again); `pltly/svg` exports it
│   └── index.ts
├── react/             # React hooks and components
│   ├── Plot.tsx         # Composed <Plot> with all features wired together; `backend` takes another renderer
│   ├── plot-props.ts    # PlotBaseProps: the props both backends take, with no plotly types
│   ├── SvgBackend.tsx   # <SvgBackend>: <Plot>'s props on the SVG renderer (`pltly/react/svg`, not in `pltly/react`); SvgBackendProps, typed by the SVG schema
│   ├── svg.ts           # `pltly/react/svg` entry: SvgBackend, and the hooks / components that work with either backend; no plotly.js imports, code or types
│   ├── useAggregation.ts
│   ├── useMultiSeriesAggregation.ts
│   ├── AggregationControl.tsx
│   ├── useContainerWidth.ts
│   ├── useBreakpoints.ts
│   ├── useTheme.ts
│   ├── useLegendHover.ts    # Plotly's legend hover, by part (swatch / label, by the pointer's x), for `legend.swatch` / `label`; legendPartBox
│   ├── LegendTip.tsx        # <LegendTip>: a legend part's tooltip (`legend.swatch.tip` / `label.tip`, both backends), over the part, on its text color
│   ├── LegendItem.tsx       # <LegendItem>: an HTML legend's swatch + label (box, line, icon; hollow when `hidden`); `onTarget` splits the parts' hover and click; a tab stop (Enter / Space the label, Shift the swatch; `aria-pressed`: pinned, else shown)
│   ├── useSoloTrace.ts
│   ├── useTraceHighlight.ts  # Decoupled highlight/solo for custom legends
│   ├── usePlotlyBrush.ts     # Selection brushing via Plotly events
│   ├── usePlotlyHoverDismiss.ts
│   ├── usePlotlyAutosize.ts # Keeps plotly's figure the size of its container
│   ├── usePlotAreaWidth.ts  # Width between the axes, either backend
│   ├── useFittedTicks.ts    # <Plot>'s default year / date x ticks (`fitTicks` prop), both backends; re-fit on zoom / pan (under two months, the dates' own ticks)
│   ├── SeriesIcon.tsx       # SeriesIcon, LabelIcon
│   ├── plot-toggles.tsx     # The plot kit's toggles as options for `tk-toggle`'s `Toggle`: modeToggleOptions, valueToggleOptions, labelToggleOptions, labelCoverageToggleOptions, legendModeToggleOptions, meanToggleOptions
│   ├── useUnifiedHoverY.ts  # Plotly side of `unifiedHoverY` (fixed unified hover box)
│   ├── useRepelLabels.ts
│   ├── useNotes.ts          # Which plot notes are open: hovered (marker, covered point, row) or pinned; handlers for either backend's <Plot>
│   ├── PlotNotes.tsx        # <PlotNotes>: the open notes' text below the plot
│   ├── HoverBox.tsx         # <HoverBox>: `useCustomHover`'s box by the pointer, on the page's colors (`useTheme`; `--pltly-hover-bg` / `-color` / `-border` override them)
│   ├── HoverDock.tsx        # useHoverDock: `hover: 'dock'` / `'auto'` / `'float'` (both backends' <Plot>), its state and handlers, and `place(plot)`: the dock under the chart, or (`'float'`) a panel over its top or bottom edge, away from the pointer, sticky to the screen's edge, while hovered or pinned; the readout (`DockPanel.tsx`) loads when a chart first docks: the numbers at the hovered x (`figureTable`'s row, the legend's order) in a fixed-height panel under the chart; a click / tap pins, a scrub moves the pin, ×, Escape or a click anywhere but the chart's plot areas, legend items, colorbars and controls, the dock (`tapsChart`), and the page's controls (`keepsPin`), unpins. A heatmap's cells: the hovered one and the pinned one (`readout.cells`; a scrub moves the hover), the pin passed to `<SvgPlot pinnedCell>`; other traces' points in a figure with one (a line under it: `readout.points`, its `hovertext` the head), a tap pinning one in place of a cell's pin and a scrub moving it, the pin passed to `<SvgPlot pinnedPoints>`; `hoverinfo: 'skip'` traces stay skipped (both backends hide the box with `'none'` on the rest); the cells its readout shows, to the app (`onCellsChange`); the pins, the app's to keep if it likes (`pinnedX`, a chart's without a heatmap; `pinnedCell` / `pinnedPoints`, each change asked of `onPinnedXChange` / `onPinnedCellChange` / `onPinnedPointsChange`); its × lets a heatmap's picks go too (`onUnpin`); the app's `onHover` / `onUnhover` / `onClick` fire too (`handlers.ts`' `both`)
│   ├── DockPanel.tsx        # The hover dock's readout: the table at the hovered / pinned x (`figureTable`), or a heatmap's cells, in the dock's box; loaded with `import()` (`lazy.tsx`)
│   ├── PlotDataTable.tsx    # <PlotDataTable>: a "Table" toggle (the numbers plotted, `figureTable`; shown or not, the app's to keep if it likes: `open` / `onOpenChange`) and a "CSV" download under a chart; both backends' `datatable` prop renders it. useDataTable: the buttons (icons, with tooltips) for a row the page has, the table apart. `pltly/react/datatable`, its own entry; the backends load it with `import()`
│   ├── data-table-options.ts  # `datatable`'s options (DataTableOptions, dataTableOptions), apart from <PlotDataTable>; `pltly/react` and `pltly/react/svg` export them
│   ├── handlers.ts          # both: two handlers as one (both backends call the app's `onHover` / `onUnhover` / `onClick` after the dock's, or a `customHover`'s)
│   ├── lazy.tsx             # What both backends load with `import()` when a chart uses it: <PlotDataTable>, the dock's readout. Never re-export those from an entry: a bundler keeps whatever an imported entry reaches in the first load (`check-dist` checks)
│   └── index.ts
├── plotly/            # Plotly layout/trace helpers
│   ├── traces.ts        # Build Plotly traces (line + stddev bands)
│   ├── layout.ts        # Layout helpers, responsive ticks, dual Y-axis
│   ├── responsive.ts    # lerp, narrowYearTicks, responsiveMargins
│   ├── fade.ts          # fadeColor, lightenColor
│   ├── theme.ts         # themedLayout; themedHoverLabel: a unified hover box on the theme's background, not white; re-exports `core/theme.ts`
│   ├── hover-defaults.ts  # <Plot>'s hover defaults (both backends): defaultHovermode (`x unified` for bars and lines, `closest` otherwise); withHoverLabelDefaults: boxes on the page's colors, text at 4.5:1; withHoverColors: per-point boxes bordered in their trace's color (`hoverlabel.bgcolor: 'trace'`: plotly's, with readable text); traceColors
│   ├── repel.ts         # Label repulsion solver
│   ├── repel-types.ts   # RepelPoint, RepelObstacle, RepelLineObstacle, etc.
│   ├── series-style.ts  # Per-series line styling (hsl-nudge, dash)
│   ├── date-ticks.ts    # Two-line date tick formatting
│   ├── fit-ticks.ts     # fitTicks, yearTicks, monthTicks, hourTicks: as many labels as fit; fittedXTicks: <Plot>'s default
│   ├── series-traces.ts # seriesTraces: stack / group / lines, counts / %, value labels
│   ├── label-fit.ts     # Where value labels fit: across / along a bar, or above those that stand clear
│   ├── means.ts         # withMeans: a by-month figure's means for a MeanMode (groupmeans and the years before, or a dotted line; each row's trailing mean)
│   ├── stack-order.ts   # stackTraceorder: a stack's legend (and unified hover box) top-first when each legendgroup has one item (both backends' <Plot>)
│   ├── bar-labels.ts    # barLabels: grouped bars' value labels by coverage (none / highs / all), their layout keys and top margin
│   ├── legend-below.ts  # legendBelow: fixed distance under the axis, and its margin
│   ├── notes.ts         # noteLayers / withNotes: plot notes' bands, lines and markers (by year / month / day); noteHoverTrace: their line in the unified hover box
│   ├── colorscale.ts    # Built-in colorscales + sampling utilities
│   └── index.ts
├── mobile/            # Mobile-specific fixes
│   ├── touch.ts         # dragmode:false + fixedrange for touch scroll
│   └── index.ts
├── interaction/       # Headless interaction core shared by both backends
│   ├── fade.ts          # fadeTargets / traceActivity (shadow-trace contract; a trace, or a `{ group }`), soloVisibility
│   ├── legend-targets.ts  # `legend.swatch` / `legend.label` (both backends): each part's click (pin, toggle), hover (trace, group) and tip (or `legendTip`'s, from the item's state); `onLegendItem`'s event; traces toggled off (`withHidden`: `legendonly`, with their shadows), and shapes (`withHiddenShapes`: an item's, and its group's)
│   ├── useHoverTrace.ts # legend hover state (16ms mouseout debounce)
│   ├── useActiveTrace.ts   # pinned ?? hovered, external active, change callbacks
│   ├── useOutsideDismiss.ts  # outside tap/click dismiss (tap threshold; `keepsPin`: legend items, annotations, the page's controls (`PAGE_CONTROLS`; `[data-pltly-unpin]` opts them out), `[data-pltly-keep-pin]` regions, the nearer attribute counting); tapsChart: a tap a chart handles itself (on a plot area, by its point; a colorbar; a heatmap's row's band, `.pltly-pick`; a control), which keeps a cell's or the dock's pin, one on its margins, tick labels, legend background or padding unpinning
│   ├── hoverDismiss.ts  # listenHoverDismiss: drag clears hover, tap keeps it (both backends)
│   ├── cells.ts         # CellRef: a heatmap cell (trace, `[row, column]`), as hover events name it; sameCell, eventCell; CellsShown / sameCells: the hovered and pinned cells a chart shows (`onCellsChange`) (the SVG backend's cell pin, the hover dock's cells); PointRef, samePoints, eventPoints (the dock's points in a figure with a heatmap, `<SvgPlot pinnedPoints>`)
│   └── tap.ts           # Tap vs. drag: the tap threshold, pointOf, touchSequence (two fingers are never a tap)
├── svg/               # SVG backend (experimental; specs/svg-backend.md)
│   ├── ticks.ts         # Axis ticks (linear, log, date, category): plotly-parity values/labels via d3-format/d3-time-format, minor ticks, `tickmode: 'sync'` labels and `syncround` ranges
│   ├── autorange.ts     # Multi-trace autorange (plotly extremes model)
│   ├── bars.ts          # Bar grouping/stacking (plotly cross_trace_calc + sieve), sizes in data units on a log axis
│   ├── histogram.ts     # `histogram` bins (plotly autoBin, shared bins, histfunc / histnorm / cumulative, hover spans), drawn as bars
│   ├── heatmap.ts       # `heatmap` cells (plotly clean2dArray, cell bounds), the image (`'fast'`: the bitmap stretched over it; else each column's and row's pixels, less its gap, and their own edges, unrounded, for the loupe: `colExact` / `rowExact`), the cells' bitmap (a pixel a cell, RGBA, in screen order; kept from a layout to the next, so a pan's layout costs the columns and rows, not the cells), the cells in view (`heatmapCells`: rects; `heatmapSpans`), hover cells
│   ├── colorscale.ts    # Named colorscales, a trace's color range (`zmin` / `zmax` / `zauto` / `zmid`), value → color
│   ├── colorbar.ts      # A trace's colorbar: layout (size, place, ticks, title; vertical, or `orientation: 'h'` along the plot) and its margin push, or the margin it adds on the figure (`xref` / `yref: 'container'`)
│   ├── colorbarHighlight.ts  # `colorbar.highlight`: the cells a value on the bar picks (near it, above, below; z clamped to the color range), their count (in view or not: the mark's `z`), pixel ↔ value (along either orientation)
│   ├── useColorbarHighlight.ts  # The colorbar highlight's hook (the `heatmap` module's; <SvgPlot> reads it when it mounts): the bar as a slider (hover, a touch drag along it or a finger held on it (a swipe across it scrolls the page), arrow keys), `onColorbarHover`, the marker's text
│   ├── stack.ts         # Scatter `stackgroup`s: sums, `groupnorm`, `stackgaps` (plotly scatter cross_trace_calc)
│   ├── symbols.ts       # `marker.symbol` paths (plotly's symbol_defs, by name)
│   ├── pattern.ts       # `marker.pattern`: tile geometry and colors
│   ├── PatternFill.tsx  # Renders patterns, and bar swatches for legend / unified hover
│   ├── barText.ts       # Bar labels: inside/outside placement, fit (turn / shrink), fonts; `uniformtext` sizes (per plot, trace or label); barTextBox: where one shows; smaller sizes (`bartextminsize`); `constraintextto: 'position'`: outside labels as wide as their position (a trace's shifted in together at the plot's ends, `keptWithin`); clearOfLines: lifted past `groupmeans` lines
│   ├── shapes.ts        # `layout.shapes`: lines, rects and paths on axis or paper coordinates, sized in their units or px; `showlegend` gives one a legend item
│   ├── groupMeans.ts    # `layout.groupmeans`: a line at each group of bars' mean (from their layout); groupMeans: the means of a figure's data (the math: `core/means.ts`)
│   ├── stackTotals.ts   # `layout.stacktotals`: each stack's total past its end (barStacks, stackTotalBox); a lone segment's label goes
│   ├── images.ts        # `layout.images`: pictures on axis or paper coordinates, by layer
│   ├── annotations.ts   # `layout.annotations`: text boxes, lines to points, `hovertext` labels; `annotationoverlap: 'hide'` (stack totals, and bar labels with `bartextpriority`)
│   ├── AnnotationLayer.tsx  # Renders annotations; click / hover events
│   ├── dash.ts          # line.dash → stroke-dasharray (plotly dashStyle)
│   ├── modules.ts       # `pltly/svg/modules`: histogram, heatmap (its drawing and colorbar highlight too), scattergl, scaleanchor, images, pan (gestures), strip (`legend.placement: 'x'`); passed in `modules`, so apps that don't use them don't bundle them
│   ├── colorscale-check.ts  # Colorscale names and stop arrays the schema accepts (no colors)
│   ├── schema.ts        # Supported plotly-subset attributes, as TS types and the runtime spec strict mode checks (`schema-parity.test.ts` keeps them in step); UnsupportedFeatureError
│   ├── legend.ts        # Legend layout + automargin push (plotly legend/draw port); `legend.showall`'s "Hide all" / "Show all" item; shapes' items (`shapes[].showlegend`); `legend.placement: 'x'` (with the `strip` module; else a row): a strip over the plot, each item over its `legendx` (a pole down to it), in tiers (`strip.ts`), the last layout's tiers kept while they work (`scene.legend.strip` → `legendStrip`), or (`legend.poles: 'bent'`) in rows, poles bent across a band over the plot (`legend.minlanes` lanes at least), the band taking the height the rows don't; the strip's height held while it has the same items at the same width (`legendStripTiers` / `legendStripBand`: `<SvgPlot>`'s, growing where a layout needs more, so x's that move don't move the plot); zoomed, items off the range left out, and the unzoomed height kept; `legendButtons` in the symbol's slot (`LegendButtonsLayout`; mirrored on a flipped strip item, the first on the pole)
│   ├── strip.ts         # The `strip` module's `stripTiers`: each strip item's tier, and whether it flips (text before its x), the fewest crossings (a pole through an item), then tiers, then flips; the last layout's kept while they still work. `stripBent` (`legend.poles: 'bent'`): items in rows (every split, up to 512), each as near over its x as it goes, its pole dropping clear of the rows below (past a blocking item's far end from its pole), across a band in a lane to its x; the fewest crossings (a run within another, a pole through one, runs meeting head on), then height (any within the strip's held height alike), then run length; the straight layout where that's no taller; the last layout's rows and flips kept while they still work
│   ├── LegendLayer.tsx  # Renders the legend (and custom items, `legendItem`; the strip's poles, bent ones as paths); a box behind the pinned item (`legendPinStyle`); a swatch and a label hit region when their actions differ, 24px tall on touch; hollow swatches (traces toggled off); a mouse-hovered part a click acts on, tinted (`pltly-legend-hit--hover`); scrolls it when taller than `maxheight`; the keyboard (one tab stop, arrows step, Enter / Space the label, Shift the swatch; a focus ring, scrolled into view); `legendButtons`' buttons, each a part and a keyboard stop
│   ├── legendButtons.tsx  # `legendButtons`: buttons on each legend item, in place of its swatch (an icon with its own hit region, tip, click and `aria-pressed`; `'toggle'` / `'pin'` built in, else the app's `onClick` / `pressed`), the label acting as one; stock icons `eyeIcon`, `alignIcon`
│   ├── margins.ts       # autoMargin / doAutoMargin: margin pushes (and reserved margins; added ones, past the requested margin: colorbars on the figure) → plot area
│   ├── axisLabels.ts    # Tick label placement: angles, auto-rotation, overflow, axis automargin push, title nudge
│   ├── text.ts          # `<br>` / `<b>` / `<sup>` / `<sub>` / `<span style>` line runs, text boxes, `%{…}` templates
│   ├── HeatmapLayers.tsx  # The `heatmap` module's drawing: cells on a canvas, repainted as they move, from their bitmap (made once, `putImageData`): stretched nearest-neighbor where they are now (`'fast'`: one `drawImage`; else each row onto a canvas of the columns in view, then each column, the gaps left clear), so a frame costs the screen's pixels, not the cells (past a canvas's size, cell by cell); a highlight's fade, a copy of the bitmap; or rects (`sceneToSvg`); the loupe's cells (`HeatmapLoupe`: the same bitmap, magnified, at the cells' own edges (`exact`), not the plot's pixels, on a canvas of its own, a `<use>` of the marks over it); never encoded; the colorbar, a highlight's mark and fade (`activeHighlight`); `<SceneSvg heatmap>`
│   ├── AxisMarks.tsx    # An axis's lines and tick labels (axes, grids, colorbars)
│   ├── TextLines.tsx    # Renders `text.ts` lines (bold and styled runs) inside a `<text>`
│   ├── fontMeasure.ts   # fontMeasureText: the same from TTF / OTF files, outside a browser
│   ├── sfnt.ts          # Reads a font file's glyph widths, kerning, ascent / descent, outline bounds
│   ├── static.ts        # `pltly/svg/static`: sceneToSvg, a Scene as an SVG document (react-dom/server; `modules`: a heatmap's needs `heatmap`); toImage, a figure as an image in a browser
│   ├── figure.ts        # figureOf: what an <SvgPlot> last drew (plotly's gd.data / gd.layout), for toImage
│   ├── scene.ts         # layoutScene: data + layout → Scene (pure; x / x2 / y / y2 axes, a panel per axis pair, each axis along its anchor, categories, automargin passes, title); layoutRange
│   ├── constraints.ts   # `scaleanchor` / `scaleratio`: constraint groups, `enforce` (ranges widen to match scales), what a drag carries along (`dragLinks`, `linkedZoom`)
│   ├── hover.ts         # hoverPoints: pure hit-testing (plotly fx/hover port, binary search; `scattergl`'s WebGL rules, heatmap cells); per-point `hovertemplate`s; a heatmap cell's box (`cellBox`, clipped to its panel), a scatter point's center (`pointCenter`: its mark) and arrow-key steps (`stepCell`: on screen, in view, past gaps; `middleCell`); `hoverCross`: a heatmap's `hovercross` (pltly's), at a cell or another trace's point (`hoverCrossAt`, `pointCrossAt`): the veil over its cells but the row and / or column (`fade`), their cells drawn over them (`widen`: grown across; `brighten`: lightened), `outline`'s rails, the bands they carry across the other panels on its axes, and the other traces' points there (a point picks the column at it); `crossBands`: sets of rows and columns (a run widening as a whole, its rails along its outer edges), the picks' cross and a cell's alike
│   ├── picks.ts         # A heatmap's picked rows and columns (with `hovercross`): pickRegions (a row's band of the y axis's labels, a column from a panel under the heatmap on its x axis: a line's), pickAt / bandAlong, pickWith (a click, a toggle, a run), samePicks; pickCross (drawn by `crossBands`)
│   ├── cross.ts         # crossStyle: a heatmap's `hovercross` resolved (which of the row and column; `fade`, `brighten`, `widen`, `outline`'s strengths, 0: off), apart from `hover.ts` so the scene resolves it without it
│   ├── hoverLabels.ts   # Hover label layout: unified box, per-point labels, spikes
│   ├── backdrop.ts      # backdropColor / useBackdropColor: the page's color behind a see-through plot (a themed one's), for the hover layer's casings and loupe (not plotly's white)
│   ├── HoverLayer.tsx   # Hover layer; re-renders on pointer move without the Scene; touch scrub (`touch: 'scrub'`: sideways, or with `scrub: 'any'` any way, the page not scrolling under it; `'pan'`'s long press, a `TouchClaim` shared with the pan, and its loupe: the marks under the finger, magnified (both axes alike, or each its own: `zoom: { x, y }`), a `<use>` of `<SceneSvg marksId>`, over heatmaps' cells painted on a canvas of its own (`LoupeOptions.cells`), as they are (no `hovercross`), and `'scrub'`'s, a finger held still as long showing it until it lifts); heatmap cells: outlines (hovered, pinned), the pin (a click / tap, or the caller's `pinnedCell`, asked of `onPinnedCellChange` when the app keeps it; no click after a scrub), both to the app (`onCellsChange`), a tab stop (arrows step, Enter pins, Escape clears); other traces' points in such a figure: marks (hovered, and the caller's `pinnedPoints`); `hovercross`'s veil, cells (`pltly-heatmap-cross-row` / `-column`), rails, bands and linked dots (`pltly-point-mark--linked`), while a mouse or the keyboard hovers, or a finger's down (not after it lifts, nor a tap's), else at the pinned cell or point; a heatmap's picks (`picks` / `onPicksChange`, the layer's own or the caller's): a row from its band of the y axis's labels, a column from the line's panel (a click, Cmd / Ctrl, Shift, a mouse's drag; a finger's tap on a row's band, a long press, then a drag), drawn in `hovercross`'s styles under the hover's or pin's cross (no veil of its own then); the row or column hovered on its own (`onBandHover`)
│   ├── movable.ts       # Which axes a drag, the wheel or a pinch could move (`dragmode`, `fixedrange`); outside the `pan` module, so `<SvgPlot>` can tell a plot asks for gestures
│   ├── ZoomLayer.tsx    # The zoom box a `'zoom'` drag draws (`pan` module)
│   ├── pan.ts           # `TouchMode`, `ScrubDirection`; `dragmode` `'pan'` / `'zoom'`: which axes move, pan and zoom-box math (aspect-locked when constrained), wheel zoom and pinch math (`pinchRange`; `pinchFrom`: `touch: 'scrub'`'s fingers pan until their distance apart changes by `PINCH_DEADZONE`, 8%; `pinchZoom`: `touch: 'pan'`'s, no pan), an x axis's tick-label band (`xLabelBand`: where one finger pans x, with `touch: 'scrub'`), ranges within `minallowed` / `maxallowed` (`withinBounds`: shifted back in, no wider), plotly's `onRelayout` update
│   ├── usePan.ts        # The drag: pan previews, the zoom box, wheel zoom (`scrollZoom`), two-finger pan and pinch (once a frame, both fingers moved; a slide pans, past the dead zone it pinches; stacked fingers pan, then pinch once spread), `touch: 'pan'`'s one-finger pan (unless a long press has the finger), and either's on an x axis's tick labels, each move within the axes' bounds, keeps the ranges, double-click / double-tap reset; `skip`: where a mouse's drag picks a heatmap's columns, not pans or zooms
│   ├── GlCanvas.tsx     # `scattergl` traces on a canvas over the plot (plotly's WebGL layer); `sceneToSvg` draws them as SVG
│   ├── SvgPlot.tsx      # <SvgPlot>: renders a Scene as SVG (bar labels over shapes with `bartextlayer: 'above'`; heatmaps and colorbars with the `heatmap` module's drawing), legend + hover interactions; gestures asked for without `pan` (and, in development builds, a note for a drag that would zoom)
│   ├── PlotErrorBoundary.tsx  # A plot that fails to draw: caught (by default; `onError`), and a box its size says so (`errorFallback`)
│   └── index.ts
├── pie/               # `pltly/pie`: pies and donuts, our own design (not plotly's `pie`; specs/pie.md); no plotly.js, no SVG-backend code
│   ├── pie.ts           # pieWedges, wedgePath, areaScale; pieLayout: radius (fitted, or given), labels inside or outside (fanned out at 3 o'clock, the smallest dropped when crowded), legend; fitRadius: one radius for pies to compare; pieTip: where the active wedge's tip goes
│   ├── PieChart.tsx     # <PieChart>: draws a pieLayout (as wide as its container, by default); hover / focus picks a wedge or legend row, click / tap pins, elsewhere unpins; arrow keys step (one tab stop); a tip with no hole or legend
│   └── index.ts
├── gallery/           # Charts drawn in Node (Inter fixtures) and compared with `gallery/svg/*.svg`; `README.md` shows them all. Not built
│   ├── pie.tsx          # The pie configs (also the demo's `pie.html`)
│   ├── axes.tsx         # SVG-backend figures (`layoutScene` → `<SceneSvg>`): y2 on its own ticks, `tickmode: 'sync'`, `syncround`; `line.segments`; crowded bar labels (`bartextpriority`); label coverage (`barLabels`), over each month's mean (`groupmeans`); `uniformtext.scope`; totals over stacks (`stacktotals`); 5-year means, as bars and lines (`withMeans`); labels as wide as their month (`constraintextto: 'position'`), on a phone, and plotly's; a colorbar highlight (`'near'`, `'above'`); a horizontal colorbar, under the plot on a phone and over it; buttons on legend items (`legendButtons`); the strip's poles bent, on a phone (`legend.poles: 'bent'`)
│   └── gallery.test.tsx
└── index.ts           # Main exports
test/no-plotly/        # An app on the plotly-free entries, for `pnpm check-no-plotly` (installed without plotly.js)
```

## Subpackage Imports

```ts
import { aggregate } from 'pltly/core'
import { figureTable, toCsv } from 'pltly/core/table'      // its own entry: charts load it when they show a table
import { useDataTable } from 'pltly/react/datatable'      // the same: `datatable`'s buttons and table
import { useAggregation } from 'pltly/react'
import { buildTraces } from 'pltly/plotly'
import { autoMobileLayout } from 'pltly/mobile'
import { SvgPlot, computeTicks } from 'pltly/svg'
import { heatmap, histogram } from 'pltly/svg/modules'  // <SvgBackend modules={[heatmap]} …>: what a figure needs beyond scatter and bar
import { fadeTargets, useOutsideDismiss } from 'pltly/interaction'
import { SvgBackend, useTheme } from 'pltly/react/svg'
import { PieChart, pieLayout } from 'pltly/pie'
// <Plot backend={SvgBackend} …> renders <SvgPlot> from <Plot>'s props. `pltly/react` never imports
// `svg/` (nor `pltly/react/svg` the plotly <Plot>), and no entry but `pltly/react` and `pltly` imports plotly.js
// (code or types; it's an optional peer): `pnpm check-dist` checks all three. Helpers return their own types,
// which both backends' props take (`src/plotly/backend-types.test.ts`)
```

## Commands

```bash
pnpm install
pnpm build
pnpm check-dist  # after a build: every entry point loads in plain Node, no tests were built, no entry imports the other backend, and only `pltly/react` and `pltly` import plotly.js, and the SVG backend reaches no optional module (`pltly/svg/modules`) on its own, and no entry reaches what charts load with `import()` (`react/lazy.tsx`) but its own
pnpm check-no-plotly <dir outside the repo>  # after a build: test/no-plotly installs, typechecks (skipLibCheck: false) and builds without plotly.js
pnpm check-consumer <app dir> <scratch dir> [tsconfig] [--no-unit]  # after a build: the type errors, and failing unit tests (Vitest), an app (e.g. ~/c/hccs/hbt/www) would get from this build, not on its pinned pltly
pnpm consumer-size <app dir> <scratch dir>  # after a build: a Vite app's first-load JS (gzipped) and all its JS, built on its pinned pltly and on this build, and the chunks that changed most; the app's files untouched. gzip's sizes depend on Node's zlib (it prints which): run it under the Node the app's CI uses
pnpm typecheck   # tests too (the build leaves them out)
scripts/test-fonts.py <dir with Inter-{400,600}.ttf>  # rebuild `src/svg/fixtures`
pnpm test
pnpm vitest run src/gallery -u  # rewrite the gallery's SVGs (and its README) after a deliberate change; review them in the diff
```
