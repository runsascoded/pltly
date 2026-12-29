# Gallery

Charts as pltly draws them, in Node, with text measured from the Inter fixtures (a browser without Inter draws these in another font, so text may sit a little off). Configs are in `*.tsx` here; `gallery.test.tsx` compares each with its file in `svg/`, and `pnpm vitest run src/gallery -u` rewrites them (and this page) for review in the diff. The demo's `pie.html` shows the same charts live.

## Pies

### Labels outside the wedges they don't fit in

Each wedge's percent inside it where it fits; else its name and percent outside, on a leader.

![Labels outside the wedges they don't fit in][pie-expenses]

### With a legend

The legend names every slice, with its value and percent, so labels outside show just percents.

![With a legend][pie-expenses-legend]

### A donut, its total in the middle

Picking a wedge (hover, focus or tap) shows its name, value and percent in the middle instead.

![A donut, its total in the middle][pie-donut]

### A pinned wedge, on a dark page

The pinned wedge pulls out and the others fade, in the pie and the legend. Colors come from `--pltly-text` and `--pltly-paper-bg`.

![A pinned wedge, on a dark page][pie-pinned-dark]

### A tip, with no hole or legend

Nowhere else names a wedge labeled inside it (its label is just a percent), so the active one's name, value and percent go in a tip beside it (`tip`).

![A tip, with no hole or legend][pie-tip]

### Two pies, sized by their totals

Each pie's area is in proportion to its total (`areaScale`), as hccs-funds' income and expenses are. Both are drawn from one `radius` (`fitRadius`), so their centers line up though their legends differ in length.

![Two pies, sized by their totals][pie-compare]

### On a phone

Too narrow for a legend beside the pie, so `legend="auto"` puts it below.

![On a phone][pie-phone]

### Too many to label

Outside labels that won't fit without overlapping are left out, the smallest wedges' first.

![Too many to label][pie-many]

### Glyphs, sized by their totals

Two wedges each (entries and exits, as on path's station map), in the order given, counts inside.

![Glyphs, sized by their totals][pie-glyphs]

### One slice

A whole disc, its label in the middle.

![One slice][pie-one]

## Axes, lines and bars

### A second y axis, on its own ticks

The population axis picks its own ticks (2M, 4M, …), which don't line up with the deaths axis's gridlines.

![A second y axis, on its own ticks][axes-y2-own-ticks]

### `tickmode: 'sync'`: y2's ticks at y's

As plotly draws it: the population axis's ticks go where the deaths axis's are, so they share its gridlines, labeled with whatever values fall there.

![`tickmode: 'sync'`: y2's ticks at y's][axes-y2-sync]

### `syncround`: and round values there

pltly: the population axis's range stretches until the values at the shared ticks are round (steps of 1, 2, 2.5 or 5 × 10ⁿ), with both axes' zeros together.

![`syncround`: and round values there][axes-y2-syncround]

### `line.segments`: one line, two colors

pltly: each 12-month line takes the calendar year's color: the year before's up to Jan 1 (dotted), its own after, which the legend shows. Each stays one trace, for hover, the legend and pins.

![`line.segments`: one line, two colors][lines-segments]

### `annotationoverlap: 'hide'`: totals give way to each other

pltly: on a phone, the totals above the bars that would overlap give way, keeping the latest year, the max and min, then peaks and troughs (`interestPriority`). But a total can still cover the top label of the bar beside it.

![`annotationoverlap: 'hide'`: totals give way to each other][bars-crowded-totals]

### `bartextpriority`: and labels to totals

pltly: with `bartextpriority: -1`, the inside labels take part too, below every total, so the labels a total covers give way to it.

![`bartextpriority`: and labels to totals][bars-crowded-labels]

### `barLabels(…, 'highs')`: each month's highest year

pltly: crashes' Fatalities by Month, 8 years. Over each month's highest bar (ties: the later year), its count and year, wider than the bar: one label per month, at any density. `room` grows the top margin for the two lines.

![`barLabels(…, 'highs')`: each month's highest year][bars-coverage-highs]

### `barLabels(…, 'all')`: every bar's count, where it fits

pltly: every bar's count, turned. Where two overlap, the earlier year's gives way (`bartextpriority`), so the latest years keep theirs. Each month's mean line (`groupmeans`) passes under the labels (`bartextlayer: 'above'`), which plotly would draw it over.

![`barLabels(…, 'all')`: every bar's count, where it fits][bars-coverage-all]

### `minSize`: shrink before giving way

pltly: 26 years, with `minSize: 7` (`bartextminsize`): a label that overlaps another shrinks, down to 7px, and gives way only if it still overlaps.

![`minSize`: shrink before giving way][bars-coverage-all-26]

### `withMeans(…, { mode: '5' })`: each year's 5-year mean

pltly: a mean picker's 5-year mode (`meanToggleOptions`, `?ma=5`). Each year's bar is topped by its mean with the 4 years before it (`groupmeans.window`), joined across the years; the 4 years before 2021 count, as hidden traces, so 2021 has one too. 2026 is still in progress: from October, no bar and no mean.

![`withMeans(…, { mode: '5' })`: each year's 5-year mean][means-window-bars]

### `plot: 'lines'`: the latest 5 years' mean

pltly: the same years as lines, and one dotted line through the latest 5 years' mean at each month, the right end of the bars' trailing lines. From October, which 2026 hasn't reached, it's 2021–25's.

![`plot: 'lines'`: the latest 5 years' mean][means-window-lines]

### `uniformtext`: one label size for the plot

plotly's: every label at the size of the one that shrinks most to fit its bar, those under 7px hidden. Injury's short labels shrink to the size of Other's long ones.

![`uniformtext`: one label size for the plot][bars-uniform-plot]

### `uniformtext.scope: 'trace'`: one per series

pltly: each series' labels share a size, so Injury's are as large as they fit and Other's no smaller than they need. Labels under 7px still hide.

![`uniformtext.scope: 'trace'`: one per series][bars-uniform-trace]

### `scope: 'trace'`, 21 series

pltly: stacked by county, each county's labels at one size, those under 7px hidden. With `mode: false`, dozens would show at 0–6px; plot-wide, all would shrink to the tightest county's.

![`scope: 'trace'`, 21 series][bars-uniform-counties]

### `stacktotals`: totals over stacks

pltly: each year's total over its stack, summed over the drawn traces (`legendonly` ones left out). A year with one victim type keeps no label inside, as its total says the same (`soletext: 'hide'`, the default); 2011, 2017, 2018 and 2023 keep theirs.

![`stacktotals`: totals over stacks][bars-stack-totals]

### `legend.placement: 'x'`: each item over its x

pltly: crashes' /days by week. Each moving day's item stands over its median week (`legendx`), a line down to the rows; Halloween and DST ends, a week apart, and Thanksgiving step up leftward, and no line crosses an item.

![`legend.placement: 'x'`: each item over its x][legend-at-x]

### …on a phone

The same at 340px: more of the items overlap, so more tiers, each still over its week.

![…on a phone][legend-at-x-narrow]

### …with `poles: 'bent'`

pltly: at 340px, the items in 2 rows, each as near over its week as it goes; a pole that doesn't stand over its week drops (through a gap in the row below) to a band over the plot, runs across it to its week, then down. The runs' lanes are ordered so none crosses another pole (runs apart share one).

![…with `poles: 'bent'`][legend-at-x-bent]

### `constraintextto: 'position'`: labels as wide as their month

pltly: path's rides, 2016's values over its bars. Each label may be as wide as its month, less 3px, not its bar (plotly's `constraintext`), so here they're all full size (14px).

![`constraintextto: 'position'`: labels as wide as their month][bars-position-room]

### …on a phone

At 340px, a month is 24px: the labels shrink to fit it, all alike (`uniformtext` `scope: 'trace'`), with no two touching.

![…on a phone][bars-position-room-phone]

### …and plotly's: each label as wide as its bar

`constraintextto: 'bar'` (the default): each label fits its 4px bar, so all shrink to a few pixels.

![…and plotly's: each label as wide as its bar][bars-position-room-bar]

### …with the last year

2025's bars are right of their months' middles, so Dec's label would run past the plot's end. The labels all shift in together, keeping one offset from their bars and one size.

![…with the last year][bars-position-room-end]

### `colorbar.highlight`: the cells near a value

pltly: hovering the colorbar at 450 (or dragging along it, or its arrow keys) keeps the months within 5% of the range of it (430–470), and fades the rest, and the bar outside that range.

![`colorbar.highlight`: the cells near a value][colorbar-highlight-near]

### `highlight: 'above'`: at or above it

The months of 520 or more, including those past `zmax` (600), which are colored, and match, as 600.

![`highlight: 'above'`: at or above it][colorbar-highlight-above]

### `colorbar.orientation: 'h'`, under the plot, on a phone

pltly: the bar along the figure's foot (`yref: 'container'`, `y: 0`, `yanchor: 'bottom'`), its height added to the bottom margin under the x axis's labels, so the heatmap takes the width. Hovered at 450, as above: the marker's label goes over the bar, the plot's side.

![`colorbar.orientation: 'h'`, under the plot, on a phone][colorbar-h-under]

### …over the plot: plotly's default place

`orientation: 'h'` alone: `y` 1.02, anchored at the bar's bottom, pushing the top margin; the title past the bar's right end (plotly's default `side` for a horizontal bar).

![…over the plot: plotly's default place][colorbar-h-over]

### `legendButtons`: buttons on each legend item, in place of its swatch

pltly: an eye (`eyeIcon`, `click: 'toggle'`) that shows or hides its line, struck through while it's hidden (Injuries), and an app's own button (`alignIcon`), pressed for Deaths. Each is its own hit region, with its own tip, click and `aria-pressed`; a button that toggles makes `showall`'s "Hide all".

![`legendButtons`: buttons on each legend item, in place of its swatch][legend-buttons]

[pie-expenses]: svg/pie-expenses.svg
[pie-expenses-legend]: svg/pie-expenses-legend.svg
[pie-donut]: svg/pie-donut.svg
[pie-pinned-dark]: svg/pie-pinned-dark.svg
[pie-tip]: svg/pie-tip.svg
[pie-compare]: svg/pie-compare.svg
[pie-phone]: svg/pie-phone.svg
[pie-many]: svg/pie-many.svg
[pie-glyphs]: svg/pie-glyphs.svg
[pie-one]: svg/pie-one.svg
[axes-y2-own-ticks]: svg/axes-y2-own-ticks.svg
[axes-y2-sync]: svg/axes-y2-sync.svg
[axes-y2-syncround]: svg/axes-y2-syncround.svg
[lines-segments]: svg/lines-segments.svg
[bars-crowded-totals]: svg/bars-crowded-totals.svg
[bars-crowded-labels]: svg/bars-crowded-labels.svg
[bars-coverage-highs]: svg/bars-coverage-highs.svg
[bars-coverage-all]: svg/bars-coverage-all.svg
[bars-coverage-all-26]: svg/bars-coverage-all-26.svg
[means-window-bars]: svg/means-window-bars.svg
[means-window-lines]: svg/means-window-lines.svg
[bars-uniform-plot]: svg/bars-uniform-plot.svg
[bars-uniform-trace]: svg/bars-uniform-trace.svg
[bars-uniform-counties]: svg/bars-uniform-counties.svg
[bars-stack-totals]: svg/bars-stack-totals.svg
[legend-at-x]: svg/legend-at-x.svg
[legend-at-x-narrow]: svg/legend-at-x-narrow.svg
[legend-at-x-bent]: svg/legend-at-x-bent.svg
[bars-position-room]: svg/bars-position-room.svg
[bars-position-room-phone]: svg/bars-position-room-phone.svg
[bars-position-room-bar]: svg/bars-position-room-bar.svg
[bars-position-room-end]: svg/bars-position-room-end.svg
[colorbar-highlight-near]: svg/colorbar-highlight-near.svg
[colorbar-highlight-above]: svg/colorbar-highlight-above.svg
[colorbar-h-under]: svg/colorbar-h-under.svg
[colorbar-h-over]: svg/colorbar-h-over.svg
[legend-buttons]: svg/legend-buttons.svg
